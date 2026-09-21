import { PrismaClient } from '@prisma/client';
export interface ChangedFile {
    path: string;
    status: 'added' | 'modified' | 'deleted';
    hunks?: Array<{
        oldStart: number;
        oldLines: number;
        newStart: number;
        newLines: number;
        content: string;
    }>;
}
export interface RetrievalContext {
    path: string;
    content: string;
    score: number;
    startLine: number;
    endLine: number;
    symbolName?: string;
    symbolType?: string;
    commitSha?: string;
    branch?: string;
    language?: string;
}
export interface RetrievalOptions {
    commitSha?: string;
    branch?: string;
    limit?: number;
}
export interface SearchResult {
    id: string;
    content: string;
    filePath: string;
    startLine: number;
    endLine: number;
    symbolName?: string;
    symbolType?: string;
    similarity: number;
    branch: string;
    commitSha: string;
    language: string;
}
/**
 * RetrievalService generates PR-aware context retrieval.
 *
 * Instead of retrieving random repository code, it:
 * 1. Analyzes what changed in the PR
 * 2. Generates targeted queries for related code
 * 3. Retrieves relevant chunks with similarity scores
 * 4. Returns ranked context for LLM review
 */
export declare class RetrievalService {
    private readonly search;
    private readonly prisma;
    constructor(search: {
        searchSimilarCode: (query: string, repoId: string, opts?: any) => Promise<SearchResult[]>;
    }, prisma: PrismaClient);
    /**
     * Retrieves context relevant to a PR diff.
     *
     * @param repositoryId Repository ID
     * @param changedFiles Files changed in the PR
     * @param options Commit/branch filtering and limit
     * @returns Ranked list of relevant code chunks
     */
    retrieveRelevantContext(repositoryId: string, changedFiles: ChangedFile[], options?: RetrievalOptions): Promise<RetrievalContext[]>;
    /**
     * Generates smart queries based on what changed.
     */
    private generateRetrievalQueries;
    /**
     * Retrieves context for PR review with multi-commit strategy.
     */
    retrieveContextWithHistory(repositoryId: string, changedFiles: ChangedFile[], baseSha: string, mainHeadSha?: string): Promise<{
        baseContext: RetrievalContext[];
        mainContext?: RetrievalContext[];
    }>;
    /**
     * Get statistics about retrieval performance.
     */
    getRetrievalStats(repositoryId: string): Promise<{
        totalChunks: number;
        avgSimilarity: number;
        languages: string[];
        commits: string[];
    }>;
}
