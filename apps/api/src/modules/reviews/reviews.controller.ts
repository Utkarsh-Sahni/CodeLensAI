import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { SessionGuard } from '../auth/session.guard';
import { CurrentUserId } from '../auth/current-user.decorator';
import { ReviewsService } from './reviews.service';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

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
}
