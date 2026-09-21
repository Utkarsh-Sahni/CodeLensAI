import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import type { ReviewJobData } from '@codelens-ai/types';
import { REVIEW_QUEUE_NAME } from '@codelens-ai/types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class ReviewQueueService {
  private readonly logger = new Logger(ReviewQueueService.name);

  constructor(
    @InjectQueue(REVIEW_QUEUE_NAME) private queue: Queue,
    private readonly prisma: PrismaService,
    private readonly auth: AuthService
  ) {}

  /**
   * Enqueues a PR review job. Resolves the review's repository owner and
   * decrypts their GitHub token so the worker can fetch the PR diff itself,
   * the same pattern IngestionService uses for repository ingestion.
   */
  async enqueueReview(reviewId: string): Promise<void> {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: { pullRequest: { include: { repository: true } } },
    });

    if (!review) {
      throw new NotFoundException(`Review ${reviewId} not found`);
    }

    const { pullRequest } = review;
    const { repository } = pullRequest;

    const githubToken = await this.auth.getGitHubAccessToken(repository.ownerId);
    if (!githubToken) {
      throw new Error(
        `Cannot queue review ${reviewId}: no GitHub account linked to ${repository.fullName}'s owner`
      );
    }

    const data: ReviewJobData = {
      reviewId: review.id,
      pullRequestId: pullRequest.id,
      repositoryId: repository.id,
      repositoryFullName: repository.fullName,
      prNumber: pullRequest.number,
      commitSha: review.commitSha,
      githubToken,
    };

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
