import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { REVIEW_QUEUE_NAME } from '@codelens-ai/types';
import { ReviewQueueService } from './review-queue.service';

@Module({
  imports: [
    BullModule.registerQueueAsync({
      name: REVIEW_QUEUE_NAME,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.get<string>('redis.url'),
        },
      }),
    }),
  ],
  providers: [ReviewQueueService],
  exports: [ReviewQueueService],
})
export class ReviewsModule {}
