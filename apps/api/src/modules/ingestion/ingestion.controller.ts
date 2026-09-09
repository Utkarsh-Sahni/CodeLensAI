import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import { CurrentUserId } from '../auth/current-user.decorator';
import { IngestionService } from './ingestion.service';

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
