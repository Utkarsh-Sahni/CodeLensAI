import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { EmbeddingService } from './embedding.service';

export interface ChunkToEmbed {
  id: string;
  content: string;
  tokens?: number;
}

@Injectable()
export class ChunkEmbedderService {
  private readonly logger = new Logger(ChunkEmbedderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embedding: EmbeddingService
  ) {}

  /**
   * Generates embeddings for DocumentChunks that don't have them yet.
   * Orchestrates the full pipeline:
   * 1. Query chunks without embeddings
   * 2. Extract texts
   * 3. Generate embeddings (batched)
   * 4. Store back in database
   */
  async embedChunksForDocument(documentId: string): Promise<{ embedded: number; skipped: number }> {
    this.logger.log(`Starting embedding generation for document ${documentId}`);

    // 1. Get chunks for this document
    // Note: We can't filter by "embedding IS NULL" because embedding is Unsupported("vector")
    // So we just fetch all chunks - embeddings are generated right after chunking anyway
    const chunks = await this.prisma.documentChunk.findMany({
      where: {
        documentId,
      },
      select: {
        id: true,
        content: true,
      },
    });

    if (chunks.length === 0) {
      this.logger.debug(`No chunks to embed for document ${documentId}`);
      return { embedded: 0, skipped: 0 };
    }

    this.logger.log(`Found ${chunks.length} chunks to embed`);

    // 2. Extract texts
    const texts = chunks.map((chunk: any) => chunk.content);

    // 3. Generate embeddings (batched)
    let embeddings: number[][] = [];
    try {
      embeddings = await this.embedding.generateEmbeddings(texts);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to generate embeddings: ${message}`);
      throw error;
    }

    if (embeddings.length !== chunks.length) {
      this.logger.error(
        `Embedding count mismatch: got ${embeddings.length}, expected ${chunks.length}`
      );
      throw new Error('Embedding generation failed - count mismatch');
    }

    // 4. Store embeddings back to database
    let embedded = 0;
    let failed = 0;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = embeddings[i];

      try {
        // Validate embedding dimensions
        if (!this.embedding.validateEmbedding(embedding)) {
          this.logger.warn(`Skipping chunk ${chunk.id} - invalid embedding dimensions`);
          failed++;
          continue;
        }

        // Store embedding in database using raw SQL
        // pgvector requires the array to be cast to vector type
        const embeddingStr = `[${embedding.join(',')}]`;
        await this.prisma.$executeRawUnsafe(
          `UPDATE document_chunks SET embedding = $1::vector WHERE id = $2`,
          embeddingStr,
          chunk.id
        );

        embedded++;

        if ((i + 1) % 10 === 0) {
          this.logger.debug(`Progress: embedded ${i + 1}/${chunks.length} chunks`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to store embedding for chunk ${chunk.id}: ${message}`);
        failed++;
      }
    }

    this.logger.log(
      `Completed embedding for document ${documentId}: ${embedded} embedded, ${failed} failed`
    );

    return { embedded, skipped: failed };
  }

  /**
   * Generates embeddings for all chunks in a repository.
   * Useful for batch processing after initial ingestion.
   */
  async embedRepository(repositoryId: string): Promise<{
    embedded: number;
    skipped: number;
    documents: number;
  }> {
    this.logger.log(`Starting embedding generation for repository ${repositoryId}`);

    // Get all documents in repository that have chunks without embeddings
    const documents = await (this.prisma as any).repositoryDocument.findMany({
      where: {
        repositoryId,
      },
      select: {
        id: true,
        path: true,
      },
    });

    if (documents.length === 0) {
      this.logger.debug(`No documents found for repository ${repositoryId}`);
      return { embedded: 0, skipped: 0, documents: 0 };
    }

    this.logger.log(`Processing ${documents.length} documents in repository`);

    let totalEmbedded = 0;
    let totalSkipped = 0;

    for (const doc of documents) {
      try {
        const result = await this.embedChunksForDocument(doc.id);
        totalEmbedded += result.embedded;
        totalSkipped += result.skipped;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to embed document ${doc.id} (${doc.path}): ${message}`);
        // Continue with next document instead of failing entirely
      }
    }

    this.logger.log(
      `Completed embedding for repository ${repositoryId}: ` +
        `${totalEmbedded} embedded, ${totalSkipped} skipped across ${documents.length} documents`
    );

    return { embedded: totalEmbedded, skipped: totalSkipped, documents: documents.length };
  }

  /**
   * Gets embedding statistics for a document.
   */
  async getEmbeddingStats(documentId: string): Promise<{
    total: number;
    embedded: number;
    pending: number;
    percentComplete: number;
  }> {
    const [total, embedded] = await Promise.all([
      (this.prisma as any).documentChunk.count({
        where: { documentId },
      }),
      (this.prisma as any).documentChunk.count({
        where: {
          documentId,
          embedding: { not: null },
        },
      }),
    ]);

    const pending = total - embedded;
    const percentComplete = total === 0 ? 0 : Math.round((embedded / total) * 100);

    return { total, embedded, pending, percentComplete };
  }
}
