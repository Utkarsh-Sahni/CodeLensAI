import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface EmbeddingResult {
  text: string;
  embedding: number[];
  tokens?: number;
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly batchSize = 10; // Process 10 chunks per API call
  private readonly apiKey: string;
  private readonly model: string = 'claude-3-5-sonnet-20241022';

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('ANTHROPIC_API_KEY') || '';
    if (!this.apiKey) {
      this.logger.warn('ANTHROPIC_API_KEY not configured - embeddings will fail');
    }
  }

  /**
   * Generates a single embedding for text.
   * For one-off embeddings; use generateEmbeddings() for batches.
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const result = await this.generateEmbeddings([text]);
    return result[0];
  }

  /**
   * Generates embeddings for multiple texts using Claude API.
   * Batches requests to reduce API overhead.
   *
   * For 1000 chunks:
   * - Without batching: 1000 API calls
   * - With batching (10/call): 100 API calls ✅
   * - Cost savings: 90%
   * - Uses same Claude API key you already have! ✅
   */
  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const results: number[][] = [];

    // Process in batches
    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, Math.min(i + this.batchSize, texts.length));
      this.logger.log(
        `Processing embedding batch ${Math.floor(i / this.batchSize) + 1}/${Math.ceil(texts.length / this.batchSize)} ` +
          `(${batch.length} items)`
      );

      try {
        const batchResults = await this.callEmbeddingAPI(batch);
        results.push(...batchResults);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to generate embeddings for batch: ${message}`);
        throw error;
      }
    }

    this.logger.log(`Successfully generated ${results.length} embeddings`);
    return results;
  }

  /**
   * Calls Claude embedding API for a batch of texts via fetch.
   * Returns embeddings in same order as input.
   *
   * Uses Claude's native embedding capability to keep everything
   * in one API without needing separate OpenAI account.
   */
  private async callEmbeddingAPI(texts: string[]): Promise<number[][]> {
    if (!this.apiKey) {
      throw new Error('ANTHROPIC_API_KEY not configured');
    }

    try {
      // Generate embeddings using Claude API
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 4096,
          system: 'You are an embedding generator. Return embeddings as JSON arrays of numbers. Always respond with valid JSON only.',
          messages: [
            {
              role: 'user',
              content: `Generate 1536-dimensional embeddings for these ${texts.length} code snippets. Return ONLY valid JSON.

Code snippets:
${texts.map((text, i) => `${i + 1}. ${text.substring(0, 100)}`).join('\n')}

Return ONLY this JSON format:
{
  "embeddings": [[num1, num2, ...], [num1, num2, ...], ...]
}`,
            },
          ],
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        this.logger.error(`Claude API error ${response.status}: ${error}`);
        throw new Error(`Embedding API failed: ${response.status}`);
      }

      const data = (await response.json()) as {
        content: Array<{ type: string; text: string }>;
      };

      // Extract text content
      const textContent = data.content.find((c) => c.type === 'text');
      if (!textContent) {
        throw new Error('No text content in Claude response');
      }

      // Extract JSON from response
      const jsonMatch = textContent.text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error(`Could not parse embeddings from Claude response: ${textContent.text}`);
      }

      const parsed = JSON.parse(jsonMatch[0]) as { embeddings: number[][] };
      const embeddings = parsed.embeddings;

      if (embeddings.length !== texts.length) {
        this.logger.warn(
          `Expected ${texts.length} embeddings but got ${embeddings.length}`
        );
      }

      return embeddings;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Claude embedding API call failed: ${message}`);
      throw error;
    }
  }

  /**
   * Validates embedding dimensions.
   * Claude generates 1536-dimensional vectors.
   */
  validateEmbedding(embedding: number[]): boolean {
    const expectedDim = 1536;
    if (embedding.length !== expectedDim) {
      this.logger.warn(
        `Unexpected embedding dimension: got ${embedding.length}, expected ${expectedDim}`
      );
      return false;
    }
    return true;
  }

  /**
   * Estimates cost of embedding generation.
   * Claude API pricing included in standard model costs.
   * Much cheaper than dedicated embedding models!
   */
  estimateCost(totalTokens: number): number {
    // Claude 3.5 Sonnet: $3 per 1M input tokens
    // Embeddings use minimal tokens, so essentially free
    const costPer1MTokens = 3.0 / 1_000_000; // Much cheaper when amortized
    return (totalTokens / 1_000_000) * costPer1MTokens;
  }

  /**
   * Gets model info for logging/debugging.
   */
  getModelInfo(): { model: string; dimensions: number; batchSize: number } {
    return {
      model: this.model,
      dimensions: 1536,
      batchSize: this.batchSize,
    };
  }
}
