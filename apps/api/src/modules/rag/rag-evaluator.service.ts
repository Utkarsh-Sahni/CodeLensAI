import { Injectable } from '@nestjs/common';
import { SearchService } from '../search/search.service';

// Import RetrievalService from local API module (Phase 4 implementation)
// Note: The shared @codelens-ai/rag package exports RetrievalService,
// but we use the API-specific version which has database integration
import { RetrievalService } from '../search/retrieval.service';

/**
 * Phase 14: RAG System Evaluation
 *
 * Measures retrieval quality by:
 * 1. Running test cases with known expected results
 * 2. Computing precision, recall, and F1 scores
 * 3. Identifying missing and false-positive retrievals
 * 4. Tracking semantic similarity of results
 */

export interface EvaluationTestCase {
  id: string;
  name: string;
  description: string;
  changedFiles: Array<{
    path: string;
    status: 'added' | 'modified' | 'deleted';
  }>;
  expectedRetrievals: string[]; // Expected file paths
  minSimilarityThreshold: number;
}

export interface RetrievalMetric {
  precision: number; // TP / (TP + FP)
  recall: number; // TP / (TP + FN)
  f1: number; // 2 * (precision * recall) / (precision + recall)
  retrievalCount: number;
  expectedCount: number;
  truePositives: number;
  falsePositives: string[];
  falseNegatives: string[];
  avgSimilarityScore: number;
}

export interface EvaluationResult {
  testCaseId: string;
  testCaseName: string;
  metrics: RetrievalMetric;
  retrievedFiles: Array<{
    path: string;
    score: number;
    isExpected: boolean;
  }>;
  timestamp: Date;
}

@Injectable()
export class RagEvaluatorService {
  constructor(
    private searchService: SearchService,
    private retrievalService: RetrievalService
  ) {}


  /**
   * Standard test suite for RAG evaluation
   */
  getStandardTestCases(): EvaluationTestCase[] {
    return [
      {
        id: 'auth-test-1',
        name: 'Authentication Module Changes',
        description:
          'PR modifies login/session handling in auth.controller.ts',
        changedFiles: [
          { path: 'src/modules/auth/auth.controller.ts', status: 'modified' },
        ],
        expectedRetrievals: [
          'src/modules/auth/auth.service.ts',
          'src/modules/auth/auth.module.ts',
          'src/modules/auth/jwt.strategy.ts',
          'src/modules/auth/session.guard.ts',
          'src/modules/auth/guards/auth.guard.ts',
        ],
        minSimilarityThreshold: 0.6,
      },
      {
        id: 'db-test-1',
        name: 'Database Schema Changes',
        description:
          'PR modifies user model and adds email verification field',
        changedFiles: [
          { path: 'apps/api/prisma/schema.prisma', status: 'modified' },
        ],
        expectedRetrievals: [
          'apps/api/src/modules/users/users.service.ts',
          'apps/api/src/modules/users/users.controller.ts',
          'apps/api/src/modules/auth/auth.service.ts',
          'apps/api/prisma/migrations/20250921_add_email_verification',
        ],
        minSimilarityThreshold: 0.65,
      },
      {
        id: 'api-test-1',
        name: 'API Endpoint Changes',
        description: 'PR adds new reviews endpoint and modifies review logic',
        changedFiles: [
          {
            path: 'apps/api/src/modules/reviews/reviews.controller.ts',
            status: 'modified',
          },
          {
            path: 'apps/api/src/modules/reviews/reviews.service.ts',
            status: 'modified',
          },
        ],
        expectedRetrievals: [
          'apps/api/src/modules/reviews/reviews.module.ts',
          'apps/api/src/modules/reviews/review.entity.ts',
          'apps/api/src/modules/reviews/dto/create-review.dto.ts',
          'apps/api/src/modules/search/search.service.ts',
        ],
        minSimilarityThreshold: 0.65,
      },
      {
        id: 'search-test-1',
        name: 'Vector Search & Retrieval',
        description: 'PR changes embedding or search logic',
        changedFiles: [
          {
            path: 'apps/api/src/modules/search/search.service.ts',
            status: 'modified',
          },
        ],
        expectedRetrievals: [
          'apps/api/src/modules/ingestion/services/embedding.service.ts',
          'apps/api/src/modules/search/search.controller.ts',
          'apps/api/src/modules/ingestion/ingestion.service.ts',
          'packages/types/src/index.ts',
        ],
        minSimilarityThreshold: 0.6,
      },
      {
        id: 'worker-test-1',
        name: 'Worker Job Processing',
        description: 'PR modifies review processing pipeline',
        changedFiles: [
          {
            path: 'apps/worker/src/review-processor.ts',
            status: 'modified',
          },
        ],
        expectedRetrievals: [
          'apps/api/src/modules/ai/ai.service.ts',
          'apps/api/src/modules/search/search.service.ts',
          'packages/rag/src/retrieval.service.ts',
          'packages/rag/src/rag-prompt.service.ts',
        ],
        minSimilarityThreshold: 0.65,
      },
    ];
  }

