const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  console.log(`\n${'='.repeat(80)}`);
  console.log(`📊 VIEWING EMBEDDINGS FROM DATABASE`);
  console.log(`${'='.repeat(80)}\n`);

  // Get sample embeddings with file paths
  const samples = await prisma.$queryRaw`
    SELECT 
      dc.id,
      rd.path,
      rd.language,
      dc."startLine",
      dc."endLine",
      dc.content,
      embedding::text as embedding_values
    FROM document_chunks dc
    JOIN repository_documents rd ON dc."documentId" = rd.id
    WHERE embedding IS NOT NULL
    ORDER BY rd.path, dc."chunkIndex"
    LIMIT 5
  `;

  console.log(`Found ${samples.length} chunks with embeddings:\n`);

  samples.forEach((chunk, i) => {
    console.log(`[${i + 1}] FILE: ${chunk.path}`);
    console.log(`    Language: ${chunk.language}`);
    console.log(`    Lines: ${chunk.startLine}-${chunk.endLine}`);
    console.log(`    Content preview: "${chunk.content.substring(0, 60)}..."`);
    
    const embedding = JSON.parse(chunk.embedding_values);
    console.log(`    Embedding ID: ${chunk.id.substring(0, 8)}...`);
    console.log(`    Dimension: ${embedding.length}D`);
    console.log(`    First 10 values: [${embedding.slice(0, 10).map(v => v.toFixed(4)).join(', ')}]`);
    console.log(`    Last 5 values: [${embedding.slice(-5).map(v => v.toFixed(4)).join(', ')}]`);
    console.log();
  });

  // Show statistics
  const stats = await prisma.$queryRaw`
    SELECT 
      COUNT(*)::int as total_chunks,
      COUNT(CASE WHEN embedding IS NOT NULL THEN 1 END)::int as embedded,
      MIN(embedding::text) as min_vector,
      MAX(embedding::text) as max_vector
    FROM document_chunks
  `;

  console.log(`${'='.repeat(80)}`);
  console.log(`STATISTICS`);
  console.log(`${'='.repeat(80)}`);
  console.log(`Total chunks: ${stats[0].total_chunks}`);
  console.log(`Chunks with embeddings: ${stats[0].embedded}`);
  console.log(`Embedding coverage: ${((stats[0].embedded / stats[0].total_chunks) * 100).toFixed(2)}%`);
  console.log(`${'='.repeat(80)}\n`);

  await prisma.$disconnect();
}

main().catch(console.error);
