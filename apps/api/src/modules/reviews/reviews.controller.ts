import { Controller, Get, Post, Param, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import { CurrentUserId } from '../auth/current-user.decorator';
import type { ReviewJobData } from '@codelens-ai/types';
import { ReviewsService } from './reviews.service';
import { ReviewQueueService } from './review-queue.service';

@Controller('reviews')
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly queue: ReviewQueueService
  ) {}

  @Get()
  @UseGuards(SessionGuard)
  async listReviews(
    @CurrentUserId() userId: string,
    @Query('limit') limit = '10',
    @Query('offset') offset = '0'
  ) {
    return this.reviews.listUserReviews(userId, parseInt(limit), parseInt(offset));
  }

  @Get(':id/findings')
  @UseGuards(SessionGuard)
  async getFindings(@Param('id') reviewId: string) {
    return this.reviews.getFindings(reviewId);
  }

  @Get(':id')
  @UseGuards(SessionGuard)
  async getReview(@Param('id') reviewId: string) {
    return this.reviews.getReview(reviewId);
  }

  @Post(':id/retry')
  @UseGuards(SessionGuard)
  async retryReview(@CurrentUserId() userId: string, @Param('id') reviewId: string) {
    const review = await this.reviews.getReview(reviewId);

    if (review.status !== 'FAILED') {
      throw new BadRequestException('Only failed reviews can be retried');
    }

    await this.reviews.resetReview(reviewId);

    const jobData: ReviewJobData = {
      reviewId: review.id,
      pullRequestId: review.pullRequest.id,
      repositoryFullName: review.pullRequest.repository.fullName,
      prNumber: review.pullRequest.number,
      commitSha: review.commitSha,
    };
    await this.queue.enqueueReview(jobData);

    return { success: true, message: 'Review queued for retry' };
  }

  @Post(':id/post-comment')
  @UseGuards(SessionGuard)
  async postComment(@CurrentUserId() userId: string, @Param('id') reviewId: string) {
    return this.reviews.postReviewComment(reviewId, userId);
  }
}
