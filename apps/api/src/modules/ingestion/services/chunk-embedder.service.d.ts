import { PrismaService } from '../../../prisma/prisma.service';
import { EmbeddingService } from './embedding.service';
export interface ChunkToEmbed {
    id: string;
    content: string;
    tokens?: number;
}
export declare class ChunkEmbedderService {
    private readonly prisma;
    private readonly embedding;
    private readonly logger;
    constructor(prisma: PrismaService, embedding: EmbeddingService);
    /**
     * Generates embeddings for DocumentChunks that don't have them yet.
     * Orchestrates the full pipeline:
     * 1. Query chunks without embeddings
     * 2. Extract texts
     * 3. Generate embeddings (batched)
     * 4. Store back in database
     */
    embedChunksForDocument(documentId: string): Promise<{
        embedded: number;
        skipped: number;
    }>;
    /**
     * Generates embeddings for all chunks in a repository.
     * Useful for batch processing after initial ingestion.
     */
    embedRepository(repositoryId: string): Promise<{
        embedded: number;
        skipped: number;
        documents: number;
    }>;
    /**
     * Gets embedding statistics for a document.
     */
    getEmbeddingStats(documentId: string): Promise<{
        total: number;
        embedded: number;
        pending: number;
        percentComplete: number;
    }>;
}
//# sourceMappingURL=chunk-embedder.service.d.ts.map