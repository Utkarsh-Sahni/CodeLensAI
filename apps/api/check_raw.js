const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  try {
    // Get sample chunks with raw SQL, casting vector to string
    const result = await prisma.$queryRaw`
      SELECT 
        id,
        content,
        embedding::text as embedding_str,
        embedding IS NOT NULL as has_embedding
      FROM document_chunks 
      LIMIT 5
    `;

    console.log(`Sample chunks from raw SQL:`);
    result.forEach((row, i) => {
      console.log(`\n[${i+1}]`);
      console.log(`  ID: ${row.id.substring(0, 8)}...`);
      console.log(`  Content: "${row.content.substring(0, 40)}..."`);
      console.log(`  Has embedding: ${row.has_embedding}`);
      if (row.embedding_str) {
        console.log(`  Embedding (first 80 chars): ${row.embedding_str.substring(0, 80)}`);
      }
    });

    // Count rows with non-null embeddings
    const countResult = await prisma.$queryRaw`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN embedding IS NOT NULL THEN 1 ELSE 0 END) as with_embedding
      FROM document_chunks
    `;

    console.log(`\n\nDatabase counts:`);
    console.log(`  Total chunks: ${countResult[0].total}`);
    console.log(`  Chunks with embeddings: ${countResult[0].with_embedding}`);

  } finally {
    await prisma.$disconnect();
  }
}

main().catch(console.error);
