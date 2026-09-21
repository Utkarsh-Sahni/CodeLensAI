import { Module } from '@nestjs/common';
import { SearchModule } from '../search/search.module';
import { RagEvaluatorService } from './rag-evaluator.service';
import { RagEvaluatorController } from './rag-evaluator.controller';

/**
 * Phase 14: RAG Evaluation Module
 *
 * Provides:
 * - RAG quality metrics collection
 * - Evaluation test suite
 * - Human-readable evaluation reports
 * - Quality score computation
 */

@Module({
  imports: [SearchModule],
  controllers: [RagEvaluatorController],
  providers: [RagEvaluatorService],
  exports: [RagEvaluatorService],
})
export class RagModule {}
