import { Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import type { ReviewJobData } from '@codelens-ai/types';
import { REVIEW_QUEUE_NAME } from '@codelens-ai/types';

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

      // TODO Day 5: fetch diff and call Claude
      // For now, just mark as COMPLETED
      await prisma.review.update({
        where: { id: data.reviewId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          summary: '[TODO: Claude review would go here]',
        },
      });

      console.log(`Completed review ${data.reviewId}`);
      return { success: true, reviewId: data.reviewId };
    } catch (error) {
      console.error(
        `Failed to process review ${data.reviewId}:`,
        (error as Error).message
      );
      throw error;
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
