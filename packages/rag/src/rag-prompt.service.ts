import type { RetrievalContext } from './retrieval.service';

export interface RAGPromptInput {
  diff: string;
  retrievedContext: RetrievalContext[];
  repositoryName: string;
  prTitle?: string;
  prDescription?: string;
  baseSha?: string;
  headSha?: string;
}

export interface PromptMetrics {
  diffLines: number;
  contextChunks: number;
  contextCharacters: number;
  totalPromptCharacters: number;
}

/**
 * RAGPromptService constructs enhanced prompts for Claude.
 *
 * Transforms: diff-only → diff + relevant code context
 */
export class RAGPromptService {
  /**
   * Builds a comprehensive code review prompt with context.
   */
  buildCodeReviewPrompt(input: RAGPromptInput): string {
    const contextSection = this.formatRetrievedContext(input.retrievedContext);
    const hasContext = input.retrievedContext.length > 0;

    return `You are an expert code reviewer specializing in TypeScript and system design.

## PR Information
${input.prTitle ? `**Title:** ${input.prTitle}` : ''}
${input.prDescription ? `**Description:** ${input.prDescription}` : ''}
${input.baseSha ? `**Base Commit:** ${input.baseSha.substring(0, 7)}` : ''}
${input.headSha ? `**Head Commit:** ${input.headSha.substring(0, 7)}` : ''}

## Changes

\`\`\`diff
${input.diff}
\`\`\`

${
  hasContext
    ? `## Repository Context

${contextSection}`
    : ''
}

## Review Guidelines

Analyze this PR and identify:
1. **Bugs** - Logic errors, null handling, race conditions
2. **Security** - Auth bypass, injection, credential leaks
3. **Incorrect Assumptions** - API contracts, behavior expectations
4. **Regressions** - Changes that break existing functionality
5. **Type Safety** - Missing null checks, implicit any, unsafe casts

${
  hasContext
    ? `For each finding, cite the provided context when relevant (e.g., "See line 42 in session.service.ts").`
    : `Note: No repository context was retrieved. Review based on the diff alone.`
}

Provide 1-5 specific, actionable findings. If there are none, respond with
exactly "No issues found" and nothing else.

Format EVERY finding using this exact structure, with no other text before,
between, or after the fields (this is parsed by a script, not read by a human):

**Severity**: CRITICAL | HIGH | MEDIUM | LOW | INFO
**Category**: BUG | SECURITY | PERFORMANCE | STYLE | MAINTAINABILITY | TESTING | DOCUMENTATION
**File**: path/to/file.ts
**Title**: Short one-line summary
**Message**: What's wrong and why it matters
**Suggestion**: How to fix it`;
  }

  /**
   * Formats retrieved context chunks with metadata.
   */
  private formatRetrievedContext(chunks: RetrievalContext[]): string {
    if (chunks.length === 0) {
      return '';
    }

    // Group by file path
    const byFile = new Map<string, RetrievalContext[]>();
    for (const chunk of chunks) {
      if (!byFile.has(chunk.path)) {
        byFile.set(chunk.path, []);
      }
      byFile.get(chunk.path)!.push(chunk);
    }

    // Sort within each file by line number
    for (const fileChunks of byFile.values()) {
      fileChunks.sort((a, b) => a.startLine - b.startLine);
    }

    // Format as numbered sections
    let section = '';
    let counter = 1;

    for (const [path, fileChunks] of byFile) {
      for (const chunk of fileChunks) {
        const relevance = Math.round(chunk.score * 100);
        const symbol = chunk.symbolName ? ` • Symbol: \`${chunk.symbolName}\`` : '';
        const type = chunk.symbolType ? ` (${chunk.symbolType})` : '';

        section += `### ${counter}. ${path}\n\n`;
        section += `**Lines ${chunk.startLine}–${chunk.endLine}** • Relevance: ${relevance}%${symbol}${type}\n\n`;
        section += `\`\`\`${this.getLanguageHint(chunk.language)}\n`;
        section += `${chunk.content}\n`;
        section += `\`\`\`\n\n`;

        counter++;
      }
    }

    return section;
  }

  /**
   * Maps language to markdown code fence hint.
   */
  private getLanguageHint(language?: string): string {
    if (!language) return '';

    const map: Record<string, string> = {
      TYPESCRIPT: 'typescript',
      JAVASCRIPT: 'javascript',
      PYTHON: 'python',
      JAVA: 'java',
      GO: 'go',
      RUST: 'rust',
      CPP: 'cpp',
      CSHARP: 'csharp',
      RUBY: 'ruby',
      PHP: 'php',
      SQL: 'sql',
      MARKDOWN: 'markdown',
      JSON: 'json',
      YAML: 'yaml',
      XML: 'xml',
      HTML: 'html',
      CSS: 'css',
    };

    return map[language] || '';
  }

  /**
   * Builds parallel prompts for testing RAG effectiveness.
   */
  buildDebugPrompt(input: RAGPromptInput): {
    withContext: string;
    withoutContext: string;
  } {
    const withContext = this.buildCodeReviewPrompt(input);

    const withoutContext = this.buildCodeReviewPrompt({
      ...input,
      retrievedContext: [],
    });

    return { withContext, withoutContext };
  }

  /**
   * Calculate prompt size metrics for monitoring.
   */
  getPromptMetrics(input: RAGPromptInput): PromptMetrics {
    const prompt = this.buildCodeReviewPrompt(input);

    return {
      diffLines: input.diff.split('\n').length,
      contextChunks: input.retrievedContext.length,
      contextCharacters: input.retrievedContext.reduce(
        (sum, c) => sum + c.content.length,
        0,
      ),
      totalPromptCharacters: prompt.length,
    };
  }

  /**
   * Build multi-commit prompts for base vs main comparison.
   */
  buildMultiCommitPrompts(input: RAGPromptInput): {
    baseReview: string;
    mainReview?: string;
  } {
    const baseReview = this.buildCodeReviewPrompt(input);

    const mainReview = this.buildCodeReviewPrompt({
      ...input,
      prTitle:
        input.prTitle && !input.prTitle.includes('[Regression]')
          ? `${input.prTitle} [Against Main]`
          : input.prTitle,
    });

    return {
      baseReview,
      mainReview: input.baseSha && input.headSha ? mainReview : undefined,
    };
  }
}
