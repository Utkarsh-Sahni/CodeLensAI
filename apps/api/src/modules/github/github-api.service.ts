import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { GitHubProfile } from './github-oauth.service';

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  description: string | null;
  owner: { login: string };
  permissions?: { admin: boolean; push: boolean; pull: boolean };
}

export interface GitHubPullRequest {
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
}

export interface GitHubHook {
  id: number;
  config: { url?: string };
  events?: string[];
}

export interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
  url: string;
}

export interface GitHubTree {
  sha: string;
  url: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

/**
 * Thin wrapper over the GitHub REST API. Every method takes an already-decrypted
 * access token; this service never touches the database or the crypto layer.
 */
@Injectable()
export class GitHubApiService {
  private readonly logger = new Logger(GitHubApiService.name);
  private static readonly BASE = 'https://api.github.com';

  /** Lists every repo the user can see, following pagination. */
  async listRepositories(token: string): Promise<GitHubRepo[]> {
    const repos: GitHubRepo[] = [];
    const perPage = 100;
    // Hard cap at 10 pages (1000 repos) so a huge account cannot hang a request.
    for (let page = 1; page <= 10; page++) {
      const batch = await this.request<GitHubRepo[]>(
        token,
        `/user/repos?per_page=${perPage}&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`
      );
      repos.push(...batch);
      if (batch.length < perPage) break;
    }
    return repos;
  }

  async getRepository(
    token: string,
    owner: string,
    repo: string
  ): Promise<GitHubRepo> {
    return this.request<GitHubRepo>(token, `/repos/${owner}/${repo}`);
  }

  async getPullRequest(
    token: string,
    owner: string,
    repo: string,
    number: number
  ): Promise<GitHubPullRequest> {
    return this.request<GitHubPullRequest>(
      token,
      `/repos/${owner}/${repo}/pulls/${number}`
    );
  }

  /**
   * Fetches the PR diff as unified text. Used to build the review prompt.
   * Capped because Claude has a context limit and huge diffs are rarely useful.
   */
  async getPullRequestDiff(
    token: string,
    owner: string,
    repo: string,
    number: number,
    maxBytes = 400_000
  ): Promise<{ diff: string; truncated: boolean }> {
    const response = await fetch(
      `${GitHubApiService.BASE}/repos/${owner}/${repo}/pulls/${number}`,
      {
        headers: {
          ...this.headers(token),
          // This media type makes GitHub return the raw unified diff.
          Accept: 'application/vnd.github.v3.diff',
        },
      }
    );

    if (!response.ok) {
      this.throwForStatus(response.status, `diff for ${owner}/${repo}#${number}`);
    }

    const diff = await response.text();
    if (diff.length > maxBytes) {
      return { diff: diff.slice(0, maxBytes), truncated: true };
    }
    return { diff, truncated: false };
  }

  // -- Webhooks -------------------------------------------------------------

  async listHooks(
    token: string,
    owner: string,
    repo: string
  ): Promise<GitHubHook[]> {
    return this.request<GitHubHook[]>(token, `/repos/${owner}/${repo}/hooks`);
  }

  private static readonly WEBHOOK_EVENTS = ['pull_request', 'push'];

