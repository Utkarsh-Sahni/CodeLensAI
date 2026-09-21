const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  // Check a specific file
  const authFile = await prisma.repositoryDocument.findFirst({
    where: { path: { contains: 'auth/session.guard' } },
    include: { chunks: true }
  });

  if (authFile) {
    console.log(`File: ${authFile.path}`);
    console.log(`Chunks: ${authFile.chunks.length}`);
    authFile.chunks.forEach((chunk, i) => {
      console.log(`  [${i+1}] Lines ${chunk.startLine}-${chunk.endLine}: ${chunk.content.substring(0, 50)}...`);
    });
  }

  await prisma.$disconnect();
}

main().catch(console.error);
