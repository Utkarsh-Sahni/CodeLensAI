import { Injectable, Logger } from '@nestjs/common';
import { RetrievalContext } from '../search/retrieval.service';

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
 * RAGPromptService constructs enhanced prompts for Claude by combining:
 * 1. The PR diff (what changed)
 * 2. Retrieved repository context (related code)
 * 3. Metadata about sources (file paths, symbols, etc.)
 *
 * This is the "R" in RAG - providing external knowledge to the LLM.
 * Claude's reasoning is unchanged; we just give it more context.
 */
@Injectable()
export class RAGPromptService {
  private readonly logger = new Logger(RAGPromptService.name);

  /**
   * Build a complete RAG-enhanced prompt for code review.
   *
   * The key insight: RAG doesn't change how Claude reasons.
   * It just gives Claude the relevant codebase context.
   */
  buildCodeReviewPrompt(input: RAGPromptInput): string {
    const contextSection = this.formatRetrievedContext(input.retrievedContext);
    const hasContext = input.retrievedContext.length > 0;

    return `You are an expert code reviewer specializing in TypeScript, NestJS, and system design.

Your task: Review the following pull request for ${input.repositoryName || 'CodeLensAI'}.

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

The following code snippets from ${input.baseSha ? 'the base commit' : 'the repository'} are relevant:

${contextSection}`
    : ''
}

## Review Guidelines

1. **Bugs**: Logic errors, null/undefined handling, off-by-one, race conditions
2. **Security**: Auth bypass, injection, credential leaks, CORS/CSRF issues
3. **Incorrect Assumptions**: API contracts, behavior expectations, edge cases
4. **Regressions**: Changes that could break existing functionality
5. **Performance**: Unnecessary allocations, N+1 queries, inefficient patterns
6. **Type Safety**: Missing null checks, implicit any, unsafe casts
7. **Best Practices**: Alignment with patterns in repository

${
  hasContext
    ? `
## Important Notes

- Context is retrieved from the base commit (what the PR assumes exists)
- Only report issues if context clearly demonstrates a problem
- Cite provided context when available: "See [location] in context section N"
- If context seems incomplete, note what additional context would help verify the issue`
    : `
## Note

No context was retrieved. Review based on the diff alone.`
}

Provide concise, actionable findings with specific line references.`;
  }

  /**
   * Format retrieved context chunks into a readable section.
   *
   * Groups by file path with metadata callouts.
   */
  private formatRetrievedContext(chunks: RetrievalContext[]): string {
    if (chunks.length === 0) {
      return '(No relevant context retrieved)';
    }

    // Group by file path
    const grouped = new Map<string, RetrievalContext[]>();
    for (const chunk of chunks) {
      if (!grouped.has(chunk.path)) {
        grouped.set(chunk.path, []);
      }
      grouped.get(chunk.path)!.push(chunk);
    }

    let output = '';
    let index = 1;

    for (const [path, pathChunks] of grouped) {
      output += `\n### ${index}. ${path}\n\n`;

      // Sort by line number
      pathChunks.sort((a, b) => a.startLine - b.startLine);

      for (const chunk of pathChunks) {
        // Metadata header
        const metadata = [];
        if (chunk.symbolName) {
          metadata.push(`**Symbol:** \`${chunk.symbolName}\``);
        }
        if (chunk.symbolType) {
          metadata.push(`**Type:** ${chunk.symbolType}`);
        }
        metadata.push(`**Lines:** ${chunk.startLine}-${chunk.endLine}`);
        metadata.push(`**Relevance:** ${(chunk.score * 100).toFixed(0)}%`);

        if (metadata.length > 0) {
          output += `${metadata.join(' • ')}\n\n`;
        }

        // Code content
        output += '```typescript\n';
        output += chunk.content;
        output += '\n```\n\n';
      }

      index++;
    }

    return output;
  }

  /**
   * Build a simpler prompt for test/validation.
   * Useful for checking whether RAG is helping.
   */
  buildDebugPrompt(input: RAGPromptInput): {
    withContext: string;
    withoutContext: string;
  } {
    const contextSection = this.formatRetrievedContext(input.retrievedContext);

    const basePrompt = `You are a code reviewer. Review this PR diff and identify issues:

\`\`\`diff
${input.diff}
\`\`\`

Identify:
1. Bugs
2. Security issues
3. Incorrect assumptions
4. Regressions`;

    const withContext = `${basePrompt}

## Repository Context

${contextSection}

Using the context above, identify issues:`;

    return {
      withoutContext: basePrompt,
      withContext,
    };
  }

  /**
   * Get metrics about the prompt being sent.
   */
  getPromptMetrics(input: RAGPromptInput): PromptMetrics {
    const diffLines = input.diff.split('\n').length;
    const contextChunks = input.retrievedContext.length;
    const contextCharacters = input.retrievedContext.reduce(
      (sum, chunk) => sum + chunk.content.length,
      0,
    );
    const totalPromptCharacters = this.buildCodeReviewPrompt(input).length;

    return {
      diffLines,
      contextChunks,
      contextCharacters,
      totalPromptCharacters,
    };
  }

  /**
   * Build prompt comparing context from different commits.
   *
   * Useful for regression detection:
   * - reviewPromptBase: How does this look against the base commit?
   * - reviewPromptMain: Could this break what's on main?
   */
  buildMultiCommitPrompts(input: RAGPromptInput): {
    baseReview: string;
    mainReview?: string;
  } {
    const baseReview = this.buildCodeReviewPrompt(input);

    // If we don't have context from both commits, skip main review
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
