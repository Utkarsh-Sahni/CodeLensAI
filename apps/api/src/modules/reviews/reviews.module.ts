import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { REVIEW_QUEUE_NAME } from '@codelens-ai/types';
import { ReviewQueueService } from './review-queue.service';
import { ReviewsService } from './reviews.service';
import { ReviewsController } from './reviews.controller';
import { GithubModule } from '../github/github.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    BullModule.registerQueueAsync({
      name: REVIEW_QUEUE_NAME,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.get<string>('redis.url'),
          ...config.get('redis.options'),
        },
      }),
    }),
    GithubModule,
    AuthModule,
  ],
  providers: [ReviewQueueService, ReviewsService],
  controllers: [ReviewsController],
  exports: [ReviewQueueService],
})
export class ReviewsModule {}
