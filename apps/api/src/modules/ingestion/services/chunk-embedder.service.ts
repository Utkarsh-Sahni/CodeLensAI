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

    // `embedding` is an Unsupported("vector") column — Prisma's query builder
    // can't filter on it, so this needs raw SQL. Only chunks missing an
    // embedding are fetched, so re-running this doesn't re-embed everything.
    const chunks = await this.prisma.$queryRawUnsafe<ChunkToEmbed[]>(
      `SELECT id, content FROM document_chunks WHERE "documentId" = $1 AND embedding IS NULL`,
      documentId
    );

    if (chunks.length === 0) {
      this.logger.debug(`No chunks to embed for document ${documentId}`);
      return { embedded: 0, skipped: 0 };
    }

    const { embedded, failed } = await this.embedChunks(chunks);
    return { embedded, skipped: failed };
  }

  /**
   * Generates embeddings for a set of chunks (batched via EmbeddingService)
   * and writes each one back to its row via raw SQL — pgvector needs the
   * array cast to `vector`, which Prisma's query builder can't express.
   */
  private async embedChunks(
    chunks: ChunkToEmbed[]
  ): Promise<{ embedded: number; failed: number }> {
    // Voyage's API rejects the whole batch on a single empty/whitespace-only
    // input, which would otherwise fail every chunk in this call, not just
    // the bad one — guard here regardless of whether the chunker should
    // have produced this already.
    const validChunks = chunks.filter((chunk) => chunk.content.trim().length > 0);
    const emptyCount = chunks.length - validChunks.length;
    if (emptyCount > 0) {
      this.logger.warn(`Skipping ${emptyCount} empty/whitespace-only chunk(s)`);
    }

    this.logger.log(`Found ${validChunks.length} chunks to embed`);

    if (validChunks.length === 0) {
      return { embedded: 0, failed: emptyCount };
    }

    const texts = validChunks.map((chunk) => chunk.content);

    let embeddings: number[][] = [];
    try {
      embeddings = await this.embedding.generateEmbeddings(texts);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to generate embeddings: ${message}`);
      throw error;
    }

    if (embeddings.length !== validChunks.length) {
      this.logger.error(
        `Embedding count mismatch: got ${embeddings.length}, expected ${validChunks.length}`
      );
      throw new Error('Embedding generation failed - count mismatch');
    }

    let embedded = 0;
    let failed = emptyCount;

    for (let i = 0; i < validChunks.length; i++) {
      const chunk = validChunks[i];
      const embedding = embeddings[i];

      try {
        if (!this.embedding.validateEmbedding(embedding)) {
          this.logger.warn(`Skipping chunk ${chunk.id} - invalid embedding dimensions`);
          failed++;
          continue;
        }

        const embeddingStr = `[${embedding.join(',')}]`;
        await this.prisma.$executeRawUnsafe(
          `UPDATE document_chunks SET embedding = $1::vector WHERE id = $2`,
          embeddingStr,
          chunk.id
        );

        embedded++;

        if ((i + 1) % 10 === 0) {
          this.logger.debug(`Progress: embedded ${i + 1}/${validChunks.length} chunks`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to store embedding for chunk ${chunk.id}: ${message}`);
        failed++;
      }
    }

    this.logger.log(`Completed embedding: ${embedded} embedded, ${failed} failed`);
    return { embedded, failed };
  }

  /**
   * Generates embeddings for all chunks in a repository.
   * Fetches chunks across every document in one query and embeds them
   * together in Voyage-sized batches (EmbeddingService.batchSize), instead of
   * one API call per document — that fragmentation meant a 92-file repo made
   * 92+ separate rate-limited calls instead of ~1 per 128 chunks.
   */
  async embedRepository(repositoryId: string): Promise<{
    embedded: number;
    skipped: number;
    documents: number;
  }> {
    this.logger.log(`Starting embedding generation for repository ${repositoryId}`);

    const documents = await this.prisma.repositoryDocument.findMany({
      where: { repositoryId },
      select: { id: true },
    });

    if (documents.length === 0) {
      this.logger.debug(`No documents found for repository ${repositoryId}`);
      return { embedded: 0, skipped: 0, documents: 0 };
    }

    // Only chunks missing an embedding — re-running ingestion on an
    // already-indexed repo would otherwise re-embed every existing chunk on
    // every run, scaling Voyage API cost with total repo size instead of
    // with what actually changed.
    const chunks = await this.prisma.$queryRawUnsafe<ChunkToEmbed[]>(
      `SELECT dc.id, dc.content FROM document_chunks dc
       JOIN repository_documents rd ON dc."documentId" = rd.id
       WHERE rd."repositoryId" = $1 AND dc.embedding IS NULL`,
      repositoryId
    );

    if (chunks.length === 0) {
      this.logger.debug(`No unembedded chunks found for repository ${repositoryId}`);
      return { embedded: 0, skipped: 0, documents: documents.length };
    }

    this.logger.log(
      `Embedding ${chunks.length} new/changed chunks across ${documents.length} documents`
    );

    const { embedded, failed } = await this.embedChunks(chunks);

    this.logger.log(
      `Completed embedding for repository ${repositoryId}: ` +
        `${embedded} embedded, ${failed} failed across ${documents.length} documents`
    );

    return { embedded, skipped: failed, documents: documents.length };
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
    const [total, embeddedRows] = await Promise.all([
      this.prisma.documentChunk.count({
        where: { documentId },
      }),
      // `embedding` is an Unsupported("vector") column — Prisma's query
      // builder can't filter on it, so this needs raw SQL.
      this.prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
        `SELECT COUNT(*) as count FROM document_chunks WHERE "documentId" = $1 AND embedding IS NOT NULL`,
        documentId
      ),
    ]);
    const embedded = Number(embeddedRows[0]?.count ?? 0);

    const pending = total - embedded;
    const percentComplete = total === 0 ? 0 : Math.round((embedded / total) * 100);

    return { total, embedded, pending, percentComplete };
  }
}
