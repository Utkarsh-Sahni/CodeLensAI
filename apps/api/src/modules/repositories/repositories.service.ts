import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import type {
  AvailableRepository,
  ConnectedRepository,
} from '@codelens-ai/types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { CryptoService } from '../auth/crypto.service';
import { GitHubApiService } from '../github/github-api.service';
import { IngestionService } from '../ingestion/ingestion.service';

@Injectable()
export class RepositoriesService {
  private readonly logger = new Logger(RepositoriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly github: GitHubApiService,
    private readonly crypto: CryptoService,
    private readonly config: ConfigService,
    private readonly ingestion: IngestionService
  ) {}

  /**
   * Lists the user's GitHub repos, flagging which are already connected and
   * which they have admin rights on (a prerequisite for installing webhooks).
   */
  async listAvailable(userId: string): Promise<AvailableRepository[]> {
    const token = await this.requireToken(userId);
    const [remote, connected] = await Promise.all([
      this.github.listRepositories(token),
      this.prisma.repository.findMany({
        where: { ownerId: userId },
        select: { githubRepoId: true },
      }),
    ]);

    const connectedIds = new Set(connected.map((r) => r.githubRepoId));
    let count = 0;  // Unnecessary variable, unused

    return remote.map((repo) => ({
      githubRepoId: String(repo.id),
      fullName: repo.full_name,
      name: repo.name,
      ownerLogin: repo.owner.login,
      private: repo.private,
      defaultBranch: repo.default_branch,
      htmlUrl: repo.html_url,
      description: repo.description,
      connected: connectedIds.has(String(repo.id)),
      canConnect: repo.permissions?.admin === true,
    }));
  }

  async listConnected(userId: string): Promise<ConnectedRepository[]> {
    const repos = await this.prisma.repository.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'desc' },
    });

    return repos.map((r) => ({
      id: r.id,
      githubRepoId: r.githubRepoId,
      fullName: r.fullName,
      name: r.name,
      ownerLogin: r.ownerLogin,
      private: r.private,
      defaultBranch: r.defaultBranch,
      htmlUrl: r.htmlUrl,
      description: r.description,
      reviewEnabled: r.reviewEnabled,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Fetches the unified diff for a PR. Used by the worker to build the prompt.
   * The diff is truncated to fit Claude's context window.
   */
  async getPullRequestDiff(
    userId: string,
    fullName: string,
    prNumber: number
  ): Promise<{ diff: string; truncated: boolean }> {
    const { owner, repo } = parseFullName(fullName);
    const token = await this.requireToken(userId);
    return this.github.getPullRequestDiff(token, owner, repo, prNumber);
  }

  /**
   * Connects a repo: verifies access, persists it, then installs the webhook.
   * The row is written before the hook so a webhook failure leaves a visible,
   * retryable record rather than silently losing the connection.
   */
  async connect(userId: string, fullName: string): Promise<ConnectedRepository> {
    const { owner, repo } = parseFullName(fullName);
    const token = await this.requireToken(userId);

    const remote = await this.github.getRepository(token, owner, repo);

    if (remote.permissions?.admin !== true) {
      throw new ForbiddenException(
        `You need admin access on ${remote.full_name} to install the review webhook.`
      );
    }

    const secret = randomBytes(32).toString('hex');

    const record = await this.prisma.repository.upsert({
      where: {
        ownerId_githubRepoId: {
          ownerId: userId,
          githubRepoId: String(remote.id),
        },
      },
      create: {
        ownerId: userId,
        githubRepoId: String(remote.id),
        fullName: remote.full_name,
        name: remote.name,
        ownerLogin: remote.owner.login,
        private: remote.private,
        defaultBranch: remote.default_branch,
        htmlUrl: remote.html_url,
        description: remote.description,
        reviewEnabled: true,
        webhookSecret: this.crypto.encrypt(secret),
      },
      update: {
        fullName: remote.full_name,
        name: remote.name,
        private: remote.private,
        defaultBranch: remote.default_branch,
        description: remote.description,
        reviewEnabled: true,
      },
    });

    // Reuse the stored secret on reconnect so an existing hook keeps working.
    const effectiveSecret = record.webhookSecret
      ? this.crypto.decrypt(record.webhookSecret)
      : secret;

    const hookId = await this.github.ensureWebhook(
      token,
      owner,
      repo,
      this.webhookCallbackUrl(),
      effectiveSecret
    );

    const saved = await this.prisma.repository.update({
      where: { id: record.id },
      data: { webhookId: hookId },
    });

    // Kick off indexing async — don't block the connect response on it, and
    // don't let a queue failure undo the connection the user just made.
    this.ingestion.queueRepositoryIngestion(saved.id).catch((error) => {
      this.logger.error(
        `Failed to queue initial ingestion for ${saved.fullName}: ${(error as Error).message}`
      );
    });

    return {
      id: saved.id,
      githubRepoId: saved.githubRepoId,
      fullName: saved.fullName,
      name: saved.name,
      ownerLogin: saved.ownerLogin,
      private: saved.private,
      defaultBranch: saved.defaultBranch,
      htmlUrl: saved.htmlUrl,
      description: saved.description,
      reviewEnabled: saved.reviewEnabled,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  /** Removes the webhook and the repo record. */
  async disconnect(userId: string, repositoryId: string): Promise<void> {
    const repo = await this.prisma.repository.findFirst({
      where: { id: repositoryId, ownerId: userId },
    });

    if (!repo) {
      throw new NotFoundException('Repository not connected');
    }

    if (repo.webhookId) {
      try {
        const token = await this.requireToken(userId);
        const { owner, repo: name } = parseFullName(repo.fullName);
        await this.github.deleteWebhook(token, owner, name, repo.webhookId);
      } catch (error) {
        // Don't block disconnect on a GitHub failure — the user asked to remove
        // it locally, and a stale hook will fail signature checks anyway.
        this.logger.warn(
          `Could not remove webhook ${repo.webhookId} from ${repo.fullName}: ${
            (error as Error).message
          }`
        );
      }
    }

    await this.prisma.repository.delete({ where: { id: repo.id } });
  }

  private webhookCallbackUrl(): string {
    const base = this.config.get<string>('publicUrl');
    if (!base) {
      throw new BadRequestException(
        'PUBLIC_URL is not configured, so GitHub cannot reach the webhook endpoint. Start a tunnel and set PUBLIC_URL.'
      );
    }
    return `${base.replace(/\/$/, '')}/webhooks/github`;
  }

  private async requireToken(userId: string): Promise<string> {
    const token = await this.auth.getGitHubAccessToken(userId);
    if (!token) {
      throw new ForbiddenException('No GitHub account linked to this user');
    }
    return token;
  }
}

export function parseFullName(fullName: string): {
  owner: string;
  repo: string;
} {
  const parts = fullName.split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new BadRequestException(
      `Expected a repository in "owner/name" form, got "${fullName}"`
    );
  }
  return { owner: parts[0], repo: parts[1] };
}
