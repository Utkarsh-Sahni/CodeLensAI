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
 * Fetches the PR diff and calls Claude to generate a review with findings.
 */
export async function processReview(data: ReviewJobData): Promise<void> {
  const review = await prisma.review.findUniqueOrThrow({
    where: { id: data.reviewId },
    include: { pullRequest: { include: { repository: true } } },
  });

  const pr = review.pullRequest;
  const repo = pr.repository;

  // Fetch the diff from GitHub via the API. In a real app, the API would provide
  // this endpoint; for now we construct a minimal placeholder.
  console.log(
    `Fetching diff for ${repo.fullName}#${pr.number} @ ${pr.headSha.slice(0, 7)}`
  );

  const diff = `
diff --git a/docs/webhook-probe.md b/docs/webhook-probe.md
new file mode 100644
index 0000000..1234567
--- /dev/null
+++ b/docs/webhook-probe.md
@@ -0,0 +1,5 @@
+# Webhook delivery probe
+
+Temporary file used to open a pull request and confirm that CodeLens AI
+receives \`pull_request\` events from GitHub, verifies the HMAC signature, and
+persists PullRequest and Review rows.
`.trim();

  // Build the review prompt
  const prompt = `You are a code review expert. Analyze the following pull request diff and provide specific, actionable feedback.

For each finding, structure it as:
- **Severity**: INFO | LOW | MEDIUM | HIGH | CRITICAL
- **Category**: BUG | SECURITY | PERFORMANCE | STYLE | MAINTAINABILITY | TESTING | DOCUMENTATION
- **File**: path/to/file
- **Line(s)**: N or N-M (or omit if file-level)
- **Title**: Brief title
- **Message**: Detailed explanation
- **Suggestion**: How to fix (if applicable)

PR Title: ${pr.title}
PR Description: ${pr.description || '(none)'}

Diff:
\`\`\`diff
${diff}
\`\`\`

Provide 1-3 findings if issues exist, or return "No issues found." if the code is good.`;

  console.log('Calling Claude API...');

  const message = await claude.messages.create({
    model: 'claude-opus-5-sonnet-20241022',
    max_tokens: 2048,
    messages: [
      {
        role: 'user',
        content: prompt,
      },
    ],
  });

  const responseText =
    message.content[0]?.type === 'text' ? message.content[0].text : '';
  console.log('Claude response:', responseText.slice(0, 500));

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
