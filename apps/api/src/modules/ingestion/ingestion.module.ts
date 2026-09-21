import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { GithubModule } from '../github/github.module';
import { AuthModule } from '../auth/auth.module';
import { IngestionService } from './ingestion.service';
import { IngestionController, IngestionInternalController } from './ingestion.controller';
import { FileFilterService } from './services/file-filter.service';
import { FileReaderService } from './services/file-reader.service';
import { ChunkingService } from './services/chunking.service';
import { SymbolExtractorService } from './services/symbol-extractor.service';
import { EmbeddingService } from './services/embedding.service';
import { ChunkEmbedderService } from './services/chunk-embedder.service';
import { INGESTION_QUEUE_NAME } from '@codelens-ai/types';

@Module({
  imports: [
    GithubModule,
    AuthModule,
    ConfigModule,
    BullModule.registerQueueAsync({
      name: INGESTION_QUEUE_NAME,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          url: config.get<string>('redis.url'),
          ...config.get('redis.options'),
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      }),
    }),
  ],
  controllers: [IngestionController, IngestionInternalController],
  providers: [
    IngestionService,
    FileFilterService,
    FileReaderService,
    ChunkingService,
    SymbolExtractorService,
    EmbeddingService,
    ChunkEmbedderService,
  ],
  exports: [IngestionService, EmbeddingService, ChunkEmbedderService],
})
export class IngestionModule {}
