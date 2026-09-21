import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmbeddingService } from '../ingestion/services/embedding.service';
import { DocumentLanguage } from '@prisma/client';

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
  language: DocumentLanguage;
}

export interface SearchOptions {
  branch?: string;
  commitSha?: string;
  language?: DocumentLanguage;
  symbolType?: string;
  filePath?: string;
  limit?: number;
}

export interface AdvancedSearchFilters extends SearchOptions {
  minSimilarity?: number;
  filePath?: string;
}

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embedding: EmbeddingService,
  ) {}

  /**
   * Search for similar code in a repository.
   *
   * @param query Natural language or code query
   * @param repositoryId Repository to search
   * @param options Filtering options (branch, commit, language)
   * @returns Top-K most similar chunks with similarity scores
   */
  async searchSimilarCode(
    query: string,
    repositoryId: string,
    options?: SearchOptions,
  ): Promise<SearchResult[]> {
    if (!query || query.trim().length === 0) {
      throw new Error('Query cannot be empty');
    }

    // Step 1: Generate embedding for query
    const queryEmbedding = await this.embedding.generateEmbedding(query);
    this.logger.log(
      `Searching for: "${query.substring(0, 50)}..." in repo ${repositoryId}`,
    );

    // Step 2: Convert embedding to PostgreSQL vector format
    const embeddingStr = `[${queryEmbedding.join(',')}]`;
    const limit = options?.limit || 10;

    // Step 3: Build raw SQL query for vector search with metadata filtering
    let sql = `
      SELECT
        dc.id,
        dc.content,
        dc."startLine",
        dc."endLine",
        dc.metadata,
        rd.path,
        rd.branch,
        rd."commitSha",
        rd.language,
        1 - (dc.embedding <=> $1::vector) as similarity
      FROM document_chunks dc
      JOIN repository_documents rd ON dc."documentId" = rd.id
      WHERE rd."repositoryId" = $2
    `;

    const params: any[] = [embeddingStr, repositoryId];

    // Add optional filters
    if (options?.branch) {
      sql += ` AND rd.branch = $${params.length + 1}`;
      params.push(options.branch);
    }

    if (options?.commitSha) {
      sql += ` AND rd."commitSha" = $${params.length + 1}`;
      params.push(options.commitSha);
    }

    if (options?.language) {
      sql += ` AND rd.language::text = $${params.length + 1}`;
      params.push(options.language);
    }

    if (options?.symbolType) {
      sql += ` AND dc.metadata->>'symbolType' = $${params.length + 1}`;
      params.push(options.symbolType);
    }

    if (options?.filePath) {
      sql += ` AND rd.path LIKE $${params.length + 1}`;
      params.push(`%${options.filePath}%`);
    }

    // Order by similarity and limit
    sql += ` ORDER BY dc.embedding <=> $1::vector LIMIT $${params.length + 1}`;
    params.push(limit);

    // Step 4: Execute raw query
    const rows = await this.prisma.$queryRawUnsafe<
      Array<{
        id: string;
        content: string;
        startLine: number;
        endLine: number;
        metadata: any;
        path: string;
        branch: string;
        commitSha: string;
        language: DocumentLanguage;
        similarity: number;
      }>
    >(sql, ...params);

    // Step 5: Transform results
    return rows.map((row) => ({
      id: row.id,
      content: row.content,
      filePath: row.path,
      startLine: row.startLine,
      endLine: row.endLine,
      symbolName: row.metadata?.symbolName,
      symbolType: row.metadata?.symbolType,
      similarity: Math.max(0, Math.min(1, row.similarity)), // Clamp to [0, 1]
      branch: row.branch,
      commitSha: row.commitSha,
      language: row.language,
    }));
  }

  /**
   * Advanced search with multiple filters and minimum similarity threshold.
   */
  async advancedSearch(
    query: string,
    repositoryId: string,
    filters: AdvancedSearchFilters,
  ): Promise<SearchResult[]> {
    const results = await this.searchSimilarCode(query, repositoryId, filters);

    // Filter by minimum similarity if specified
    if (filters.minSimilarity !== undefined) {
      return results.filter((r) => r.similarity >= filters.minSimilarity!);
    }

    return results;
  }


  /**
   * Get statistics about indexed code in a repository.
   */
  async getRepositoryStats(repositoryId: string): Promise<{
    totalDocuments: number;
    totalChunks: number;
    languages: Record<string, number>;
    branches: string[];
    latestCommitSha?: string;
  }> {
    const documents = await this.prisma.repositoryDocument.findMany({
      where: { repositoryId },
      select: { language: true, branch: true, commitSha: true },
    });

    const chunks = await this.prisma.documentChunk.findMany({
      where: { document: { repositoryId } },
      select: { id: true },
    });

    const languages: Record<string, number> = {};
    const branches = new Set<string>();
    let latestCommitSha: string | undefined;

    for (const doc of documents) {
      languages[doc.language] = (languages[doc.language] || 0) + 1;
      branches.add(doc.branch);
      if (!latestCommitSha) {
        latestCommitSha = doc.commitSha;
      }
    }

    return {
      totalDocuments: documents.length,
      totalChunks: chunks.length,
      languages,
      branches: Array.from(branches),
      latestCommitSha,
    };
  }
}
