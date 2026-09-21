import { Injectable } from '@nestjs/common';

/**
 * Phase 30: Review Quality Comparison
 *
 * Compares code reviews with and without RAG to measure:
 * - False positives (unwarranted findings)
 * - False negatives (missed issues)
 * - Finding relevance (are findings actually useful?)
 * - Hallucinations (findings that don't make sense)
 * - Duplicates (same issue reported multiple times)
 * - Overall quality improvement
 */

export interface ReviewFinding {
  id: string;
  title: string;
  severity: 'critical' | 'major' | 'minor' | 'info';
  filePath: string;
  lineNumber?: number;
  description: string;
  suggestion?: string;
}

export interface ReviewComparison {
  prId: string;
  ragDisabled: {
    totalFindings: number;
    findings: ReviewFinding[];
    falsePositives: ReviewFinding[]; // Not actually issues
    hallucinations: ReviewFinding[]; // Confused/incorrect findings
    duplicates: ReviewFinding[];
  };
  ragEnabled: {
    totalFindings: number;
    findings: ReviewFinding[];
    falsePositives: ReviewFinding[];
    hallucinations: ReviewFinding[];
    duplicates: ReviewFinding[];
  };
  improvement: {
    newRelevantFindings: ReviewFinding[]; // Found by RAG, not by baseline
    reducedFalsePositives: number;
    reducedHallucinations: number;
    reducedDuplicates: number;
    relevanceScoreImprovement: number;
    overallQualityScore: number; // 0-100
  };
}

@Injectable()
export class ReviewComparisonService {
  /**
   * Calculate relevance score for a finding (0-100)
   * Based on: severity, specificity, actionability
   */
  calculateFindingRelevance(finding: ReviewFinding): number {
    let score = 50; // Base score

    // Severity weight
    const severityWeight = {
      critical: 25,
      major: 20,
      minor: 10,
      info: 5,
    };
    score += severityWeight[finding.severity] || 0;

    // Has specific line number = more relevant
    if (finding.lineNumber) {
      score += 15;
    }

    // Has actionable suggestion = more relevant
    if (finding.suggestion) {
      score += 10;
    }

    // Avoid over-100
    return Math.min(score, 100);
  }

  /**
   * Detect potential hallucinations
   * (findings that seem confused or nonsensical)
   */
  detectHallucination(
    finding: ReviewFinding,
    prContext: {
      changedFiles: string[];
      prDescription: string;
    }
  ): boolean {
    // Hallucination indicators
    const indicators: boolean[] = [];

    // Finding references file not in PR
    indicators.push(
      !prContext.changedFiles.some((f) => finding.filePath.includes(f))
    );

    // Finding description is vague or contradictory
    const vaguePatterns = [
      /might|could|probably|possibly/i,
      /unclear|confusing|weird/i,
      /doesn't make sense/i,
    ];
    indicators.push(vaguePatterns.some((p) => p.test(finding.description)));

    // Finding has no specific line number for code issues
    if (finding.severity !== 'info' && !finding.lineNumber) {
      indicators.push(true);
    }

    // If 2+ hallucination indicators, likely a hallucination
    return indicators.filter((i) => i).length >= 2;
  }

  /**
   * Detect duplicate findings
   */
  detectDuplicates(
    findings: ReviewFinding[]
  ): Map<string, ReviewFinding[]> {
    const groups = new Map<string, ReviewFinding[]>();

    for (const finding of findings) {
      // Group by file + line + severity
      const key = `${finding.filePath}:${finding.lineNumber || 'any'}:${finding.severity}`;

      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(finding);
    }

    // Return only groups with duplicates
    const duplicates = new Map<string, ReviewFinding[]>();
    for (const [key, group] of groups) {
      if (group.length > 1) {
        duplicates.set(key, group);
      }
    }

    return duplicates;
  }

