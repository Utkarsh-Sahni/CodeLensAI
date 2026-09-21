const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');

const ALGORITHM = 'aes-256-gcm';
const AUTH_TAG_LENGTH = 16;

async function main() {
  const prisma = new PrismaClient();

  const repo = await prisma.repository.findFirst({
    orderBy: { createdAt: 'desc' },
    include: { owner: { include: { githubAccount: true } } }
  });

  if (!repo?.owner?.githubAccount?.accessToken) {
    console.log('No token found');
    process.exit(1);
  }

  const payload = repo.owner.githubAccount.accessToken;
  const parts = payload.split(':');
  if (parts.length !== 3) {
    console.log('Malformed encrypted payload');
    process.exit(1);
  }

  const [ivB64, authTagB64, ciphertextB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const ciphertext = Buffer.from(ciphertextB64, 'base64');

  // Get encryption key from env
  const hexKey = process.env.TOKEN_ENCRYPTION_KEY;
  if (!hexKey) {
    console.log('TOKEN_ENCRYPTION_KEY not set');
    process.exit(1);
  }

  const key = Buffer.from(hexKey, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');

  console.log(`Repository ID: ${repo.id}`);
  console.log(`Full Name: ${repo.fullName}`);
  console.log(`GitHub Token: ${decrypted}`);

  await prisma.$disconnect();
}

main().catch(console.error);
