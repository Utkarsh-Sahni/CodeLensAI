-- HNSW index for cosine-distance similarity search (SearchService uses the `<=>` operator).
-- Prisma's schema DSL can't express index methods like `hnsw`, so this is a hand-written
-- migration kept in sync with the index created directly against the database.
CREATE INDEX IF NOT EXISTS "document_chunks_embedding_idx" ON "document_chunks" USING hnsw ("embedding" vector_cosine_ops);
