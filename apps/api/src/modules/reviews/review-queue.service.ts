import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import type { ReviewJobData } from '@codelens-ai/types';
import { REVIEW_QUEUE_NAME } from '@codelens-ai/types';

@Injectable()
export class ReviewQueueService {
  private readonly logger = new Logger(ReviewQueueService.name);

  constructor(@InjectQueue(REVIEW_QUEUE_NAME) private queue: Queue) {}

  /**
   * Enqueues a PR review job. The job will be processed by the worker service,
   * which fetches the diff and calls Claude for a review.
   */
  async enqueueReview(data: ReviewJobData): Promise<void> {
    await this.queue.add(`review-${data.reviewId}`, data, {
      // Job expires after 1 hour; if not processed by then, something is very
      // wrong (the PR is months old or the worker is dead).
      removeOnComplete: true,
      removeOnFail: false,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000, // 5 seconds, then 25s, then 125s
      },
    });

    this.logger.log(
      `Queued review ${data.reviewId} for ${data.repositoryFullName}#${data.prNumber}`
    );
  }
}
