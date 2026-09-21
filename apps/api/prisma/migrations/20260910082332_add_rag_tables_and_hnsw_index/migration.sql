-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "DocumentLanguage" AS ENUM ('TYPESCRIPT', 'JAVASCRIPT', 'PYTHON', 'JAVA', 'GO', 'RUST', 'CPP', 'CSHARP', 'RUBY', 'PHP', 'SQL', 'MARKDOWN', 'JSON', 'YAML', 'XML', 'HTML', 'CSS', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "IngestionStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "repositories" ADD COLUMN     "chunksCreated" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "filesProcessed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "filesTotal" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ingestionCompletedAt" TIMESTAMP(3),
ADD COLUMN     "ingestionError" TEXT,
ADD COLUMN     "ingestionStartedAt" TIMESTAMP(3),
ADD COLUMN     "ingestionStatus" "IngestionStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "lastIngestedCommitSha" TEXT;

-- CreateTable
CREATE TABLE "repository_documents" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "language" "DocumentLanguage" NOT NULL DEFAULT 'UNKNOWN',
    "content" TEXT NOT NULL,
    "commitSha" TEXT NOT NULL,
    "branch" TEXT NOT NULL DEFAULT 'main',
    "fileSha" TEXT NOT NULL,
    "totalLines" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "repository_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_chunks" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "startLine" INTEGER NOT NULL,
    "endLine" INTEGER NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "embedding" vector(1536),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "repository_documents_repositoryId_idx" ON "repository_documents"("repositoryId");

-- CreateIndex
CREATE INDEX "repository_documents_commitSha_idx" ON "repository_documents"("commitSha");

-- CreateIndex
CREATE INDEX "repository_documents_branch_idx" ON "repository_documents"("branch");

-- CreateIndex
CREATE INDEX "repository_documents_language_idx" ON "repository_documents"("language");

-- CreateIndex
CREATE UNIQUE INDEX "repository_documents_repositoryId_path_key" ON "repository_documents"("repositoryId", "path");

-- CreateIndex
CREATE INDEX "document_chunks_documentId_idx" ON "document_chunks"("documentId");

-- CreateIndex
CREATE INDEX "document_chunks_chunkIndex_idx" ON "document_chunks"("chunkIndex");

-- AddForeignKey
ALTER TABLE "repository_documents" ADD CONSTRAINT "repository_documents_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "repositories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "repository_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Create HNSW index on document_chunks embedding column
-- HNSW (Hierarchical Navigable Small World) provides O(log N) search performance
-- This index enables fast semantic code search on 1M+ vectors
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding
ON document_chunks
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- Comment explaining the index
COMMENT ON INDEX idx_document_chunks_embedding IS
'HNSW index for fast vector similarity search.
Enables <10ms queries on 1M+ vectors.
Uses cosine distance (optimal for embeddings).';
