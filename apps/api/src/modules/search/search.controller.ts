import { Controller, Post, Body, Param, UseGuards, BadRequestException, HttpCode } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import { SearchService, SearchResult, AdvancedSearchFilters } from './search.service';
import { DocumentLanguage } from '@prisma/client';

// Internal endpoint for the worker (no user session during PR review processing).
@Controller('/api/search/internal')
export class SearchInternalController {
  constructor(private readonly search: SearchService) {}

  /**
   * POST /api/search/internal/similar
   * Same as the public /api/search/similar, without the session guard —
   * called by the worker while building RAG context for a review.
   */
  @Post('similar')
  @HttpCode(200)
  async searchSimilar(
    @Body()
    dto: {
      query: string;
      repositoryId: string;
      branch?: string;
      commitSha?: string;
      language?: DocumentLanguage;
      symbolType?: string;
      limit?: number;
    }
  ): Promise<SearchResult[]> {
    if (!dto.query || !dto.repositoryId) {
      throw new BadRequestException('query and repositoryId are required');
    }

    return await this.search.searchSimilarCode(dto.query, dto.repositoryId, {
      branch: dto.branch,
      commitSha: dto.commitSha,
      language: dto.language,
      symbolType: dto.symbolType,
      limit: dto.limit,
    });
  }
}

@Controller('/api/search')
@UseGuards(SessionGuard)
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /**
   * POST /api/search/similar
   *
   * Search for semantically similar code in a repository.
   */
  @Post('similar')
  async searchSimilar(
    @Body()
    dto: {
      query: string;
      repositoryId: string;
      branch?: string;
      commitSha?: string;
      language?: DocumentLanguage;
      symbolType?: string;
      limit?: number;
    },
  ): Promise<SearchResult[]> {
    if (!dto.query || !dto.repositoryId) {
      throw new BadRequestException('query and repositoryId are required');
    }

    return await this.search.searchSimilarCode(dto.query, dto.repositoryId, {
      branch: dto.branch,
      commitSha: dto.commitSha,
      language: dto.language,
      symbolType: dto.symbolType,
      limit: dto.limit,
    });
  }

  /**
   * POST /api/search/advanced
   *
   * Advanced search with additional filters and similarity thresholds.
   */
  @Post('advanced')
  async advancedSearch(
    @Body()
    dto: {
      query: string;
      repositoryId: string;
      filters: AdvancedSearchFilters;
    },
  ): Promise<SearchResult[]> {
    if (!dto.query || !dto.repositoryId) {
      throw new BadRequestException('query and repositoryId are required');
    }

    if (dto.filters.minSimilarity !== undefined) {
      if (dto.filters.minSimilarity < 0 || dto.filters.minSimilarity > 1) {
        throw new BadRequestException(
          'minSimilarity must be between 0 and 1',
        );
      }
    }

    return await this.search.advancedSearch(
      dto.query,
      dto.repositoryId,
      dto.filters,
    );
  }

  /**
   * POST /api/search/stats/:repositoryId
   *
   * Get statistics about indexed code in a repository.
   */
  @Post('stats/:repositoryId')
  async getStats(@Param('repositoryId') repositoryId: string) {
    return await this.search.getRepositoryStats(repositoryId);
  }
}
