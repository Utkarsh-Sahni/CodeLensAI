import { GitHubProfile } from './github-oauth.service';
export interface GitHubRepo {
    id: number;
    name: string;
    full_name: string;
    private: boolean;
    default_branch: string;
    html_url: string;
    description: string | null;
    owner: {
        login: string;
    };
    permissions?: {
        admin: boolean;
        push: boolean;
        pull: boolean;
    };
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
    user: {
        login: string;
    } | null;
    head: {
        sha: string;
        ref: string;
    };
    base: {
        ref: string;
    };
    additions?: number;
    deletions?: number;
    changed_files?: number;
}
export interface GitHubHook {
    id: number;
    config: {
        url?: string;
    };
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
export declare class GitHubApiService {
    private readonly logger;
    private static readonly BASE;
    /** Lists every repo the user can see, following pagination. */
    listRepositories(token: string): Promise<GitHubRepo[]>;
    getRepository(token: string, owner: string, repo: string): Promise<GitHubRepo>;
    getPullRequest(token: string, owner: string, repo: string, number: number): Promise<GitHubPullRequest>;
    /**
     * Fetches the PR diff as unified text. Used to build the review prompt.
     * Capped because Claude has a context limit and huge diffs are rarely useful.
     */
    getPullRequestDiff(token: string, owner: string, repo: string, number: number, maxBytes?: number): Promise<{
        diff: string;
        truncated: boolean;
    }>;
    listHooks(token: string, owner: string, repo: string): Promise<GitHubHook[]>;
    /**
     * Registers a pull_request webhook, or returns the existing one if a hook
     * for this callback URL is already present. Idempotent, so reconnecting a
     * repo does not pile up duplicate hooks.
     */
    ensureWebhook(token: string, owner: string, repo: string, callbackUrl: string, secret: string): Promise<number>;
    /** Removes a webhook. Treats an already-deleted hook as success. */
    deleteWebhook(token: string, owner: string, repo: string, hookId: number): Promise<void>;
    private headers;
    private request;
    postPullRequestComment(token: string, owner: string, repo: string, prNumber: number, body: string): Promise<{
        id: number;
        html_url: string;
    }>;
    private throwForStatus;
    getRepositoryTree(token: string, owner: string, repo: string, ref?: string, recursive?: boolean): Promise<GitHubTreeItem[]>;
    getFileContent(token: string, owner: string, repo: string, path: string, ref?: string): Promise<string | null>;
    getFiles(token: string, owner: string, repo: string): Promise<GitHubProfile[]>;
}
//# sourceMappingURL=github-api.service.d.ts.map