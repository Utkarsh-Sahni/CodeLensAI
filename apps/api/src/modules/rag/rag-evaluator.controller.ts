import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { RagEvaluatorService, EvaluationTestCase } from './rag-evaluator.service';

/**
 * Phase 14 Evaluation API
 *
 * Endpoints for measuring RAG system quality:
 * - GET /rag/eval/test-cases - List standard evaluation test cases
 * - POST /rag/eval/test/:repoId - Run evaluation on a specific repository
 * - GET /rag/eval/results/:repoId - Retrieve stored evaluation results
 */

@Controller('rag/eval')
export class RagEvaluatorController {
  constructor(private evaluatorService: RagEvaluatorService) {}

  /**
   * GET /rag/eval/test-cases
   * Returns the standard evaluation test suite
   */
  @Get('test-cases')
  getTestCases() {
    const testCases = this.evaluatorService.getStandardTestCases();
    return {
      count: testCases.length,
      testCases,
    };
  }

  /**
   * POST /rag/eval/run/:repoId
   * Run full evaluation suite on a repository
   */
  @Post('run/:repoId')
  async runEvaluation(@Param('repoId') repositoryId: string) {
    try {
      const results = await this.evaluatorService.evaluateFullSuite(
        repositoryId
      );

      const report = this.evaluatorService.generateReport(results);

      // Compute overall quality score
      const qualityScores = results.map((result) =>
        this.evaluatorService.computeQualityScore(result.metrics)
      );
      const overallScore =
        qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length;

      return {
        repositoryId,
        evaluationTimestamp: new Date(),
        overallQualityScore: Math.round(overallScore),
        testResults: results.length,
        results,
        report,
      };
    } catch (error) {
      return {
        error: (error as Error).message,
        repositoryId,
      };
    }
  }

  /**
   * POST /rag/eval/test/:repoId
   * Run a specific test case
   */
  @Post('test/:repoId')
  async runSpecificTest(
    @Param('repoId') repositoryId: string,
    @Body() testCase: EvaluationTestCase
  ) {
    try {
      const result = await this.evaluatorService.evaluateTestCase(
        repositoryId,
        testCase
      );

      const qualityScore = this.evaluatorService.computeQualityScore(
        result.metrics
      );
      const issues = this.evaluatorService.analyzeFailures(result);

      return {
        result,
        qualityScore,
        issues,
      };
    } catch (error) {
      return {
        error: (error as Error).message,
      };
    }
  }
}
