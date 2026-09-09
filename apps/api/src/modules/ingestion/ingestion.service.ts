import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { FileReaderService } from './services/file-reader.service';
import { ChunkingService } from './services/chunking.service';
import { RepositoryFile } from './services/file-reader.service';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fileReader: FileReaderService,
    private readonly chunking: ChunkingService
  ) {}

  async ingestRepository(repositoryId: string, ref: string = 'HEAD') {
    const startTime = Date.now();

    try {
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

      const token = repository.owner.githubAccount.accessToken;

      this.logger.log(`Starting ingestion of ${repository.fullName} (ref: ${ref})`);

      const files = await this.fileReader.readRepositoryFiles(
        token,
        repository.ownerLogin,
        repository.name,
        ref
      );

      const commitSha = await this.getCommitSha(token, repository, ref);

      for (const file of files) {
        await this.storeDocument(repositoryId, file, commitSha);
      }

      const duration = Date.now() - startTime;
      this.logger.log(`Completed ingestion of ${files.length} files in ${duration}ms`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Error ingesting repository ${repositoryId}: ${message}`);
      throw error;
    }
  }

  private async storeDocument(
    repositoryId: string,
    file: RepositoryFile,
    commitSha: string
  ) {
    // Check if file SHA has changed (to avoid unnecessary re-chunking)
    const existing = await (this.prisma as any).repositoryDocument.findUnique({
      where: {
        repositoryId_path_commitSha: {
          repositoryId,
          path: file.path,
          commitSha,
        },
      },
    });

    // If file SHA is identical, skip re-chunking
    if (existing && existing.fileSha === file.sha) {
      this.logger.debug(`Skipping ${file.path} (SHA unchanged)`);
      return;
    }

    const document = await (this.prisma as any).repositoryDocument.upsert({
      where: {
        repositoryId_path_commitSha: {
          repositoryId,
          path: file.path,
          commitSha,
        },
      },
      update: {
        content: file.content,
        fileSha: file.sha,
        totalLines: this.chunking.countLines(file.content),
        language: file.language as any,
      },
      create: {
        repositoryId,
        path: file.path,
        content: file.content,
        fileSha: file.sha,
        commitSha,
        totalLines: this.chunking.countLines(file.content),
        language: file.language as any,
      },
    });

    // Delete old chunks (only if file changed)
    await (this.prisma as any).documentChunk.deleteMany({
      where: { documentId: document.id },
    });

    // Create new chunks with rich metadata
    const chunks = this.chunking.chunkContent(file.content, {
      filePath: file.path,
      language: file.language,
      commitSha,
      repositoryId,
      documentId: document.id,
    });
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      await (this.prisma as any).documentChunk.create({
        data: {
          documentId: document.id,
          content: chunk.content,
          startLine: chunk.startLine,
          endLine: chunk.endLine,
          chunkIndex: i,
          metadata: chunk.metadata,
        },
      });
    }

    this.logger.log(`Stored ${file.path} with ${chunks.length} chunks (SHA: ${file.sha})`);
  }

  private async getCommitSha(
    token: string,
    repository: any,
    ref: string
  ): Promise<string> {
    if (ref !== 'HEAD') {
      return ref;
    }

    const response = await fetch(
      `https://api.github.com/repos/${repository.ownerLogin}/${repository.name}/commits?per_page=1`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'CodeLensAI',
        },
      }
    );

    const commits = (await response.json()) as any[];
    return commits[0]?.sha || 'unknown';
  }
}