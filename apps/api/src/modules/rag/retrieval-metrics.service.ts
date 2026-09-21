import { Injectable } from '@nestjs/common';

/**
 * Phase 29: Retrieval Metrics Tracking
 *
 * Measures retrieval quality at different cutoff points:
 * - Recall@5: Is the relevant file in top 5 results?
 * - Recall@10: Is the relevant file in top 10 results?
 * - Recall@K: Generalized recall at cutoff K
 * - MRR: Mean Reciprocal Rank (position of first relevant result)
 * - NDCG: Normalized Discounted Cumulative Gain (ranking quality)
 */

export interface RetrievalMetricsResult {
  recall_at_5: number;
  recall_at_10: number;
  recall_at_k: number;
  mrr: number; // Mean Reciprocal Rank (1/position of first relevant)
  ndcg: number; // Normalized Discounted Cumulative Gain
  avgRankOfRelevant: number;
  relevantInTopK: boolean;
  retrievalResults: Array<{
    rank: number;
    path: string;
    score: number;
    isRelevant: boolean;
  }>;
}

@Injectable()
export class RetrievalMetricsService {
  /**
   * Calculate Recall@K metrics
   * Recall@K = 1 if relevant file is in top K results, else 0
   */
  calculateRecallAtK(
    retrievedFiles: Array<{ path: string; score: number }>,
    relevantFiles: string[],
    k: number = 5
  ): number {
    const topK = retrievedFiles.slice(0, k).map((f) => f.path);
    const relevantSet = new Set(relevantFiles);

    for (const file of topK) {
      if (relevantSet.has(file)) {
        return 1;
      }
    }
    return 0;
  }

  /**
   * Calculate Mean Reciprocal Rank
   * MRR = 1 / (position of first relevant result)
   * Higher position = lower MRR
   */
  calculateMRR(
    retrievedFiles: Array<{ path: string; score: number }>,
    relevantFiles: string[]
  ): number {
    const relevantSet = new Set(relevantFiles);

    for (let i = 0; i < retrievedFiles.length; i++) {
      if (relevantSet.has(retrievedFiles[i].path)) {
        return 1 / (i + 1); // Position is 1-indexed
      }
    }
    return 0; // No relevant file found
  }

  /**
   * Calculate Normalized Discounted Cumulative Gain
   * Rewards ranking relevant files higher
   * NDCG = DCG / IDCG (ideal DCG)
   */
  calculateNDCG(
    retrievedFiles: Array<{ path: string; score: number }>,
    relevantFiles: string[],
    k: number = 10
  ): number {
    const relevantSet = new Set(relevantFiles);
    const topK = retrievedFiles.slice(0, k);

    // Calculate DCG (Discounted Cumulative Gain)
    let dcg = 0;
    for (let i = 0; i < topK.length; i++) {
      const relevance = relevantSet.has(topK[i].path) ? 1 : 0;
      dcg += relevance / Math.log2(i + 2); // log2(i+2) is standard discount
    }

    // Calculate IDCG (Ideal DCG - all relevant files at top)
    let idcg = 0;
    const numRelevant = Math.min(relevantFiles.length, k);
    for (let i = 0; i < numRelevant; i++) {
      idcg += 1 / Math.log2(i + 2);
    }

    // Normalized NDCG
    return idcg > 0 ? dcg / idcg : 0;
  }

  /**
   * Calculate average rank of relevant files
   */
  calculateAverageRankOfRelevant(
    retrievedFiles: Array<{ path: string; score: number }>,
    relevantFiles: string[]
  ): number {
    const relevantSet = new Set(relevantFiles);
    const positions: number[] = [];

    for (let i = 0; i < retrievedFiles.length; i++) {
      if (relevantSet.has(retrievedFiles[i].path)) {
        positions.push(i + 1); // 1-indexed position
      }
    }

    if (positions.length === 0) {
      return retrievedFiles.length + 1; // Penalty for missing all
    }

    return positions.reduce((a, b) => a + b, 0) / positions.length;
  }

  /**
   * Comprehensive retrieval metrics evaluation
   */
  evaluateRetrieval(
    retrievedFiles: Array<{ path: string; score: number }>,
    relevantFiles: string[]
  ): RetrievalMetricsResult {
    const recall_at_5 = this.calculateRecallAtK(retrievedFiles, relevantFiles, 5);
    const recall_at_10 = this.calculateRecallAtK(
      retrievedFiles,
      relevantFiles,
      10
    );
    const mrr = this.calculateMRR(retrievedFiles, relevantFiles);
    const ndcg = this.calculateNDCG(retrievedFiles, relevantFiles);
    const avgRank = this.calculateAverageRankOfRelevant(
      retrievedFiles,
      relevantFiles
    );

    const relevantSet = new Set(relevantFiles);
    const retrievalResults = retrievedFiles.map((file, index) => ({
      rank: index + 1,
      path: file.path,
      score: file.score,
      isRelevant: relevantSet.has(file.path),
    }));

    const relevantInTopK = retrievalResults
      .slice(0, 10)
      .some((r) => r.isRelevant);

    return {
      recall_at_5,
      recall_at_10,
      recall_at_k: Math.max(recall_at_5, recall_at_10),
      mrr,
      ndcg,
      avgRankOfRelevant: avgRank,
      relevantInTopK,
      retrievalResults,
    };
  }

  /**
   * Format metrics for human readability
   */
  formatMetrics(metrics: RetrievalMetricsResult): string {
    let report = '';
    report += '╔════════════════════════════════════════════════════════╗\n';
    report += '║        RETRIEVAL METRICS (Phase 29)                   ║\n';
    report += '╚════════════════════════════════════════════════════════╝\n\n';

    report += 'RANKING METRICS\n';
    report += '───────────────\n';
    report += `  Recall@5:  ${(metrics.recall_at_5 * 100).toFixed(0)}% (is relevant in top 5?)\n`;
    report += `  Recall@10: ${(metrics.recall_at_10 * 100).toFixed(0)}% (is relevant in top 10?)\n`;
    report += `  MRR:       ${metrics.mrr.toFixed(3)} (1/position of first relevant)\n`;
    report += `  NDCG@10:   ${metrics.ndcg.toFixed(3)} (ranking quality)\n`;
    report += `  Avg Rank:  ${metrics.avgRankOfRelevant.toFixed(1)} (position of relevant files)\n\n`;

    report += 'INTERPRETATION\n';
    report += '───────────────\n';
    if (metrics.recall_at_5 === 1) {
      report += '  ✓ Relevant file found in top 5\n';
    } else if (metrics.recall_at_10 === 1) {
      report += '  ~ Relevant file found in top 10 (but not top 5)\n';
    } else {
      report += '  ✗ Relevant file not in top 10\n';
    }

    report += `  MRR ${metrics.mrr.toFixed(3)}: `;
    if (metrics.mrr > 0.5) {
      report += 'Excellent ranking ✓\n';
    } else if (metrics.mrr > 0.2) {
      report += 'Good ranking\n';
    } else if (metrics.mrr > 0) {
      report += 'Poor ranking ⚠\n';
    } else {
      report += 'Not found\n';
    }

    report += '\nTOP 10 RESULTS\n';
    report += '───────────────\n';
    const topN = metrics.retrievalResults.slice(0, 10);
    for (const result of topN) {
      const marker = result.isRelevant ? '✓' : ' ';
      report += `  ${marker} ${result.rank}. ${result.path} (${(result.score * 100).toFixed(0)}%)\n`;
    }

    return report;
  }
}
