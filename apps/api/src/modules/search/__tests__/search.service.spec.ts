import { Test, TestingModule } from '@nestjs/testing';
import { SearchService } from '../search.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { EmbeddingService } from '../../ingestion/services/embedding.service';

describe('SearchService', () => {
  let service: SearchService;
  let prisma: PrismaService;
  let embedding: EmbeddingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        {
          provide: PrismaService,
          useValue: {
            $queryRawUnsafe: jest.fn(),
            repositoryDocument: {
              findMany: jest.fn(),
            },
            documentChunk: {
              findMany: jest.fn(),
            },
          },
        },
        {
          provide: EmbeddingService,
          useValue: {
            generateEmbedding: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
    prisma = module.get<PrismaService>(PrismaService);
    embedding = module.get<EmbeddingService>(EmbeddingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('searchSimilarCode', () => {
    it('should throw error for empty query', async () => {
      await expect(
        service.searchSimilarCode('', 'repo_123'),
      ).rejects.toThrow('Query cannot be empty');
    });

    it('should generate embedding and search', async () => {
      const mockEmbedding = new Array(1536).fill(0.1);
      const mockResults = [
        {
          id: 'chunk_1',
          content: 'const x = 1;',
          path: 'src/file.ts',
          startLine: 1,
          endLine: 1,
          metadata: { symbolName: 'x', symbolType: 'const' },
          branch: 'main',
          commitSha: 'abc123',
          language: 'TYPESCRIPT',
          similarity: 0.95,
        },
      ];

      jest
        .spyOn(embedding, 'generateEmbedding')
        .mockResolvedValue(mockEmbedding);
      jest.spyOn(prisma, '$queryRawUnsafe').mockResolvedValue(mockResults);

      const results = await service.searchSimilarCode(
        'variable declaration',
        'repo_123',
      );

      expect(results).toHaveLength(1);
      expect(results[0].content).toBe('const x = 1;');
      expect(results[0].similarity).toBe(0.95);
      expect(embedding.generateEmbedding).toHaveBeenCalledWith(
        'variable declaration',
      );
    });

    it('should filter by branch', async () => {
      const mockEmbedding = new Array(1536).fill(0.1);
      jest
        .spyOn(embedding, 'generateEmbedding')
        .mockResolvedValue(mockEmbedding);
      jest
        .spyOn(prisma, '$queryRawUnsafe')
        .mockResolvedValue([]);

      await service.searchSimilarCode('query', 'repo_123', {
        branch: 'feature/new-feature',
      });

      expect(prisma.$queryRawUnsafe).toHaveBeenCalled();
      const call = (prisma.$queryRawUnsafe as jest.Mock).mock.calls[0];
      expect(call[0]).toContain('AND rd.branch = $');
      expect(call).toContainEqual('feature/new-feature');
    });
  });

  describe('advancedSearch', () => {
    it('should filter by minimum similarity', async () => {
      const mockEmbedding = new Array(1536).fill(0.1);
      const mockResults = [
        {
          id: 'chunk_1',
          content: 'high similarity',
          path: 'src/file.ts',
          startLine: 1,
          endLine: 1,
          metadata: {},
          branch: 'main',
          commitSha: 'abc123',
          language: 'TYPESCRIPT',
          similarity: 0.95,
        },
        {
          id: 'chunk_2',
          content: 'low similarity',
          path: 'src/file.ts',
          startLine: 5,
          endLine: 5,
          metadata: {},
          branch: 'main',
          commitSha: 'abc123',
          language: 'TYPESCRIPT',
          similarity: 0.3,
        },
      ];

      jest
        .spyOn(embedding, 'generateEmbedding')
        .mockResolvedValue(mockEmbedding);
      jest.spyOn(prisma, '$queryRawUnsafe').mockResolvedValue(mockResults);

      const results = await service.advancedSearch('query', 'repo_123', {
        minSimilarity: 0.8,
      });

      expect(results).toHaveLength(1);
      expect(results[0].similarity).toBeGreaterThanOrEqual(0.8);
    });
  });

  describe('getRepositoryStats', () => {
    it('should return repository statistics', async () => {
      const mockDocs = [
        {
          language: 'TYPESCRIPT',
          branch: 'main',
          commitSha: 'abc123',
        },
        {
          language: 'TYPESCRIPT',
          branch: 'develop',
          commitSha: 'def456',
        },
        {
          language: 'JAVASCRIPT',
          branch: 'main',
          commitSha: 'abc123',
        },
      ];

      const mockChunks = Array(30).fill({ id: 'chunk' });

      jest
        .spyOn(prisma.repositoryDocument, 'findMany')
        .mockResolvedValue(mockDocs as any);
      jest
        .spyOn(prisma.documentChunk, 'findMany')
        .mockResolvedValue(mockChunks as any);

      const stats = await service.getRepositoryStats('repo_123');

      expect(stats.totalDocuments).toBe(3);
      expect(stats.totalChunks).toBe(30);
      expect(stats.languages['TYPESCRIPT']).toBe(2);
      expect(stats.languages['JAVASCRIPT']).toBe(1);
      expect(stats.branches).toContain('main');
      expect(stats.branches).toContain('develop');
    });
  });
});
