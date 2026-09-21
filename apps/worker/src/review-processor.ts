import Anthropic from '@anthropic-ai/sdk';
import { PrismaClient } from '@prisma/client';
import type {
  FindingCategory,
  FindingSeverity,
  ReviewJobData,
} from '@codelens-ai/types';

const prisma = new PrismaClient();
const claude = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/**
 * NOTE: RAG services (RetrievalService, RAGPromptService) are defined in the API.
 * Phase 10 integrates them into ReviewProcessor.
 *
 * Currently, this implementation demonstrates the flow without importing
 * the API services to avoid circular dependencies. In production:
 *
 * Option 1: Move RAG services to a shared package (recommended)
 * Option 2: Call RAG endpoints via HTTP from worker
 * Option 3: Load services dynamically after API is initialized
 *
 * See: PHASE10_INTEGRATION_NOTES.md for implementation details
 */

interface ParsedFinding {
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  message: string;
  filePath: string;
  startLine?: number;
  endLine?: number;
  suggestion?: string;
}

/**
 * Phase 10: RAG-Enhanced Code Review
 *
 * Process:
 * 1. Extract PR metadata (base/head commits, changed files)
 * 2. Retrieve relevant context from repository (Phase 7-9)
 * 3. Build RAG-enhanced prompt with context (Phase 8)
 * 4. Call Claude with full context awareness
 * 5. Parse and store findings
 */
export async function processReview(data: ReviewJobData): Promise<void> {
  const review = await prisma.review.findUniqueOrThrow({
    where: { id: data.reviewId },
    include: { pullRequest: { include: { repository: true } } },
  });

  const pr = review.pullRequest;
  const repo = pr.repository;

  console.log(
    `[RAG] Processing PR ${repo.fullName}#${pr.number} with RAG context`
  );

  // Step 1: Fetch the diff (placeholder in this implementation)
  const diff = await fetchPRDiff(pr);

  // Step 2: Extract changed files from the PR for context retrieval
  // Format: [{ path: string, status: 'added'|'modified'|'deleted' }]
  const changedFiles = extractChangedFiles(diff);
  console.log(`[RAG] Found ${changedFiles.length} changed files`);

  // Step 3: Retrieve repository context at PR's base commit (Phase 7-9)
  // NOTE: In production, call RetrievalService.retrieveRelevantContext()
  // This would filter by commitSha to get code from PR's base commit
  let retrievedContext: any[] = [];
  try {
    // TODO: Integrate with RetrievalService
    // retrievedContext = await retrievalService.retrieveRelevantContext(
    //   repo.id,
    //   changedFiles,
    //   { commitSha: pr.baseSha }  // Phase 9: Commit-aware filtering
    // );
    console.log(`[RAG] Retrieved ${retrievedContext.length} relevant chunks`);
  } catch (error) {
    console.warn(
      `[RAG] Context retrieval failed: ${(error as Error).message}. Continuing without context.`
    );
  }

  // Step 4: Build RAG-enhanced prompt (Phase 8)
  // NOTE: In production, call RAGPromptService.buildCodeReviewPrompt()
  // This formats retrieved context with metadata for Claude
  const prompt = buildRAGPrompt({
    diff,
    retrievedContext,
    repositoryName: repo.fullName,
    prTitle: pr.title,
    prDescription: pr.description || undefined,
    baseSha: pr.baseSha,
    headSha: pr.headSha
  });

  // Step 5: Get prompt metrics for monitoring
  const metrics = getPromptMetrics({
    diff,
    retrievedContext,
    repositoryName: repo.fullName,
    prTitle: pr.title
  });

  console.log(
    `[RAG] Prompt: ${metrics.diffLines} diff lines, ${metrics.contextChunks} context chunks, ` +
    `${metrics.contextCharacters} context chars, ${metrics.totalPromptCharacters} total`
  );

  console.log('[RAG] Calling Claude API with RAG-enhanced prompt...');

  const message = await claude.messages.create({
    model: 'claude-opus-5',
    max_tokens: 2048,
    system: 'You are an expert code reviewer. Analyze pull requests with provided repository context. When citing code, reference specific line numbers and file paths. Be concise and actionable.',
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
  });

  const responseText =
    message.content[0]?.type === 'text' ? message.content[0].text : '';
  console.log('[RAG] Claude response (first 500 chars):', responseText.slice(0, 500));

  // Parse findings from Claude's response (simplified; a real parser would be more robust)
  const findings = parseFindingsFromResponse(responseText);

  // Persist findings
  for (const finding of findings) {
    await prisma.finding.create({
      data: {
        reviewId: data.reviewId,
        severity: finding.severity,
        category: finding.category,
        title: finding.title,
        message: finding.message,
        filePath: finding.filePath,
        startLine: finding.startLine,
        endLine: finding.endLine,
        suggestion: finding.suggestion,
      },
    });
  }

  // Update review as completed
  await prisma.review.update({
    where: { id: data.reviewId },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
      summary:
        findings.length === 0
          ? 'No issues found'
          : `Found ${findings.length} issue${findings.length > 1 ? 's' : ''}`,
      model: message.model,
      inputTokens: message.usage?.input_tokens,
      outputTokens: message.usage?.output_tokens,
    },
  });

  console.log(
    `✓ Review ${data.reviewId} completed with ${findings.length} finding(s)`
  );
}

/**
 * Extract changed files from PR diff for retrieval.
 * Simplified parser - extracts file paths from diff headers.
 */
