const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();
  
  const result = await prisma.$executeRaw`DELETE FROM document_chunks`;
  console.log(`Deleted chunks: ${result}`);
  
  const result2 = await prisma.$executeRaw`DELETE FROM repository_documents WHERE "repositoryId" = 'cmub5g2gw0001dbueoevm7rmo'`;
  console.log(`Deleted documents: ${result2}`);
  
  await prisma.$disconnect();
}

main().catch(console.error);
