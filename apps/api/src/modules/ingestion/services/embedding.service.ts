import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface EmbeddingResult {
  text: string;
  embedding: number[];
  tokens?: number;
}

interface VoyageEmbeddingResponse {
  data: Array<{ embedding: number[] }>;
  usage?: { total_tokens: number };
}

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private static readonly API_URL = 'https://api.voyageai.com/v1/embeddings';
  private readonly batchSize = 128; // Voyage's per-request input limit
  private readonly apiKey: string;
  private readonly model = 'voyage-code-3';
  private readonly dimensions = 1024;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('voyage.apiKey') || '';
    if (!this.apiKey) {
      this.logger.warn('VOYAGE_API_KEY not configured - embeddings will fail');
    }
  }

  /**
   * Generates a single embedding for a search query.
   * Uses input_type "query" so Voyage's asymmetric model matches it
   * against document embeddings correctly.
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const result = await this.generateEmbeddings([text], 'query');
    return result[0];
  }

  /**
   * Generates embeddings for multiple texts using the Voyage AI API.
   * Batches requests to reduce API overhead (up to 128 inputs per call).
   */
  async generateEmbeddings(
    texts: string[],
    inputType: 'document' | 'query' = 'document'
  ): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const results: number[][] = [];

    for (let i = 0; i < texts.length; i += this.batchSize) {
      const batch = texts.slice(i, Math.min(i + this.batchSize, texts.length));
      this.logger.log(
        `Processing embedding batch ${Math.floor(i / this.batchSize) + 1}/${Math.ceil(texts.length / this.batchSize)} ` +
          `(${batch.length} items)`
      );

      try {
        const batchResults = await this.callEmbeddingAPI(batch, inputType);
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
   * Calls the Voyage AI embeddings API for a batch of texts.
   */
  private async callEmbeddingAPI(
    texts: string[],
    inputType: 'document' | 'query'
  ): Promise<number[][]> {
    if (!this.apiKey) {
      throw new Error('VOYAGE_API_KEY is not configured');
    }

    const response = await fetch(EmbeddingService.API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: texts,
        model: this.model,
        input_type: inputType,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Voyage API error (${response.status}): ${body}`);
    }

    const json = (await response.json()) as VoyageEmbeddingResponse;
    return json.data.map((item) => item.embedding);
  }

  /**
   * Validates embedding dimensions.
   */
  validateEmbedding(embedding: number[]): boolean {
    if (embedding.length !== this.dimensions) {
      this.logger.warn(
        `Unexpected embedding dimension: got ${embedding.length}, expected ${this.dimensions}`
      );
      return false;
    }
    return true;
  }

  /**
   * Estimates cost of embedding generation.
   * Voyage code-3 pricing: $0.18 per 1M tokens.
   */
  estimateCost(totalTokens: number): number {
    const costPer1MTokens = 0.18;
    return (totalTokens / 1_000_000) * costPer1MTokens;
  }

  /**
   * Gets model info for logging/debugging.
   */
  getModelInfo(): { model: string; dimensions: number; batchSize: number } {
    return {
      model: this.model,
      dimensions: this.dimensions,
      batchSize: this.batchSize,
    };
  }
}
