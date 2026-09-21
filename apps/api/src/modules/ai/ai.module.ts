import { Module } from '@nestjs/common';
import { RAGPromptService } from '@codelens-ai/rag';

@Module({
  providers: [RAGPromptService],
  exports: [RAGPromptService],
})
export class AiModule {}
