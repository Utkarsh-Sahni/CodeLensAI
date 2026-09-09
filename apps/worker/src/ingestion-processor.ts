import { PrismaClient } from '@prisma/client';
import type { IngestionJobData } from '@codelens-ai/types';

const prisma = new PrismaClient();

export async function processIngestion(data: IngestionJobData): Promise<void> {
  console.log(
    `Processing ingestion for ${data.repositoryFullName} (${data.defaultBranch})`
  );

  try {
    // Import the ingestion service at runtime to avoid circular dependencies
    const { IngestionService } = await import(
      '../../../apps/api/src/modules/ingestion/ingestion.service.js'
    );

    // This is a simplified approach - in production you'd want to properly
    // instantiate the service with all its dependencies.
    // For now, we're calling the underlying methods directly.

    const repository = await prisma.repository.findUnique({
      where: { id: data.repositoryId },
    });

    if (!repository) {
      throw new Error(`Repository ${data.repositoryId} not found`);
    }

    // Mark as IN_PROGRESS
    await prisma.repository.update({
      where: { id: data.repositoryId },
      data: {
        ingestionStartedAt: new Date(),
        ingestionError: null,
      },
    });

    console.log(`Started ingestion for ${data.repositoryFullName}`);

    // TODO: Call the actual ingestion service here
    // For now, this is a placeholder. The actual implementation should:
    // 1. Fetch files from GitHub
    // 2. Filter with security pipeline
    // 3. Chunk files with SHA detection
    // 4. Extract symbols
    // 5. Generate embeddings
    // 6. Store in database

    // Mark as COMPLETED
    await prisma.repository.update({
      where: { id: data.repositoryId },
      data: {
        ingestionCompletedAt: new Date(),
      },
    });

    console.log(`Completed ingestion for ${data.repositoryFullName}`);
  } catch (error) {
    const errorMessage = (error as Error).message;
    console.error(`Ingestion failed: ${errorMessage}`);

    // Mark as FAILED
    await prisma.repository.update({
      where: { id: data.repositoryId },
      data: {
        ingestionError: errorMessage,
      },
    });

    throw error;
  } finally {
    await prisma.$disconnect();
  }
}
