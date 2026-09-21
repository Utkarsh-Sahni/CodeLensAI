import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import { CurrentUserId } from '../auth/current-user.decorator';
import { IngestionService } from './ingestion.service';

// Public internal endpoint for worker
@Controller('/api/ingestion')
export class IngestionInternalController {
  constructor(private readonly ingestionService: IngestionService) {}

  /**
   * Internal endpoint for worker to call to perform actual ingestion.
   * POST /api/ingestion/process
   * This is an internal-only endpoint called by the worker.
   */
  @Post('/process')
  @HttpCode(200)
  async processIngestion(
    @Body()
    dto: {
      repositoryId: string;
      githubToken: string;
      defaultBranch: string;
    }
  ) {
    console.log('[INGESTION] Processing ingestion for repository:', dto.repositoryId);
    console.log('[INGESTION] GitHub token (first 20 chars):', dto.githubToken.substring(0, 20));
    console.log('[INGESTION] Default branch:', dto.defaultBranch);

    try {
      const result = await this.ingestionService.ingestRepository(
        dto.repositoryId,
        dto.githubToken,
        dto.defaultBranch
      );
      console.log('[INGESTION] Success:', result);
      return result;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : '';
      console.error('[INGESTION] Error:', errorMsg);
      console.error('[INGESTION] Stack:', errorStack);
      throw error;
    }
  }
}

// Public API endpoints
@Controller('/api/repositories/:repositoryId/ingestion')
@UseGuards(SessionGuard)
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  /**
   * Queue a repository for async ingestion.
   * POST /api/repositories/:repositoryId/ingestion/start
   */
  @Post('start')
  @HttpCode(202) // Accepted
  async startIngestion(
    @Param('repositoryId') repositoryId: string,
    @CurrentUserId() userId: string
  ) {
    // TODO: Verify user owns this repository
    const result = await this.ingestionService.queueRepositoryIngestion(
      repositoryId
    );
    return {
      message: 'Ingestion queued',
      jobId: result.jobId,
    };
  }

  /**
   * Get ingestion status for a repository.
   * GET /api/repositories/:repositoryId/ingestion/status
   */
  @Get('status')
  async getStatus(
    @Param('repositoryId') repositoryId: string,
    @CurrentUserId() userId: string
  ) {
    // TODO: Verify user owns this repository
    return await this.ingestionService.getIngestionStatus(repositoryId);
  }
}
