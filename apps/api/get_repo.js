const { PrismaClient } = require('@prisma/client');

async function main() {
  const prisma = new PrismaClient();

  const repo = await prisma.repository.findFirst({
    orderBy: { createdAt: 'desc' },
    include: { owner: { include: { githubAccount: true } } }
  });

  if (repo) {
    console.log(`Repository ID: ${repo.id}`);
    console.log(`Full Name: ${repo.fullName}`);
    console.log(`Owner ID: ${repo.ownerId}`);
    if (repo.owner?.githubAccount?.accessToken) {
      const token = repo.owner.githubAccount.accessToken;
      console.log(`GitHub Token (encrypted): ${token.substring(0, 50)}...`);
    }
  } else {
    console.log('No repositories found');
  }

  await prisma.$disconnect();
}

main().catch(console.error);
