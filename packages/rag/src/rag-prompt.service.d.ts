import type { RetrievalContext } from './retrieval.service';
export interface RAGPromptInput {
    diff: string;
    retrievedContext: RetrievalContext[];
    repositoryName: string;
    prTitle?: string;
    prDescription?: string;
    baseSha?: string;
    headSha?: string;
}
export interface PromptMetrics {
    diffLines: number;
    contextChunks: number;
    contextCharacters: number;
    totalPromptCharacters: number;
}
/**
 * RAGPromptService constructs enhanced prompts for Claude.
 *
 * Transforms: diff-only → diff + relevant code context
 */
export declare class RAGPromptService {
    /**
     * Builds a comprehensive code review prompt with context.
     */
    buildCodeReviewPrompt(input: RAGPromptInput): string;
    /**
     * Formats retrieved context chunks with metadata.
     */
    private formatRetrievedContext;
    /**
     * Maps language to markdown code fence hint.
     */
    private getLanguageHint;
    /**
     * Builds parallel prompts for testing RAG effectiveness.
     */
    buildDebugPrompt(input: RAGPromptInput): {
        withContext: string;
        withoutContext: string;
    };
    /**
     * Calculate prompt size metrics for monitoring.
     */
    getPromptMetrics(input: RAGPromptInput): PromptMetrics;
    /**
     * Build multi-commit prompts for base vs main comparison.
     */
    buildMultiCommitPrompts(input: RAGPromptInput): {
        baseReview: string;
        mainReview?: string;
    };
}
