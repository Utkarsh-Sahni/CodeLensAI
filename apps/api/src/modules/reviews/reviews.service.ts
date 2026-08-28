import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GitHubApiService } from '../github/github-api.service';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly github: GitHubApiService,
    private readonly auth: AuthService
  ) {}

  async listUserReviews(userId: string, limit: number, offset: number) {
    const reviews = await this.prisma.review.findMany({
      where: {
        pullRequest: {
          repository: {
            ownerId: userId,
          },
        },
      },
      include: {
        pullRequest: {
          include: {
            repository: true,
          },
        },
        findings: {
          select: {
            severity: true,
            category: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });

    const total = await this.prisma.review.count({
      where: {
        pullRequest: {
          repository: {
            ownerId: userId,
          },
        },
      },
    });

    return {
      reviews: reviews.map((r) => ({
        id: r.id,
        status: r.status,
        summary: r.summary,
        createdAt: r.createdAt.toISOString(),
        completedAt: r.completedAt?.toISOString() || null,
        prNumber: r.pullRequest.number,
        prTitle: r.pullRequest.title,
        repository: {
          id: r.pullRequest.repository.id,
          fullName: r.pullRequest.repository.fullName,
          htmlUrl: r.pullRequest.repository.htmlUrl,
        },
        findingsSummary: {
          total: r.findings.length,
          bySeverity: this.groupBySeverity(r.findings),
        },
      })),
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total,
      },
    };
  }

  async getReview(reviewId: string) {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        pullRequest: {
          include: {
            repository: true,
          },
        },
        findings: true,
      },
    });

    if (!review) {
      throw new NotFoundException(`Review ${reviewId} not found`);
    }

    return {
      id: review.id,
      status: review.status,
      summary: review.summary,
      error: review.error,
      createdAt: review.createdAt.toISOString(),
      startedAt: review.startedAt?.toISOString() || null,
      completedAt: review.completedAt?.toISOString() || null,
      model: review.model,
      tokens: {
        input: review.inputTokens,
        output: review.outputTokens,
      },
      commitSha: review.commitSha,
      pullRequest: {
        id: review.pullRequest.id,
        number: review.pullRequest.number,
        title: review.pullRequest.title,
        state: review.pullRequest.state,
        htmlUrl: review.pullRequest.htmlUrl,
        repository: {
          id: review.pullRequest.repository.id,
          fullName: review.pullRequest.repository.fullName,
          htmlUrl: review.pullRequest.repository.htmlUrl,
        },
      },
      findings: review.findings.map((f) => ({
        id: f.id,
        severity: f.severity,
        category: f.category,
        title: f.title,
        message: f.message,
        filePath: f.filePath,
        startLine: f.startLine,
        endLine: f.endLine,
        suggestion: f.suggestion,
      })),
    };
  }

  async getFindings(reviewId: string) {
    const findings = await this.prisma.finding.findMany({
      where: { reviewId },
      orderBy: [{ severity: 'desc' }, { category: 'asc' }],
    });

    return {
      total: findings.length,
      findings: findings.map((f) => ({
        id: f.id,
        severity: f.severity,
        category: f.category,
        title: f.title,
        message: f.message,
        filePath: f.filePath,
        startLine: f.startLine,
        endLine: f.endLine,
        suggestion: f.suggestion,
      })),
      bySeverity: this.groupBySeverity(findings),
      byCategory: this.groupByCategory(findings),
    };
  }

  private groupBySeverity(findings: any[]) {
    const grouped: Record<string, number> = {};
    for (const f of findings) {
      grouped[f.severity] = (grouped[f.severity] || 0) + 1;
    }
    return grouped;
  }

  private groupByCategory(findings: any[]) {
    const grouped: Record<string, number> = {};
    for (const f of findings) {
      grouped[f.category] = (grouped[f.category] || 0) + 1;
    }
    return grouped;
  }

  async resetReview(reviewId: string) {
    await this.prisma.review.update({
      where: { id: reviewId },
      data: {
        status: 'PENDING',
        error: null,
        startedAt: null,
        completedAt: null,
        summary: null,
      },
    });
  }

  async postReviewComment(reviewId: string, userId: string) {
    const review = await this.getReview(reviewId);

    if (review.status !== 'COMPLETED') {
      throw new BadRequestException('Only completed reviews can be posted to GitHub');
    }

    if (!review.findings.length) {
      return { success: true, message: 'No findings to post' };
    }

    const token = await this.auth.getGitHubAccessToken(userId);
    if (!token) {
      throw new BadRequestException('No GitHub token found');
    }

    const { owner, repo } = this.parseFullName(review.pullRequest.repository.fullName);
    const comment = this.formatFindingsAsComment(review.findings, review.summary || '');


    await this.github.postPullRequestComment(
      token,
      owner,
      repo,
      review.pullRequest.number,
      comment
    );

    await this.prisma.review.update({
      where: { id: reviewId },
      data: { postedToGitHub: true },
    });

    return { success: true, message: 'Comment posted to GitHub' };
  }

  private parseFullName(fullName: string): { owner: string; repo: string } {
    const parts = fullName.split('/');
    if (parts.length !== 2) {
      throw new BadRequestException('Invalid repository name format');
    }
    return { owner: parts[0], repo: parts[1] };
  }

  private formatFindingsAsComment(findings: any[], summary: string): string {
    const bySeverity: Record<string, any[]> = {};
    for (const f of findings) {
      if (!bySeverity[f.severity]) bySeverity[f.severity] = [];
      bySeverity[f.severity].push(f);
    }

    let comment = `## 🔍 CodeLens AI Review\n\n${summary}\n\n`;

    const severityOrder = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
    for (const severity of severityOrder) {
      const items = bySeverity[severity];
      if (!items) continue;

      comment += `### ${severity} (${items.length})\n\n`;
      for (const finding of items) {
        comment += `- **${finding.title}** (${finding.category})\n`;
        comment += `  - File: \`${finding.filePath}`;
        if (finding.startLine) comment += `:${finding.startLine}`;
        comment += `\`\n`;
        comment += `  - ${finding.message}\n`;
        if (finding.suggestion) {
          comment += `  - 💡 **Fix:** ${finding.suggestion}\n`;
        }
        comment += `\n`;
      }
    }

    return comment;
  }
}
