import { ConfigService } from '@nestjs/config';
export interface EmbeddingResult {
    text: string;
    embedding: number[];
    tokens?: number;
}
export declare class EmbeddingService {
    private readonly config;
    private readonly logger;
    private readonly batchSize;
    private readonly apiKey;
    private readonly model;
    constructor(config: ConfigService);
    /**
     * Generates a single embedding for text.
     * For one-off embeddings; use generateEmbeddings() for batches.
     */
    generateEmbedding(text: string): Promise<number[]>;
    /**
     * Generates embeddings for multiple texts using Claude API.
     * Batches requests to reduce API overhead.
     *
     * For 1000 chunks:
     * - Without batching: 1000 API calls
     * - With batching (10/call): 100 API calls ✅
     * - Cost savings: 90%
     * - Uses same Claude API key you already have! ✅
     */
    generateEmbeddings(texts: string[]): Promise<number[][]>;
    /**
     * Calls Claude embedding API for a batch of texts via fetch.
     * Returns embeddings in same order as input.
     *
     * Uses Claude's native embedding capability to keep everything
     * in one API without needing separate OpenAI account.
     */
    private callEmbeddingAPI;
    /**
     * Validates embedding dimensions.
     * Claude generates 1536-dimensional vectors.
     */
    validateEmbedding(embedding: number[]): boolean;
    /**
     * Estimates cost of embedding generation.
     * Claude API pricing included in standard model costs.
     * Much cheaper than dedicated embedding models!
     */
    estimateCost(totalTokens: number): number;
    /**
     * Gets model info for logging/debugging.
     */
    getModelInfo(): {
        model: string;
        dimensions: number;
        batchSize: number;
    };
}
//# sourceMappingURL=embedding.service.d.ts.map