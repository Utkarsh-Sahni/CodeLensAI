import { createServer } from 'node:http';
import { Worker, type ConnectionOptions } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import type { ReviewJobData, IngestionJobData } from '@codelens-ai/types';
import { REVIEW_QUEUE_NAME, INGESTION_QUEUE_NAME } from '@codelens-ai/types';
import { processReview } from './review-processor.js';
import { processIngestion } from './ingestion-processor.js';

const prisma = new PrismaClient();

// Render's free tier only hosts "Web Service" processes, which it health-checks
// over HTTP and sleeps after 15 minutes with no inbound requests — this worker
// has no HTTP server of its own, so this exists purely to satisfy that check.
// The real work happens in the BullMQ workers below, same as ever.
const PORT = process.env.PORT ?? 3001;
createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('ok');
}).listen(PORT, () => {
  console.log(`Health check server listening on port ${PORT}`);
});

// Upstash (and most managed Redis) requires TLS, and BullMQ's docs call for
// maxRetriesPerRequest: null so it retries indefinitely instead of giving up
// on a connection blip.
const redisConnection: ConnectionOptions = {
  url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  maxRetriesPerRequest: null,
  ...(process.env.REDIS_URL?.startsWith('rediss://') ? { tls: {} } : {}),
};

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
    connection: redisConnection,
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

// Ingestion worker for repository embedding pipeline
const ingestionWorker = new Worker(
  INGESTION_QUEUE_NAME,
  async (job) => {
    const data = job.data as IngestionJobData;
    console.log(
      `Processing ingestion ${job.id} for ${data.repositoryFullName}`
    );

    try {
      await processIngestion(data);
      console.log(`Completed ingestion ${job.id}`);
      return { success: true, repositoryId: data.repositoryId };
    } catch (error) {
      console.error(
        `Failed to process ingestion ${job.id}:`,
        (error as Error).message
      );
      throw error;
    }
  },
  {
    connection: redisConnection,
    concurrency: 1, // Process ingestions one at a time (they're CPU/memory intensive)
  }
);

ingestionWorker.on('completed', (job) => {
  console.log(`✓ Ingestion job ${job.id} completed`);
});

ingestionWorker.on('failed', (job, err) => {
  console.error(`✗ Ingestion job ${job?.id} failed after retries:`, err.message);
});

ingestionWorker.on('error', (err) => {
  console.error('Ingestion worker error:', err);
});

console.log(`Worker listening on queue "${INGESTION_QUEUE_NAME}"`);
