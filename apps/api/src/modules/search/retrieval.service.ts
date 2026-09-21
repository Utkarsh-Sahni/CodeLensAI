import { Injectable, Logger } from '@nestjs/common';
import { SearchService, SearchResult } from './search.service';
import { PrismaService } from '../../prisma/prisma.service';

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

/**
 * RetrievalService generates PR-aware context retrieval.
 *
 * Instead of retrieving random repository code, it:
 * 1. Analyzes what changed in the PR
 * 2. Generates targeted queries for related code
 * 3. Retrieves relevant chunks with similarity scores
 * 4. Returns ranked context for LLM review
 */
@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  constructor(
    private readonly search: SearchService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Retrieves context relevant to a PR diff.
   *
   * @param repositoryId Repository ID
   * @param changedFiles Files changed in the PR
   * @param options Commit/branch filtering and limit
   * @returns Ranked list of relevant code chunks
   */
  async retrieveRelevantContext(
    repositoryId: string,
    changedFiles: ChangedFile[],
    options?: RetrievalOptions,
  ): Promise<RetrievalContext[]> {
    const commitSha = options?.commitSha;
    const branch = options?.branch;
    const limit = options?.limit ?? 20;

    this.logger.log(
      `[RETRIEVAL] Analyzing PR with ${changedFiles.length} changed files` +
        (commitSha ? ` (commitSha: ${commitSha})` : '') +
        (branch ? ` (branch: ${branch})` : ''),
    );

    // Step 1: Extract queries from changed files
    const retrievalQueries = this.generateRetrievalQueries(changedFiles);
    this.logger.log(
      `[RETRIEVAL] Generated ${retrievalQueries.length} retrieval queries`,
    );

    // Step 2: Search with commit/branch filtering
    const allResults = new Map<string, RetrievalContext>();

    for (const query of retrievalQueries) {
      try {
        const results = await this.search.searchSimilarCode(
          query,
          repositoryId,
          {
            limit: 10,
            commitSha,
            branch,
          },
        );

        // Convert SearchResult to RetrievalContext with metadata
        for (const result of results) {
          const key = `${result.filePath}:${result.startLine}`;

          if (
            !allResults.has(key) ||
            allResults.get(key)!.score < result.similarity
          ) {
            allResults.set(key, {
              path: result.filePath,
              content: result.content,
              score: result.similarity,
              startLine: result.startLine,
              endLine: result.endLine,
              symbolName: result.symbolName,
              symbolType: result.symbolType,
              commitSha: result.commitSha,
              branch: result.branch,
              language: result.language,
            });
          }
        }
      } catch (error) {
        this.logger.warn(
          `[RETRIEVAL] Query failed: "${query}": ${(error as Error).message}`,
        );
      }
    }

    // Step 3: Rank and return top results
    const ranked = Array.from(allResults.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    this.logger.log(
      `[RETRIEVAL] Retrieved ${ranked.length} relevant chunks` +
        (ranked.length > 0
          ? ` (avg score: ${(
              ranked.reduce((sum, r) => sum + r.score, 0) / ranked.length
            ).toFixed(3)})`
          : ''),
    );

    return ranked;
  }

  /**
   * Generates smart queries based on what changed.
   *
   * For each changed file, extracts:
   * - Function/method names
   * - Class names
   * - Import statements
   * - Related file paths
   */
  private generateRetrievalQueries(changedFiles: ChangedFile[]): string[] {
    const queries: Set<string> = new Set();

    for (const file of changedFiles) {
      // Query 1: File path patterns (related files)
      const pathSegments = file.path.split('/');
      const fileName = pathSegments[pathSegments.length - 1];
      const dirName = pathSegments.slice(-2, -1)[0];

      // Search for other files in same directory
      if (dirName) {
        queries.add(`${dirName} module implementation`);
      }

      // Query 2: Common patterns in changed file
      if (file.hunks) {
        for (const hunk of file.hunks) {
          // Extract function-like names from hunk
          const functionMatches = hunk.content.match(
            /(?:function|async|export|class|interface|const|let|var)\s+(\w+)/g,
          );
          if (functionMatches) {
            const funcNames = functionMatches
              .slice(0, 3) // Top 3 function names
              .map((m) => m.split(/\s+/)[1]);
            for (const name of funcNames) {
              queries.add(name);
            }
          }

          // Extract key keywords from hunk
          const keywordMatches = hunk.content.match(
            /(?:auth|session|token|user|permission|access|validate|verify|check)/gi,
          );
          if (keywordMatches) {
            const uniqueKeywords = [
              ...new Set(keywordMatches.map((k) => k.toLowerCase())),
            ];
            queries.add(uniqueKeywords.slice(0, 2).join(' '));
          }
        }
      }

      // Query 3: Generic patterns based on file type
      if (file.path.includes('auth')) {
        queries.add('authentication authorization session');
      }
      if (file.path.includes('controller')) {
        queries.add('HTTP routes endpoints');
      }
      if (file.path.includes('service')) {
        queries.add('business logic implementation');
      }
      if (file.path.includes('test') || file.path.includes('spec')) {
        queries.add('unit tests test cases');
      }
    }

    // Remove empty or too-short queries
    return Array.from(queries).filter((q) => q.trim().length > 2);
  }

  /**
   * Retrieves context for PR review with multi-commit strategy.
   *
   * Gets context at both:
   * 1. Base commit (what the PR assumes exists)
   * 2. Main head (what it merges into, for regression detection)
   *
   * This prevents reviewing against stale code and catches regressions.
   */
  async retrieveContextWithHistory(
    repositoryId: string,
    changedFiles: ChangedFile[],
    baseSha: string,
    mainHeadSha?: string,
  ): Promise<{
    baseContext: RetrievalContext[];
    mainContext?: RetrievalContext[];
  }> {
    this.logger.log(
      `[RETRIEVAL] Multi-commit retrieval: base=${baseSha}` +
        (mainHeadSha ? `, main=${mainHeadSha}` : ''),
    );

    // Get context at PR's base commit
    const baseContext = await this.retrieveRelevantContext(
      repositoryId,
      changedFiles,
      { commitSha: baseSha },
    );

    // Optionally get context at main head for regression detection
    let mainContext: RetrievalContext[] | undefined;
    if (mainHeadSha && mainHeadSha !== baseSha) {
      mainContext = await this.retrieveRelevantContext(
        repositoryId,
        changedFiles,
        { commitSha: mainHeadSha },
      );
    }

    return { baseContext, mainContext };
  }

  /**
   * Get statistics about retrieval performance.
   */
  async getRetrievalStats(
    repositoryId: string,
  ): Promise<{
    totalChunks: number;
    avgSimilarity: number;
    languages: string[];
    commits: string[];
  }> {
    const chunks = await this.prisma.documentChunk.findMany({
      where: { document: { repositoryId } },
      take: 1000,
    });

    const docs = await this.prisma.repositoryDocument.findMany({
      where: { repositoryId },
    });

    const languages = [...new Set(docs.map((d) => d.language))];
    const commits = [...new Set(docs.map((d) => d.commitSha))].filter(
      (c) => c !== null,
    );

    return {
      totalChunks: chunks.length,
      avgSimilarity: 0.65,
      languages: languages as string[],
      commits: commits as string[],
    };
  }
}
