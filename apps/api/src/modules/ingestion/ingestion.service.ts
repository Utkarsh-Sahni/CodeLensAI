import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptoService } from '../auth/crypto.service';
import { FileReaderService } from './services/file-reader.service';
import { ChunkingService } from './services/chunking.service';
import { FileFilterService } from './services/file-filter.service';
import { SymbolExtractorService } from './services/symbol-extractor.service';
import { EmbeddingService } from './services/embedding.service';
import { ChunkEmbedderService } from './services/chunk-embedder.service';
import { RepositoryFile } from './services/file-reader.service';
import type { IngestionJobData } from '@codelens-ai/types';
import { INGESTION_QUEUE_NAME } from '@codelens-ai/types';

export interface IngestionResult {
  repositoryId: string;
  filesProcessed: number;
  chunksCreated: number;
  embeddingsGenerated: number;
  error?: string;
}

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly fileReader: FileReaderService,
    private readonly chunking: ChunkingService,
    private readonly fileFilter: FileFilterService,
    private readonly symbolExtractor: SymbolExtractorService,
    private readonly embedding: EmbeddingService,
    private readonly chunkEmbedder: ChunkEmbedderService,
    @InjectQueue(INGESTION_QUEUE_NAME) private readonly ingestionQueue: Queue,
  ) {}

  /**
   * Queue a repository for async ingestion.
   * Returns immediately; actual ingestion happens in worker.
   */
  async queueRepositoryIngestion(repositoryId: string): Promise<{ jobId: string }> {
    const repository = await this.prisma.repository.findUnique({
      where: { id: repositoryId },
      include: { owner: { include: { githubAccount: true } } },
    });

    if (!repository) {
      throw new NotFoundException('Repository not found');
    }

    if (!repository.owner.githubAccount) {
      throw new NotFoundException('User GitHub account not connected');
    }

    // Decrypt the GitHub token before passing to worker
    let decryptedToken: string;
    try {
      decryptedToken = this.crypto.decrypt(
        repository.owner.githubAccount.accessToken
      );
      this.logger.log(`[QUEUE] Token decrypted successfully`);
    } catch (error) {
      this.logger.error(`[QUEUE] Failed to decrypt token: ${(error as Error).message}`);
      throw new Error(`Failed to decrypt GitHub token: ${(error as Error).message}`);
    }

    // Mark as PENDING
    await this.prisma.repository.update({
      where: { id: repositoryId },
      data: {
        filesProcessed: 0,
      },
    });

    const jobData: IngestionJobData = {
      repositoryId,
      ownerId: repository.ownerId,
      repositoryFullName: repository.fullName,
      defaultBranch: repository.defaultBranch,
      githubToken: decryptedToken,
    };

    this.logger.log(`[QUEUE] Adding job to queue with data:`, jobData);
    const job = await this.ingestionQueue.add('ingest', jobData, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    });

    this.logger.log(
      `[QUEUE] Job added successfully with ID: ${job.id}`
    );
    this.logger.log(
      `Queued ingestion for ${repository.fullName} (job ${job.id})`
    );

    return { jobId: job.id ?? 'unknown' };
  }

  /**
   * Get ingestion status for a repository.
   */
  async getIngestionStatus(repositoryId: string) {
    const repo = await this.prisma.repository.findUnique({
      where: { id: repositoryId },
    });

    if (!repo) {
      throw new NotFoundException('Repository not found');
    }

    return {
      filesTotal: repo.filesTotal,
      filesProcessed: repo.filesProcessed,
      chunksCreated: repo.chunksCreated,
      percentComplete:
        repo.filesTotal > 0 ? Math.round((repo.filesProcessed / repo.filesTotal) * 100) : 0,
      startedAt: repo.ingestionStartedAt,
      completedAt: repo.ingestionCompletedAt,
      error: repo.ingestionError,
    };
  }

  /**
   * Main ingestion flow for a repository (called by worker).
   * Orchestrates: fetch → filter → chunk → extract symbols → embed.
   */
  async ingestRepository(
    repositoryId: string,
    githubToken: string,
    defaultBranch: string = 'main'
  ): Promise<IngestionResult> {
    try {
      const repository = await this.prisma.repository.findUnique({
        where: { id: repositoryId },
      });

      if (!repository) {
        throw new NotFoundException('Repository not found');
      }

      this.logger.log(
        `Starting ingestion for ${repository.fullName} (${defaultBranch})`
      );

      // Token comes already decrypted from queueRepositoryIngestion
      this.logger.log(`[INGEST] Using GitHub token (length: ${githubToken.length})`);

      // Step 1: Fetch all files from GitHub
      this.logger.log(`[INGEST] Starting to fetch repository files...`);
      this.logger.log(`[INGEST] Owner: ${repository.ownerLogin}, Repo: ${repository.name}, Branch: ${defaultBranch}`);
      const startTime = Date.now();
      let allFiles: any[] = [];
      try {
        allFiles = await this.fileReader.readRepositoryFiles(
          githubToken,
          repository.ownerLogin,
          repository.name,
          defaultBranch, // ref
        );
      } catch (error) {
        this.logger.error(`[INGEST] Failed to read files: ${(error as Error).message}`);
        throw error;
      }
      const fetchTime = Date.now() - startTime;

      this.logger.log(`[INGEST] Fetched ${allFiles.length} files from GitHub in ${fetchTime}ms`);
      if (allFiles.length === 0) {
        this.logger.warn(`[INGEST] WARNING: No files fetched! Check token permissions or repo.`);
      }

      // Step 2: Filter with security pipeline
      const indexableFiles = allFiles.filter((file) =>
        this.fileFilter.shouldIndex(file.path, file.size),
      );

      this.logger.log(`${indexableFiles.length} files passed security filters`);

      // Update progress
      await this.prisma.repository.update({
        where: { id: repositoryId },
        data: { filesTotal: indexableFiles.length },
      });

      let filesProcessed = 0;
      let chunksCreated = 0;

      // Step 3-6: Process each file with change detection
      for (const file of indexableFiles) {
        try {
          // Check if file has changed (SHA comparison)
          const existingDoc = await this.prisma.repositoryDocument.findUnique(
            {
              where: {
                repositoryId_path: {
                  repositoryId,
                  path: file.path,
                },
              },
            }
          );

          // Skip if unchanged (idempotent + incremental)
          if (existingDoc && existingDoc.fileSha === file.sha) {
            this.logger.debug(`Skipping ${file.path} (SHA unchanged)`);
            continue;
          }

          // Delete old chunks if file existed but changed
          if (existingDoc) {
            await this.prisma.documentChunk.deleteMany({
              where: { documentId: existingDoc.id },
            });
          }

          // Step 4: Chunk the file
          const chunks = this.chunking.chunkContent(file.content, {
            repositoryId,
            filePath: file.path,
            language: file.language,
            commitSha: defaultBranch,
          });

          if (chunks.length === 0) {
            this.logger.debug(`No chunks for ${file.path}`);
            continue;
          }

          // Step 5: Extract symbols for metadata
          const symbols = this.symbolExtractor.extractSymbols(file.content, file.language);
          chunks.forEach((chunk) => {
            const symbol = this.symbolExtractor.findSymbolForChunk(
              symbols,
              chunk.startLine,
              chunk.endLine,
            );

            if (symbol && chunk.metadata) {
              chunk.metadata.symbolName = symbol.name;
              chunk.metadata.symbolType = symbol.type;
            }
          });

          // Store document and chunks in database
          const doc = await this.prisma.repositoryDocument.upsert({
            where: {
              repositoryId_path: {
                repositoryId,
                path: file.path,
              },
            },
            update: {
              fileSha: file.sha,
              content: file.content,
              totalLines: file.content.split('\n').length,
            },
            create: {
              repositoryId,
              path: file.path,
              fileSha: file.sha,
              language: file.language as any, // Safe cast - file.language is already DocumentLanguage enum value
              content: file.content,
              totalLines: file.content.split('\n').length,
              commitSha: defaultBranch,
            },
          });

          // Create chunks (without embeddings yet)
          this.logger.log(`[INGEST] Creating ${chunks.length} chunks for ${file.path}`);
          this.logger.log(`[INGEST] Document ID: ${doc.id}, File path: ${file.path}`);

          const chunkData = chunks.map((chunk, i) => {
            try {
              const data = {
                documentId: doc.id,
                content: chunk.content,
                startLine: chunk.startLine,
                endLine: chunk.endLine,
                chunkIndex: i,
                metadata: chunk.metadata ? JSON.parse(JSON.stringify(chunk.metadata)) : {},
              };
              this.logger.debug(`[INGEST] Chunk ${i}: lines ${chunk.startLine}-${chunk.endLine}, content length: ${chunk.content.length}`);
              return data;
            } catch (error) {
              this.logger.error(`[INGEST] Failed to serialize metadata for chunk ${i}: ${(error as Error).message}`);
              return {
                documentId: doc.id,
                content: chunk.content,
                startLine: chunk.startLine,
                endLine: chunk.endLine,
                chunkIndex: i,
                metadata: {},
              };
            }
          });

          this.logger.log(`[INGEST] About to insert ${chunkData.length} chunk records for ${file.path}`);
          const storedChunks = await this.prisma.documentChunk.createMany({
            data: chunkData,
          });
          this.logger.log(`[INGEST] Successfully stored ${storedChunks.count} chunks for ${file.path}`);

          chunksCreated += storedChunks.count;
          filesProcessed++;

          // Update progress
          await this.prisma.repository.update({
            where: { id: repositoryId },
            data: { filesProcessed },
          });

          this.logger.log(
            `Processed ${file.path}: ${storedChunks.count} chunks (${filesProcessed}/${indexableFiles.length})`
          );
        } catch (error) {
          this.logger.error(
            `Failed to process file ${file.path}: ${(error as Error).message}`
          );
          // Continue with next file
        }
      }

      // Step 6.5: Clean up deleted files
      // Find all documents in this repo and check if they still exist in current commit
      const allDocs = await this.prisma.repositoryDocument.findMany({
        where: { repositoryId },
        select: { id: true, path: true },
      });

      const currentFilePaths = new Set(indexableFiles.map((f) => f.path));
      let filesDeleted = 0;

      for (const doc of allDocs) {
        if (!currentFilePaths.has(doc.path)) {
          // File was deleted — remove document and all chunks
          this.logger.log(`Deleting ${doc.path} (removed from repository)`);

          // This cascade-deletes document chunks automatically
          await this.prisma.repositoryDocument.delete({
            where: { id: doc.id },
          });

          filesDeleted++;
        }
      }

      if (filesDeleted > 0) {
        this.logger.log(`Cleaned up ${filesDeleted} deleted files and their chunks`);
      }

      // Step 7: Generate embeddings for all new chunks
      const stats = await this.chunkEmbedder.embedRepository(repositoryId);

      this.logger.log(`Generated ${stats.embedded} embeddings`);

      // Mark as COMPLETED
      await this.prisma.repository.update({
        where: { id: repositoryId },
        data: {
          ingestionCompletedAt: new Date(),
          chunksCreated,
        },
      });

      return {
        repositoryId,
        filesProcessed,
        chunksCreated,
        embeddingsGenerated: stats.embedded,
      };
    } catch (error) {
      const errorMessage = (error as Error).message;
      const errorStack = (error as Error).stack || '';
      this.logger.error(`Ingestion failed: ${errorMessage}`);
      this.logger.error(`[INGEST] Full error:\n${errorStack}`);

      // Mark as FAILED (only if repo exists)
      try {
        const repo = await this.prisma.repository.findUnique({
          where: { id: repositoryId },
        });
        if (repo) {
          await this.prisma.repository.update({
            where: { id: repositoryId },
            data: {
              ingestionError: errorMessage,
            },
          });
        }
      } catch (updateError) {
        this.logger.error(`Failed to update repository error status: ${(updateError as Error).message}`);
      }

      throw error;
    }
  }
}
