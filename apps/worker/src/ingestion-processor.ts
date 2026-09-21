import { PrismaClient } from '@prisma/client';
import type { IngestionJobData } from '@codelens-ai/types';

const prisma = new PrismaClient();

export async function processIngestion(data: IngestionJobData): Promise<void> {
  const { repositoryId, repositoryFullName, defaultBranch, githubToken } = data;

  console.log(
    `Processing ingestion for ${repositoryFullName} (${defaultBranch})`
  );

  try {
    const repository = await prisma.repository.findUnique({
      where: { id: repositoryId },
    });

    if (!repository) {
      throw new Error(`Repository ${repositoryId} not found`);
    }

    // Mark as IN_PROGRESS
    await prisma.repository.update({
      where: { id: repositoryId },
      data: {
        ingestionStatus: 'IN_PROGRESS',
        ingestionStartedAt: new Date(),
        ingestionError: null,
        filesProcessed: 0,
      },
    });

    console.log(`Started ingestion for ${repositoryFullName}`);

    // Call the API's ingestion service via HTTP
    // Use API_URL from environment, fallback to localhost
    const apiUrl = process.env.API_URL ?? 'http://localhost:8080';

    console.log(`Calling API at ${apiUrl}/api/ingestion/process`);
    console.log(`API_URL env var: ${process.env.API_URL || '(not set, using default)'}`);

    const payload = {
      repositoryId,
      githubToken,
      defaultBranch,
    };
    console.log(`Payload: ${JSON.stringify(payload)}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      console.error(`Fetch timeout after 5 minutes`);
      controller.abort();
    }, 5 * 60 * 1000); // 5 minutes instead of 30 seconds

    let response: Response;
    try {
      console.log(`[FETCH] Starting request...`);
      response = await fetch(`${apiUrl}/api/ingestion/process`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      console.log(`[FETCH] Response status: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '(no body)');
        console.error(`[FETCH] Error response: ${errorText.substring(0, 500)}`);
        throw new Error(
          `API returned ${response.status} ${response.statusText}: ${errorText.substring(0, 200)}`
        );
      }
      console.log(`[FETCH] Success`);
    } catch (error) {
      clearTimeout(timeoutId);
      const errorMsg = (error as Error).message;
      console.error(`[FETCH] Failed: ${errorMsg}`);
      throw new Error(
        `Failed to call API at ${apiUrl}: ${errorMsg}`
      );
    }

    const result = (await response.json()) as {
      chunksCreated?: number;
    };
    console.log(`Ingestion completed:`, result);

    // Mark as COMPLETED
    await prisma.repository.update({
      where: { id: repositoryId },
      data: {
        ingestionStatus: 'COMPLETED',
        ingestionCompletedAt: new Date(),
        chunksCreated: result.chunksCreated ?? 0,
      },
    });

    console.log(`Completed ingestion for ${repositoryFullName}`);
  } catch (error) {
    const errorMessage = (error as Error).message;
    console.error(`Ingestion failed: ${errorMessage}`);

    // Mark as FAILED
    await prisma.repository.update({
      where: { id: repositoryId },
      data: {
        ingestionStatus: 'FAILED',
        ingestionError: errorMessage,
      },
    });

    throw error;
  } finally {
    await prisma.$disconnect();
  }
}