  /**
   * Compare reviews with and without RAG
   */
  compareReviews(
    ragDisabledFindings: ReviewFinding[],
    ragEnabledFindings: ReviewFinding[],
    prContext: {
      changedFiles: string[];
      prDescription: string;
    }
  ): ReviewComparison {
    // Detect issues in each review set
    const ragDisabledHallucinations = ragDisabledFindings.filter((f) =>
      this.detectHallucination(f, prContext)
    );
    const ragEnabledHallucinations = ragEnabledFindings.filter((f) =>
      this.detectHallucination(f, prContext)
    );

    const ragDisabledDuplicates = Array.from(
      this.detectDuplicates(ragDisabledFindings).values()
    ).flat();
    const ragEnabledDuplicates = Array.from(
      this.detectDuplicates(ragEnabledFindings).values()
    ).flat();

    // Assume manual review would identify false positives
    // (This is a simple heuristic - ideally from human feedback)
    const ragDisabledFalsePositives = ragDisabledFindings.filter(
      (f) => this.calculateFindingRelevance(f) < 40
    );
    const ragEnabledFalsePositives = ragEnabledFindings.filter(
      (f) => this.calculateFindingRelevance(f) < 40
    );

    // Findings unique to RAG-enabled
    const ragEnabledSet = new Set(ragEnabledFindings.map((f) => f.id));
    const ragDisabledSet = new Set(ragDisabledFindings.map((f) => f.id));
    const newRelevantFindings = ragEnabledFindings.filter(
      (f) => !ragDisabledSet.has(f.id)
    );

    // Calculate overall quality improvement
    const ragDisabledQuality =
      (ragDisabledFindings.reduce((sum, f) => sum + this.calculateFindingRelevance(f), 0) /
        Math.max(ragDisabledFindings.length, 1)) -
      ragDisabledHallucinations.length * 5 -
      ragDisabledDuplicates.length * 2;

    const ragEnabledQuality =
      (ragEnabledFindings.reduce(
        (sum, f) => sum + this.calculateFindingRelevance(f),
        0
      ) /
        Math.max(ragEnabledFindings.length, 1)) -
      ragEnabledHallucinations.length * 5 -
      ragEnabledDuplicates.length * 2;

    const improvement =
      ragEnabledQuality > ragDisabledQuality ? ragEnabledQuality - ragDisabledQuality : 0;

    return {
      prId: 'unknown',
      ragDisabled: {
        totalFindings: ragDisabledFindings.length,
        findings: ragDisabledFindings,
        falsePositives: ragDisabledFalsePositives,
        hallucinations: ragDisabledHallucinations,
        duplicates: ragDisabledDuplicates,
      },
      ragEnabled: {
        totalFindings: ragEnabledFindings.length,
        findings: ragEnabledFindings,
        falsePositives: ragEnabledFalsePositives,
        hallucinations: ragEnabledHallucinations,
        duplicates: ragEnabledDuplicates,
      },
      improvement: {
        newRelevantFindings,
        reducedFalsePositives:
          ragDisabledFalsePositives.length - ragEnabledFalsePositives.length,
        reducedHallucinations:
          ragDisabledHallucinations.length - ragEnabledHallucinations.length,
        reducedDuplicates:
          ragDisabledDuplicates.length - ragEnabledDuplicates.length,
        relevanceScoreImprovement:
          ragEnabledQuality - ragDisabledQuality,
        overallQualityScore: Math.max(0, Math.round(ragEnabledQuality)),
      },
    };
  }

  /**
   * Generate comparison report
   */
  generateReport(comparison: ReviewComparison): string {
    let report = '';
    report += '╔════════════════════════════════════════════════════════╗\n';
    report += '║       REVIEW QUALITY COMPARISON (Phase 30)            ║\n';
    report += '╚════════════════════════════════════════════════════════╝\n\n';

    report += 'RAG DISABLED BASELINE\n';
    report += '────────────────────\n';
    report += `  Total Findings: ${comparison.ragDisabled.totalFindings}\n`;
    report += `  False Positives: ${comparison.ragDisabled.falsePositives.length}\n`;
    report += `  Hallucinations: ${comparison.ragDisabled.hallucinations.length}\n`;
    report += `  Duplicates: ${comparison.ragDisabled.duplicates.length}\n\n`;

    report += 'RAG ENABLED\n';
    report += '───────────\n';
    report += `  Total Findings: ${comparison.ragEnabled.totalFindings}\n`;
    report += `  False Positives: ${comparison.ragEnabled.falsePositives.length}\n`;
    report += `  Hallucinations: ${comparison.ragEnabled.hallucinations.length}\n`;
    report += `  Duplicates: ${comparison.ragEnabled.duplicates.length}\n\n`;

    report += 'IMPROVEMENTS\n';
    report += '─────────────\n';
    report += `  New Relevant Findings: +${comparison.improvement.newRelevantFindings.length}\n`;
    report += `  Reduced False Positives: -${comparison.improvement.reducedFalsePositives}\n`;
    report += `  Reduced Hallucinations: -${comparison.improvement.reducedHallucinations}\n`;
    report += `  Reduced Duplicates: -${comparison.improvement.reducedDuplicates}\n`;
    report += `  Quality Improvement: +${comparison.improvement.relevanceScoreImprovement.toFixed(1)} points\n`;
    report += `  Overall Quality Score: ${comparison.improvement.overallQualityScore}/100\n\n`;

    if (comparison.improvement.newRelevantFindings.length > 0) {
      report += 'NEW FINDINGS (Found by RAG)\n';
      report += '────────────────────────────\n';
      for (const finding of comparison.improvement.newRelevantFindings.slice(
        0,
        5
      )) {
        report += `  • [${finding.severity.toUpperCase()}] ${finding.title}\n`;
        report += `    File: ${finding.filePath}:${finding.lineNumber || '?'}\n`;
      }
      if (comparison.improvement.newRelevantFindings.length > 5) {
        report += `  ... and ${comparison.improvement.newRelevantFindings.length - 5} more\n`;
      }
    }

    return report;
  }
}