  /**
   * Registers a pull_request + push webhook, updating the previously-stored
   * hook in place if we have one instead of matching by callback URL. A
   * URL match breaks the moment the callback URL changes (a new deploy host,
   * a new tunnel) — the old hook, now unreachable, would never be found
   * again and a fresh one gets created alongside it forever. Tracking the
   * hook by its id (persisted on the Repository row) means reconnecting
   * always updates or replaces that one hook, however its URL has changed.
   */
  async ensureWebhook(
    token: string,
    owner: string,
    repo: string,
    callbackUrl: string,
    secret: string,
    existingHookId?: number
  ): Promise<number> {
    const payload = {
      name: 'web',
      active: true,
      events: GitHubApiService.WEBHOOK_EVENTS,
      config: {
        url: callbackUrl,
        content_type: 'json',
        secret,
        insecure_ssl: '0',
      },
    };

    if (existingHookId) {
      try {
        await this.request(token, `/repos/${owner}/${repo}/hooks/${existingHookId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        this.logger.log(`Updated webhook ${existingHookId} on ${owner}/${repo}`);
        return existingHookId;
      } catch (error) {
        // The hook was deleted on GitHub's side (manually, or by another
        // client) — fall through and create a fresh one below.
        this.logger.warn(
          `Stored webhook ${existingHookId} on ${owner}/${repo} is gone (${(error as Error).message}); creating a new one`
        );
      }
    }

    const created = await this.request<GitHubHook>(
      token,
      `/repos/${owner}/${repo}/hooks`,
      { method: 'POST', body: JSON.stringify(payload) }
    );

    this.logger.log(`Created webhook ${created.id} on ${owner}/${repo}`);
    return created.id;
  }

  /** Removes a webhook. Treats an already-deleted hook as success. */
  async deleteWebhook(
    token: string,
    owner: string,
    repo: string,
    hookId: number
  ): Promise<void> {
    const response = await fetch(
      `${GitHubApiService.BASE}/repos/${owner}/${repo}/hooks/${hookId}`,
      { method: 'DELETE', headers: this.headers(token) }
    );

    // 404 means someone removed it on GitHub already — nothing to do.
    if (!response.ok && response.status !== 404) {
      this.throwForStatus(response.status, `webhook ${hookId}`);
    }
  }

  // -- internals ------------------------------------------------------------

  private headers(token: string): Record<string, string> {
    return {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'CodeLensAI',
      'Content-Type': 'application/json',
    };
  }

  private async request<T>(
    token: string,
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const response = await fetch(`${GitHubApiService.BASE}${path}`, {
      ...init,
      headers: { ...this.headers(token), ...(init.headers ?? {}) },
    });

    if (!response.ok) {
      let detail = '';
      try {
        detail = ((await response.json()) as { message?: string }).message ?? '';
      } catch {
        // Non-JSON error body; the status alone is enough.
      }
      this.throwForStatus(response.status, `${path}${detail ? `: ${detail}` : ''}`);
    }

    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  async postPullRequestComment(
    token: string,
    owner: string,
    repo: string,
    prNumber: number,
    body: string
  ): Promise<{ id: number; html_url: string }> {
    const response = await fetch(
      `${GitHubApiService.BASE}/repos/${owner}/${repo}/issues/${prNumber}/comments`,
      {
        method: 'POST',
        headers: this.headers(token),
        body: JSON.stringify({ body }),
      }
    );

    if (!response.ok) {
      this.throwForStatus(response.status, `post comment on ${owner}/${repo}#${prNumber}`);
    }

    return (await response.json()) as { id: number; html_url: string };
  }

  private throwForStatus(status: number, context: string): never {
    if (status === 404) {
      throw new NotFoundException(`GitHub resource not found — ${context}`);
    }
    if (status === 401 || status === 403) {
      throw new ForbiddenException(
        `GitHub denied the request — ${context}. Your authorization may have been revoked, or you lack admin access.`
      );
    }
    this.logger.error(`GitHub API ${status} — ${context}`);
    throw new BadGatewayException(`GitHub API returned ${status} — ${context}`);
  }


  async getRepositoryTree(
    token: string,
    owner: string,
    repo: string,
    ref: string = 'HEAD',
    recursive: boolean = true
  ): Promise<GitHubTreeItem[]> {
    const path = `/repos/${owner}/${repo}/git/trees/${ref}?recursive=${recursive ? 1 : 0}`;
    this.logger.log(`[TREE] Fetching tree for ${owner}/${repo}@${ref}`);
    this.logger.log(`[TREE] Token length: ${token.length}, first 20 chars: ${token.substring(0, 20)}`);

    const treeData = await this.request<GitHubTree>(token, path);

    if (treeData.truncated) {
      this.logger.warn(
        `Repository tree for ${owner}/${repo} was truncated (>10,000 items). ` +
          `Only fetching first batch. Consider using a git clone for large repos.`
      );
    }

    this.logger.log(`[TREE] Successfully fetched ${treeData.tree.length} items`);
    return treeData.tree.filter((item: GitHubTreeItem) => item.type === 'blob');
  }

  async getFileContent(
    token: string,
    owner: string,
    repo: string,
    path: string,
    ref: string = 'HEAD'
  ): Promise<string | null> {
    const response = await fetch(
      `${GitHubApiService.BASE}/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${ref}`,
      {
        headers: {
          ...this.headers(token),
          Accept: 'application/vnd.github.raw',
        },
      }
    );

    if (!response.ok) {
      if (response.status === 404) {
        this.logger.debug(`File not found: ${owner}/${repo}/${path}`);
        return null;
      }
      this.throwForStatus(response.status, `file content ${owner}/${repo}/${path}`);
    }

    return response.text();
  }

  async getFiles(token: string, owner: string, repo: string): Promise<GitHubProfile[]> {
    const response = await fetch(`${GitHubApiService.BASE}/repos/${owner}/${repo}/contents`, {
      headers: this.headers(token),
    });

    if (!response.ok) {
      this.throwForStatus(response.status, `get files for ${owner}/${repo}`);
    }

    return (await response.json()) as GitHubProfile[];
  }
}
