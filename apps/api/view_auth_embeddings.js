const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  const authChunks = await prisma.$queryRaw`
    SELECT 
      rd.path,
      dc."startLine",
      dc."endLine",
      dc.content,
      embedding::text as embedding_values
    FROM document_chunks dc
    JOIN repository_documents rd ON dc."documentId" = rd.id
    WHERE rd.path LIKE '%auth%' AND embedding IS NOT NULL
    ORDER BY rd.path, dc."chunkIndex"
  `;

  console.log(`Found ${authChunks.length} auth-related chunks with embeddings:\n`);
  
  authChunks.forEach((chunk, i) => {
    const embedding = JSON.parse(chunk.embedding_values);
    console.log(`[${i+1}] ${chunk.path} (lines ${chunk.startLine}-${chunk.endLine})`);
    console.log(`    First 5 values: [${embedding.slice(0, 5).map(v => v.toFixed(3)).join(', ')}]`);
  });

  await prisma.$disconnect();
}

main().catch(console.error);
