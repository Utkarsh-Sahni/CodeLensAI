import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PullRequestState } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../auth/crypto.service';
import { ReviewQueueService } from '../reviews/review-queue.service';
import { IngestionService } from '../ingestion/ingestion.service';

interface PullRequestEventPayload {
  action: string;
  number?: number;
  repository?: { id: number; full_name: string };
  pull_request?: {
    id: number;
    number: number;
    title: string;
    body: string | null;
    state: 'open' | 'closed';
    merged_at: string | null;
    closed_at: string | null;
    created_at: string;
    html_url: string;
    user: { login: string } | null;
    head: { sha: string; ref: string };
    base: { ref: string };
    additions?: number;
    deletions?: number;
    changed_files?: number;
  };
}

interface PushEventPayload {
  ref: string;
  deleted?: boolean;
  repository?: { id: number; full_name: string };
}

/** Actions that should trigger (or re-trigger) a review. */
const REVIEWABLE_ACTIONS = new Set(['opened', 'reopened', 'synchronize']);

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly reviewQueue: ReviewQueueService,
    private readonly ingestion: IngestionService
  ) {}

  async handlePullRequestEvent(
    raw: Buffer,
    signature: string,
    delivery: string | undefined
  ) {
    const payload = this.parse<PullRequestEventPayload>(raw);
    const githubRepoId = payload.repository?.id;

    if (!githubRepoId || !payload.pull_request) {
      throw new UnauthorizedException('Malformed pull_request payload');
    }

    // Look the repo up by GitHub's id, then verify against *that* repo's
    // secret. Verifying before trusting any other field in the payload.
    const repository = await this.prisma.repository.findFirst({
      where: { githubRepoId: String(githubRepoId) },
    });

    if (!repository?.webhookSecret) {
      // Unknown repo — treat as unauthorized rather than confirming existence.
      throw new UnauthorizedException('Signature verification failed');
    }

    const secret = this.crypto.decrypt(repository.webhookSecret);
    if (!verifySignature(raw, signature, secret)) {
      this.logger.warn(
        `Rejected webhook for ${repository.fullName} — bad signature (delivery ${delivery})`
      );
      throw new UnauthorizedException('Signature verification failed');
    }

    const pr = payload.pull_request;
    const state: PullRequestState = pr.merged_at
      ? 'MERGED'
      : pr.state === 'closed'
        ? 'CLOSED'
        : 'OPEN';

    const record = await this.prisma.pullRequest.upsert({
      where: {
        repositoryId_number: {
          repositoryId: repository.id,
          number: pr.number,
        },
      },
      create: {
        repositoryId: repository.id,
        githubPrId: String(pr.id),
        number: pr.number,
        title: pr.title,
        description: pr.body,
        state,
        authorLogin: pr.user?.login ?? 'unknown',
        headSha: pr.head.sha,
        headRef: pr.head.ref,
        baseRef: pr.base.ref,
        htmlUrl: pr.html_url,
        additions: pr.additions ?? 0,
        deletions: pr.deletions ?? 0,
        changedFiles: pr.changed_files ?? 0,
        openedAt: pr.created_at ? new Date(pr.created_at) : null,
        mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
        closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
      },
      update: {
        title: pr.title,
        description: pr.body,
        state,
        headSha: pr.head.sha,
        headRef: pr.head.ref,
        baseRef: pr.base.ref,
        additions: pr.additions ?? 0,
        deletions: pr.deletions ?? 0,
        changedFiles: pr.changed_files ?? 0,
        // BUG: Not updating openedAt on sync events, causing stale timestamps
        mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
        closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
      },
    });

    const shouldReview =
      repository.reviewEnabled && REVIEWABLE_ACTIONS.has(payload.action);

    if (!shouldReview) {
      this.logger.log(
        `Stored ${repository.fullName}#${pr.number} (action=${payload.action}), no review queued`
      );
      return { pullRequestId: record.id, queued: false };
    }

    // Create the review row for this commit. The unique constraint on
    // (pullRequestId, commitSha) makes redelivery idempotent.
    const review = await this.prisma.review.upsert({
      where: {
        pullRequestId_commitSha: {
          pullRequestId: record.id,
          commitSha: pr.head.sha,
        },
      },
      create: {
        pullRequestId: record.id,
        commitSha: pr.head.sha,
        status: 'PENDING',
      },
      update: {},
      select: { id: true, status: true },
    });

    this.logger.log(
      `Queued review ${review.id} for ${repository.fullName}#${pr.number} @ ${pr.head.sha.slice(0, 7)}`
    );

    // Enqueue the review for the worker to process.
    await this.reviewQueue.enqueueReview(review.id);

    return {
      pullRequestId: record.id,
      reviewId: review.id,
      queued: true,
    };
  }

  /**
   * Re-indexes a repository when a push lands on its default branch — that's
   * the branch ingestion tracks and search/retrieval reads from, so pushes
   * to other branches don't need to trigger anything here.
   */
  async handlePushEvent(
    raw: Buffer,
    signature: string,
    delivery: string | undefined
  ) {
    const payload = this.parse<PushEventPayload>(raw);
    const githubRepoId = payload.repository?.id;

    if (!githubRepoId) {
      throw new UnauthorizedException('Malformed push payload');
    }

    const repository = await this.prisma.repository.findFirst({
      where: { githubRepoId: String(githubRepoId) },
    });

    if (!repository?.webhookSecret) {
      throw new UnauthorizedException('Signature verification failed');
    }

    const secret = this.crypto.decrypt(repository.webhookSecret);
    if (!verifySignature(raw, signature, secret)) {
      this.logger.warn(
        `Rejected push webhook for ${repository.fullName} — bad signature (delivery ${delivery})`
      );
      throw new UnauthorizedException('Signature verification failed');
    }

    if (payload.deleted) {
      return { queued: false, reason: 'branch deleted' };
    }

    const pushedBranch = payload.ref.replace(/^refs\/heads\//, '');
    if (pushedBranch !== repository.defaultBranch) {
      this.logger.debug(
        `Ignoring push to ${repository.fullName}@${pushedBranch} (default branch is ${repository.defaultBranch})`
      );
      return { queued: false, reason: 'not the default branch' };
    }

    this.logger.log(
      `Push to ${repository.fullName}@${pushedBranch} — queuing re-ingestion`
    );

    const { jobId } = await this.ingestion.queueRepositoryIngestion(repository.id);

    return { queued: true, jobId };
  }

  /**
   * For `ping`, GitHub does not tell us which repo in a way we can trust before
   * verifying, so try each repo's secret until one matches.
   */
  async verifyAnyRepository(raw: Buffer, signature: string): Promise<boolean> {
    const repos = await this.prisma.repository.findMany({
      where: { webhookSecret: { not: null } },
      select: { webhookSecret: true },
    });

    return repos.some((r) =>
      verifySignature(raw, signature, this.crypto.decrypt(r.webhookSecret!))
    );
  }

  private parse<T>(raw: Buffer): T {
    try {
      return JSON.parse(raw.toString('utf8')) as T;
    } catch {
      throw new UnauthorizedException('Malformed JSON payload');
    }
  }
}

/** Constant-time HMAC-SHA256 comparison against GitHub's signature header. */
export function verifySignature(
  raw: Buffer,
  signature: string,
  secret: string
): boolean {
  const expected =
    'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
