export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
}

export interface Repository {
  id: string;
  owner: string;
  name: string;
  url: string;
  createdAt: Date;
}

export interface AnalysisResult {
  id: string;
  repositoryId: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  result?: unknown;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}
