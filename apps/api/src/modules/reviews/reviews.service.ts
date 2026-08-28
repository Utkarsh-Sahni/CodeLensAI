import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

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
}
