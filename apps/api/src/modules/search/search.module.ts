import { Module } from '@nestjs/common';
import { SearchService } from './search.service';
import { RetrievalService } from './retrieval.service';
import { SearchController, SearchInternalController } from './search.controller';
import { IngestionModule } from '../ingestion/ingestion.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [IngestionModule, AuthModule],
  controllers: [SearchController, SearchInternalController],
  providers: [SearchService, RetrievalService],
  exports: [SearchService, RetrievalService],
})
export class SearchModule {}
