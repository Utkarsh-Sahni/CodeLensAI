// Shared contracts between the API, worker and web app.

export type ReviewStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

export type FindingSeverity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type FindingCategory =
  | 'BUG'
  | 'SECURITY'
  | 'PERFORMANCE'
  | 'STYLE'
  | 'MAINTAINABILITY'
  | 'TESTING'
  | 'DOCUMENTATION';

export type PullRequestState = 'OPEN' | 'CLOSED' | 'MERGED';

export type IngestionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  githubLogin: string | null;
}

/** A repo on GitHub the user can connect, as shown in the picker. */
export interface AvailableRepository {
  githubRepoId: string;
  fullName: string;
  name: string;
  ownerLogin: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  description: string | null;
  /** True when this repo is already connected to CodeLens. */
  connected: boolean;
  /** GitHub only lets us install webhooks where the user has admin. */
  canConnect: boolean;
}

/** A repo connected to CodeLens. */
export interface ConnectedRepository {
  id: string;
  githubRepoId: string;
  fullName: string;
  name: string;
  ownerLogin: string;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  description: string | null;
  reviewEnabled: boolean;
  createdAt: string;
}

export interface GitHubFile {
  name: string;
  path: string;
  sha: string;
  size: number;
  url: string;
  html_url: string;
}

export type DocumentLanguage =
  | 'TYPESCRIPT'
  | 'JAVASCRIPT'
  | 'PYTHON'
  | 'JAVA'
  | 'GO'
  | 'RUST'
  | 'CPP'
  | 'CSHARP'
  | 'RUBY'
  | 'PHP'
  | 'SQL'
  | 'MARKDOWN'
  | 'JSON'
  | 'YAML'
  | 'XML'
  | 'HTML'
  | 'CSS'
  | 'UNKNOWN';

export interface DocumentChunk {
  id: string;
  documentId: string;
  content: string;
  startLine: number;
  endLine: number;
  chunkIndex: number;
  embedding?: number[];
  createdAt: string;
}

export interface RepositoryDocument {
  id: string;
  repositoryId: string;
  path: string;
  language: DocumentLanguage;
  content: string;
  commitSha: string;
  totalLines: number;
  chunks: DocumentChunk[];
  createdAt: string;
}
/** Job payload enqueued for the worker. */
export interface ReviewJobData {
  reviewId: string;
  pullRequestId: string;
  repositoryId: string;
  repositoryFullName: string;
  prNumber: number;
  commitSha: string;
  githubToken: string; // OAuth token to fetch the PR diff
}

export const REVIEW_QUEUE_NAME = 'review';

/** Job payload for repository ingestion (file fetching, chunking, embedding). */
export interface IngestionJobData {
  repositoryId: string;
  ownerId: string;
  repositoryFullName: string;
  defaultBranch: string;
  githubToken: string;  // OAuth token to fetch files
}

export const INGESTION_QUEUE_NAME = 'ingestion';