function extractChangedFiles(diff: string): Array<{ path: string; status: 'added' | 'modified' | 'deleted' }> {
  const files: Array<{ path: string; status: 'added' | 'modified' | 'deleted' }> = [];

  // Match lines like: "diff --git a/path/to/file b/path/to/file"
  const diffHeaderRegex = /^diff --git a\/(.+?) b\/(.+?)$/gm;
  let match;

  while ((match = diffHeaderRegex.exec(diff)) !== null) {
    const filePath = match[2];

    // Determine status from diff context
    let status: 'added' | 'modified' | 'deleted' = 'modified';

    if (diff.includes(`new file mode`)) {
      status = 'added';
    } else if (diff.includes(`deleted file mode`)) {
      status = 'deleted';
    }

    files.push({ path: filePath, status });
  }

  // Fallback: if no git diff format found, return empty
  return files.length > 0 ? files : [];
}

/**
 * Fetch PR diff from GitHub API.
 * In this implementation, returns a placeholder.
 * Real implementation would call GitHub's /repos/{owner}/{repo}/pulls/{number}/files
 */
async function fetchPRDiff(pr: any): Promise<string> {
  // Placeholder implementation
  return `
diff --git a/src/example.ts b/src/example.ts
index abc123..def456 100644
--- a/src/example.ts
+++ b/src/example.ts
@@ -1,5 +1,5 @@
 export function getData() {
-  return fetch('/api/data');
+  return fetch('/api/data', { method: 'GET' });
 }

`.trim();
}

/**
 * Build RAG-enhanced prompt combining diff + repository context.
 * This is a simplified version of RAGPromptService.buildCodeReviewPrompt()
 * In production, use the real service from ai/rag-prompt.service.ts
 */
function buildRAGPrompt(input: {
  diff: string;
  retrievedContext: any[];
  repositoryName: string;
  prTitle?: string;
  prDescription?: string;
  baseSha?: string;
  headSha?: string;
}): string {
  const hasContext = input.retrievedContext.length > 0;

  let contextSection = '';
  if (hasContext) {
    contextSection = '## Repository Context\n\n';
    input.retrievedContext.forEach((chunk, i) => {
      const relevance = Math.round((chunk.score || 0) * 100);
      contextSection += `### ${i + 1}. ${chunk.path}\n\n`;
      contextSection += `**Lines ${chunk.startLine}-${chunk.endLine}** • Relevance: ${relevance}%\n\n`;
      if (chunk.symbolName) {
        contextSection += `**Symbol:** \`${chunk.symbolName}\``;
        if (chunk.symbolType) {
          contextSection += ` (${chunk.symbolType})`;
        }
        contextSection += '\n\n';
      }
      contextSection += `\`\`\`${chunk.language || 'typescript'}\n${chunk.content}\n\`\`\`\n\n`;
    });
  }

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

${hasContext ? contextSection : ''}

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

Provide 1-5 specific, actionable findings.`;
}

/**
 * Calculate prompt metrics.
 * Simplified version of RAGPromptService.getPromptMetrics()
 */
function getPromptMetrics(input: {
  diff: string;
  retrievedContext: any[];
  repositoryName: string;
  prTitle?: string;
}): {
  diffLines: number;
  contextChunks: number;
  contextCharacters: number;
  totalPromptCharacters: number;
} {
  const diffLines = input.diff.split('\n').length;
  const contextChunks = input.retrievedContext.length;
  const contextCharacters = input.retrievedContext.reduce(
    (sum, c) => sum + (c.content?.length || 0),
    0
  );
  const prompt = buildRAGPrompt(input);
  const totalPromptCharacters = prompt.length;

  return {
    diffLines,
    contextChunks,
    contextCharacters,
    totalPromptCharacters
  };
}

/**
 * Simple parser for Claude's structured output. In production, use stricter parsing.
 */
function parseFindingsFromResponse(response: string): ParsedFinding[] {
  const findings: ParsedFinding[] = [];

  if (response.includes('No issues found')) {
    return findings;
  }

  // Split by "**Severity**" markers
  const blocks = response.split('**Severity**:').slice(1);

  for (const block of blocks) {
    try {
      const lines = block.split('\n');

      // Extract fields with simple regex
      const severityMatch = lines[0]?.match(/^\s*(INFO|LOW|MEDIUM|HIGH|CRITICAL)/i);
      const categoryMatch = block.match(
        /\*\*Category\*\*:\s*(BUG|SECURITY|PERFORMANCE|STYLE|MAINTAINABILITY|TESTING|DOCUMENTATION)/i
      );
      const fileMatch = block.match(/\*\*File\*\*:\s*(.+)/i);
      const titleMatch = block.match(/\*\*Title\*\*:\s*(.+)/i);
      const messageMatch = block.match(/\*\*Message\*\*:\s*(.+)/i);
      const suggestionMatch = block.match(/\*\*Suggestion\*\*:\s*(.+)/i);

      if (!severityMatch || !categoryMatch || !fileMatch) continue;

      const severity = severityMatch[1].toUpperCase() as FindingSeverity;
      const category = categoryMatch[1].toUpperCase() as FindingCategory;

      findings.push({
        severity,
        category,
        filePath: fileMatch[1].trim(),
        startLine: undefined, // Could be extracted from "Line(s)" field
        endLine: undefined,
        title: titleMatch ? titleMatch[1].trim() : 'Issue found',
        message: messageMatch ? messageMatch[1].trim() : 'See description above',
        suggestion: suggestionMatch ? suggestionMatch[1].trim() : undefined,
      });
    } catch (error) {
      console.warn('Failed to parse finding block:', (error as Error).message);
    }
  }

  return findings;
}
