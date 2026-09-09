import { Module } from '@nestjs/common';
import { GithubModule } from '../github/github.module';
import { IngestionService } from './ingestion.service';
import { FileFilterService } from './services/file-filter.service';
import { FileReaderService } from './services/file-reader.service';
import { ChunkingService } from './services/chunking.service';
import { SymbolExtractorService } from './services/symbol-extractor.service';

@Module({
  imports: [GithubModule],
  providers: [
    IngestionService,
    FileFilterService,
    FileReaderService,
    ChunkingService,
    SymbolExtractorService,
  ],
  exports: [IngestionService],
})
export class IngestionModule {}
