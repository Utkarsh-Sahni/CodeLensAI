const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  // Count all chunks
  const totalChunks = await prisma.documentChunk.count();
  console.log(`Total chunks in DB: ${totalChunks}`);

  // Get sample chunks to inspect
  const samples = await prisma.documentChunk.findMany({ take: 3 });
  
  console.log(`\nSample chunks:`);
  samples.forEach((chunk, i) => {
    console.log(`\n[${i+1}]`);
    console.log(`  ID: ${chunk.id.substring(0, 8)}...`);
    console.log(`  Content: "${chunk.content.substring(0, 50)}..."`);
    console.log(`  Embedding value: ${typeof chunk.embedding}`);
    console.log(`  Embedding is null: ${chunk.embedding === null}`);
    if (chunk.embedding) {
      console.log(`  Embedding type: ${Array.isArray(chunk.embedding) ? 'array' : typeof chunk.embedding}`);
      if (Array.isArray(chunk.embedding)) {
        console.log(`  Embedding length: ${chunk.embedding.length}`);
        console.log(`  First 5 values: [${chunk.embedding.slice(0, 5).join(', ')}]`);
      }
    }
  });

  await prisma.$disconnect();
}

main().catch(console.error);
