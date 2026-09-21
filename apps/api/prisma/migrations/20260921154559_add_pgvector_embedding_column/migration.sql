/*
  Warnings:

  - You are about to drop the column `embeddingJson` on the `document_chunks` table. All the data in the column will be lost.

*/
-- Enable pgvector extension (required before the vector(1024) column type can be used)
CREATE EXTENSION IF NOT EXISTS vector;

-- AlterTable
ALTER TABLE "document_chunks" DROP COLUMN "embeddingJson",
ADD COLUMN     "embedding" vector(1024);

-- HNSW index for cosine-distance similarity search (SearchService uses `<=>`)
CREATE INDEX "document_chunks_embedding_idx" ON "document_chunks" USING hnsw ("embedding" vector_cosine_ops);