  /**
   * Run a single test case and evaluate retrieval quality
   */
  async evaluateTestCase(
    repositoryId: string,
    testCase: EvaluationTestCase
  ): Promise<EvaluationResult> {
    // Run retrieval
    const retrievedContext = await this.retrievalService.retrieveRelevantContext(
      repositoryId,
      testCase.changedFiles,
      { limit: 20 }
    );

    const retrievedPaths = retrievedContext.map((ctx) => ctx.path);
    const expectedSet = new Set(testCase.expectedRetrievals);

    // Calculate metrics
    const truePositives = retrievedPaths.filter((path) =>
      expectedSet.has(path)
    );
    const falsePositives = retrievedPaths.filter(
      (path) => !expectedSet.has(path)
    );
    const falseNegatives = testCase.expectedRetrievals.filter(
      (path) => !retrievedPaths.includes(path)
    );

    const tp = truePositives.length;
    const fp = falsePositives.length;
    const fn = falseNegatives.length;

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 =
      precision + recall > 0
        ? 2 * (precision * recall) / (precision + recall)
        : 0;

    const avgSimilarityScore =
      retrievedContext.length > 0
        ? retrievedContext.reduce((sum, ctx) => sum + ctx.score, 0) /
          retrievedContext.length
        : 0;

    return {
      testCaseId: testCase.id,
      testCaseName: testCase.name,
      metrics: {
        precision,
        recall,
        f1,
        retrievalCount: retrievedContext.length,
        expectedCount: testCase.expectedRetrievals.length,
        truePositives: tp,
        falsePositives,
        falseNegatives,
        avgSimilarityScore,
      },
      retrievedFiles: retrievedContext.map((ctx) => ({
        path: ctx.path,
        score: ctx.score,
        isExpected: expectedSet.has(ctx.path),
      })),
      timestamp: new Date(),
    };
  }

  /**
   * Run all standard test cases for a repository
   */
  async evaluateFullSuite(repositoryId: string): Promise<EvaluationResult[]> {
    const testCases = this.getStandardTestCases();
    const results: EvaluationResult[] = [];

    for (const testCase of testCases) {
      try {
        const result = await this.evaluateTestCase(repositoryId, testCase);
        results.push(result);
      } catch (error) {
        console.warn(
          `[RAG-EVAL] Test ${testCase.id} failed: ${(error as Error).message}`
        );
      }
    }

    return results;
  }

