import Anthropic from '@anthropic-ai/sdk';
import { PrismaClient } from '@prisma/client';
import type {
  FindingCategory,
  FindingSeverity,
  ReviewJobData,
} from '@codelens-ai/types';
import { RAGPromptService, RetrievalService } from '@codelens-ai/rag';

const API_URL = process.env.API_URL ?? 'http://localhost:8080';

/**
 * Calls the API's internal search endpoint, which runs the real pgvector
 * similarity query (SearchService). The worker has no user session, so this
 * hits the unguarded /api/search/internal/similar route instead of the
 * public one.
 */
class SearchServiceClient {
  async searchSimilarCode(
    query: string,
    repositoryId: string,
    options?: { commitSha?: string; branch?: string; limit?: number }
  ) {
    try {
      const response = await fetch(`${API_URL}/api/search/internal/similar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, repositoryId, ...options }),
      });

      if (!response.ok) {
        console.warn(
          `[SEARCH] API returned ${response.status} for query "${query}" — continuing without this result`
        );
        return [];
      }

      return await response.json();
    } catch (error) {
      console.warn(
        `[SEARCH] Request failed: ${(error as Error).message} — continuing without this result`
      );
      return [];
    }
  }
}

const prisma = new PrismaClient();
const claude = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Initialize RAG services
const searchService = new SearchServiceClient();
const retrievalService = new RetrievalService(searchService as any, prisma);
const ragPromptService = new RAGPromptService();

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

  // Step 1: Fetch the real PR diff from GitHub
  const diff = await fetchPRDiff(repo.fullName, pr.number, data.githubToken);

  // Step 2: Extract changed files from the PR for context retrieval
  // Format: [{ path: string, status: 'added'|'modified'|'deleted' }]
  const changedFiles = extractChangedFiles(diff);
  console.log(`[RAG] Found ${changedFiles.length} changed files`);

  // Step 3: Retrieve repository context at PR's base commit (Phase 7-9)
  // Phase 9: Commit-aware filtering ensures we get code from the base commit
  // Note: baseRef is the branch (e.g., "main"), headSha is the PR's commit
  let retrievedContext: any[] = [];
  try {
    retrievedContext = await retrievalService.retrieveRelevantContext(
      repo.id,
      changedFiles,
      { branch: pr.baseRef }
    );
    console.log(`[RAG] Retrieved ${retrievedContext.length} relevant chunks`);
  } catch (error) {
    console.warn(
      `[RAG] Context retrieval failed: ${(error as Error).message}. Continuing without context.`
    );
  }

  // Step 4: Build RAG-enhanced prompt (Phase 8)
  const prompt = ragPromptService.buildCodeReviewPrompt({
    diff,
    retrievedContext,
    repositoryName: repo.fullName,
    prTitle: pr.title,
    prDescription: pr.description || undefined,
    headSha: pr.headSha
  });

  // Step 5: Get prompt metrics for monitoring
  const metrics = ragPromptService.getPromptMetrics({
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
    // Generous headroom: this model's extended thinking consumes part of the
    // budget before the actual review text, and a small limit here can cut
    // the response off before any text block is produced at all.
    max_tokens: 8192,
    system: 'You are an expert code reviewer. Analyze pull requests with provided repository context. When citing code, reference specific line numbers and file paths. Be concise and actionable.',
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
  });

  // Extended thinking models prepend a `thinking` block before the answer,
  // so the text block isn't necessarily first.
  const textBlock = message.content.find((block) => block.type === 'text');
  const responseText = textBlock?.type === 'text' ? textBlock.text : '';
  console.log('[RAG] Claude response (first 500 chars):', responseText.slice(0, 500));

  // Parse findings from Claude's response (simplified; a real parser would be more robust)
  const findings = parseFindingsFromResponse(responseText);

  // Persist findings
  for (let i = 0; i < findings.length; i++) {
    const finding = findings[i];
    // BUG: Off-by-one error in finding numbering (should be i, not i+1)
    const findingNumber = i + 1;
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

const GITHUB_API_BASE = 'https://api.github.com';
const MAX_DIFF_BYTES = 400_000;

/**
 * Fetch the unified diff for a PR directly from GitHub's API.
 * Mirrors GitHubApiService.getPullRequestDiff in apps/api — duplicated here
 * because the worker runs standalone, outside the Nest DI container.
 */
async function fetchPRDiff(
  repositoryFullName: string,
  prNumber: number,
  githubToken: string
): Promise<string> {
  const response = await fetch(
    `${GITHUB_API_BASE}/repos/${repositoryFullName}/pulls/${prNumber}`,
    {
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: 'application/vnd.github.v3.diff',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Failed to fetch diff for ${repositoryFullName}#${prNumber}: ${response.status} ${response.statusText}`
    );
  }

  const diff = await response.text();
  return diff.length > MAX_DIFF_BYTES ? diff.slice(0, MAX_DIFF_BYTES) : diff;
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
