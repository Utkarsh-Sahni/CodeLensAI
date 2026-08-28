import { Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import type { ReviewJobData } from '@codelens-ai/types';
import { REVIEW_QUEUE_NAME } from '@codelens-ai/types';
import { processReview } from './review-processor.js';

const prisma = new PrismaClient();

const worker = new Worker(
  REVIEW_QUEUE_NAME,
  async (job) => {
    const data = job.data as ReviewJobData;
    console.log(
      `Processing review ${data.reviewId} for ${data.repositoryFullName}#${data.prNumber}`
    );

    try {
      // Update review status to IN_PROGRESS
      await prisma.review.update({
        where: { id: data.reviewId },
        data: { status: 'IN_PROGRESS', startedAt: new Date() },
      });

      // Fetch diff, call Claude, parse findings, persist them
      await processReview(data);

      console.log(`Completed review ${data.reviewId}`);
      return { success: true, reviewId: data.reviewId };
    } catch (error) {
      console.error(
        `Failed to process review ${data.reviewId}:`,
        (error as Error).message
      );
      // Update review as FAILED
      await prisma.review.update({
        where: { id: data.reviewId },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          error: (error as Error).message,
        },
      });
      throw error;
    } finally {
      await prisma.$disconnect();
    }
  },
  {
    connection: {
      url: process.env.REDIS_URL ?? 'redis://localhost:6379',
    },
    concurrency: 2, // Process 2 reviews concurrently
  }
);

worker.on('completed', (job) => {
  console.log(`✓ Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`✗ Job ${job?.id} failed after retries:`, err.message);
});

worker.on('error', (err) => {
  console.error('Worker error:', err);
});

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down...');
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
});

console.log(`Worker listening on queue "${REVIEW_QUEUE_NAME}"`);
