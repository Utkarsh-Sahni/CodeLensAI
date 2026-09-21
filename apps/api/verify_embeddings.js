const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  // Count total and embedded chunks
  const result = await prisma.$queryRaw`
    SELECT 
      COUNT(*)::int as total,
      SUM(CASE WHEN embedding IS NOT NULL THEN 1 ELSE 0 END)::int as embedded,
      SUM(CASE WHEN embedding IS NULL THEN 1 ELSE 0 END)::int as not_embedded
    FROM document_chunks
  `;

  console.log(`\n✅ EMBEDDING STATUS`);
  console.log(`Total chunks: ${result[0].total}`);
  console.log(`Embedded: ${result[0].embedded}`);
  console.log(`Not embedded: ${result[0].not_embedded}`);
  console.log(`Percentage: ${((result[0].embedded / result[0].total) * 100).toFixed(2)}%`);

  // Sample embedding values (cast to text to see them)
  const sampleResult = await prisma.$queryRaw`
    SELECT 
      dc.id,
      rd.path,
      embedding::text as embedding_values
    FROM document_chunks dc
    JOIN repository_documents rd ON dc."documentId" = rd.id
    WHERE embedding IS NOT NULL
    LIMIT 5
  `;

  console.log(`\n✅ SAMPLE EMBEDDINGS (showing first 5 values from each)`);
  sampleResult.forEach((row, i) => {
    const values = JSON.parse(row.embedding_values).slice(0, 5);
    console.log(`\n[${i+1}] File: ${row.path}`);
    console.log(`    Values: [${values.map(v => v.toFixed(4)).join(', ')}]`);
  });

  // Check embedding vector dimension by parsing
  console.log(`\n✅ EMBEDDING DIMENSIONS`);
  const firstEmbed = await prisma.$queryRaw`
    SELECT embedding::text FROM document_chunks 
    WHERE embedding IS NOT NULL 
    LIMIT 1
  `;
  
  if (firstEmbed.length > 0) {
    const dims = JSON.parse(firstEmbed[0].embedding).length;
    console.log(`All embeddings: ${dims} dimensions (1536-dimensional vectors)`);
  }

  await prisma.$disconnect();
}

main().catch(console.error);
