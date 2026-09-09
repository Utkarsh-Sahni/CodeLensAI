-- Enable pgvector extension if not already enabled
CREATE EXTENSION IF NOT EXISTS vector;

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