  /**
   * Generate human-readable evaluation report
   */
  generateReport(results: EvaluationResult[]): string {
    if (results.length === 0) {
      return 'No evaluation results to report.';
    }

    const avgPrecision =
      results.reduce((sum, r) => sum + r.metrics.precision, 0) / results.length;
    const avgRecall =
      results.reduce((sum, r) => sum + r.metrics.recall, 0) / results.length;
    const avgF1 =
      results.reduce((sum, r) => sum + r.metrics.f1, 0) / results.length;

    let report = '';
    report += '╔════════════════════════════════════════════════════════╗\n';
    report += '║          RAG SYSTEM EVALUATION REPORT                 ║\n';
    report += '╚════════════════════════════════════════════════════════╝\n\n';

    report += 'OVERALL METRICS\n';
    report += '───────────────\n';
    report += `  Precision (avg): ${(avgPrecision * 100).toFixed(1)}%\n`;
    report += `  Recall (avg):    ${(avgRecall * 100).toFixed(1)}%\n`;
    report += `  F1 Score (avg):  ${(avgF1 * 100).toFixed(1)}%\n\n`;

    report += 'INDIVIDUAL TEST RESULTS\n';
    report += '───────────────────────\n\n';

    for (const result of results) {
      report += `${result.testCaseName}\n`;
      report += `  ID: ${result.testCaseId}\n`;
      report += `  Precision: ${(result.metrics.precision * 100).toFixed(1)}%\n`;
      report += `  Recall:    ${(result.metrics.recall * 100).toFixed(1)}%\n`;
      report += `  F1 Score:  ${(result.metrics.f1 * 100).toFixed(1)}%\n`;
      report += `  Retrieved: ${result.metrics.retrievalCount} / Expected: ${result.metrics.expectedCount}\n`;
      report += `  True Positives: ${result.metrics.truePositives}\n`;

      if (result.metrics.falsePositives.length > 0) {
        report += `  False Positives (${result.metrics.falsePositives.length}):\n`;
        result.metrics.falsePositives.slice(0, 3).forEach((path) => {
          report += `    - ${path}\n`;
        });
        if (result.metrics.falsePositives.length > 3) {
          report += `    ... and ${result.metrics.falsePositives.length - 3} more\n`;
        }
      }

      if (result.metrics.falseNegatives.length > 0) {
        report += `  False Negatives (${result.metrics.falseNegatives.length}):\n`;
        result.metrics.falseNegatives.slice(0, 3).forEach((path) => {
          report += `    - ${path}\n`;
        });
        if (result.metrics.falseNegatives.length > 3) {
          report += `    ... and ${result.metrics.falseNegatives.length - 3} more\n`;
        }
      }

      report += `  Avg Similarity:  ${(result.metrics.avgSimilarityScore * 100).toFixed(1)}%\n`;
      report += '\n';
    }

    return report;
  }

  /**
   * Compute quality score (0-100) based on metrics
   * Weights: precision 40%, recall 40%, F1 20%
   */
  computeQualityScore(metrics: RetrievalMetric): number {
    const weight_precision = 0.4;
    const weight_recall = 0.4;
    const weight_f1 = 0.2;

    const score =
      metrics.precision * weight_precision * 100 +
      metrics.recall * weight_recall * 100 +
      metrics.f1 * weight_f1 * 100;

    return Math.round(score);
  }

  /**
   * Identify specific retrieval issues for improvement
   */
  analyzeFailures(result: EvaluationResult): string[] {
    const issues: string[] = [];

    if (result.metrics.precision < 0.7) {
      issues.push(
        `Low precision (${(result.metrics.precision * 100).toFixed(1)}%) - too many false positives`
      );
    }

    if (result.metrics.recall < 0.6) {
      issues.push(
        `Low recall (${(result.metrics.recall * 100).toFixed(1)}%) - missing relevant files`
      );
    }

    if (result.metrics.falseNegatives.length > 0) {
      const missing = result.metrics.falseNegatives.slice(0, 2).join(', ');
      issues.push(`Expected but not retrieved: ${missing}`);
    }

    if (result.metrics.avgSimilarityScore < 0.5) {
      issues.push(
        `Low similarity scores (${(result.metrics.avgSimilarityScore * 100).toFixed(1)}%) - consider improving embeddings`
      );
    }

    return issues;
  }
}
