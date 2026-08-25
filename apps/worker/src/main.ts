import { Worker } from 'bullmq';
import { config } from '@codelens-ai/config';

const worker = new Worker(
  'analysis',
  async (job) => {
    console.log(`Processing job ${job.id}`, job.data);
    return { success: true };
  },
  {
    connection: {
      url: config.redis.url,
    },
  }
);

worker.on('completed', (job) => {
  console.log(`Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});

console.log('Worker started');
