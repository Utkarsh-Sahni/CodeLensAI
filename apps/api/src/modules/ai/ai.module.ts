import { Module } from '@nestjs/common';
import { RAGPromptService } from './rag-prompt.service';

@Module({
  providers: [RAGPromptService],
  exports: [RAGPromptService],
})
export class AiModule {}
