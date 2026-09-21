import { Injectable, Logger } from '@nestjs/common';
import { SymbolExtractorService } from './symbol-extractor.service';

export interface ChunkMetadata {
  filePath?: string;
  language?: string;
  commitSha?: string;
  symbolName?: string;
  symbolType?: 'function' | 'method' | 'class' | 'interface' | 'type' | 'constant' | 'unknown';
  repositoryId?: string;
  documentId?: string;
}

export interface Chunk {
  content: string;
  startLine: number;
  endLine: number;
  tokens?: number; // Approximate token count (~4 tokens per word)
  metadata?: ChunkMetadata; // Rich metadata for retrieval & context
}

@Injectable()
export class ChunkingService {
  private readonly logger = new Logger(ChunkingService.name);

  private readonly TARGET_CHUNK_SIZE = 500;
  private readonly OVERLAP_SIZE = 100;

  constructor(private readonly symbolExtractor: SymbolExtractorService) {}

  chunkContent(content: string, options?: { filePath?: string; language?: string; commitSha?: string; repositoryId?: string; documentId?: string }): Chunk[] {
    const lines = content.split('\n');
    const chunks: Chunk[] = [];

    // Extract symbols for metadata enrichment
    const symbols = options?.language ? this.symbolExtractor.extractSymbols(content, options.language) : [];

    let currentChunkLines: string[] = [];
    let chunkStartLine = 0;

    for (let i = 0; i < lines.length; i++) {
      currentChunkLines.push(lines[i]);
      const currentContent = currentChunkLines.join('\n');

      const isLastLine = i === lines.length - 1;
      const shouldFlush = currentContent.length >= this.TARGET_CHUNK_SIZE || isLastLine;

      // A trailing newline makes the last "line" an empty string; if that's
      // all that's left in the current chunk (e.g. it's pure carried-over
      // overlap of blank lines), there's nothing real to embed — skip it.
      if (shouldFlush && currentContent.trim().length === 0) {
        continue;
      }

      if (shouldFlush) {
        const endLine = i + 1;
        const approximateTokens = Math.ceil(currentContent.split(/\s+/).length / 0.75);
        const metadata = this.symbolExtractor.buildMetadata({
          filePath: options?.filePath || 'unknown',
          language: options?.language,
          commitSha: options?.commitSha,
          chunkStartLine: chunkStartLine + 1,
          chunkEndLine: endLine,
          symbols,
          repositoryId: options?.repositoryId,
          documentId: options?.documentId,
        });

        chunks.push({
          content: currentContent,
          startLine: chunkStartLine + 1,
          endLine,
          tokens: approximateTokens,
          metadata,
        });

        let overlapLines: string[] = [];
        let overlapSize = 0;
        for (let j = currentChunkLines.length - 1; j >= 0; j--) {
          const line = currentChunkLines[j];
          if (overlapSize + line.length <= this.OVERLAP_SIZE) {
            overlapLines.unshift(line);
            overlapSize += line.length + 1;
          } else {
            break;
          }
        }

        currentChunkLines = overlapLines;
        chunkStartLine = Math.max(0, endLine - overlapLines.length);
      }
    }

    const totalTokens = chunks.reduce((sum, chunk) => sum + (chunk.tokens ?? 0), 0);
    const avgTokensPerChunk = chunks.length > 0 ? Math.round(totalTokens / chunks.length) : 0;

    this.logger.debug(
      `Split ${lines.length} lines into ${chunks.length} chunks ` +
        `(${totalTokens} total tokens, avg ${avgTokensPerChunk} tokens/chunk, ` +
        `${Math.round(lines.length / chunks.length)} lines/chunk)`
    );

    return chunks;
  }

  countLines(content: string): number {
    return content.split('\n').length;
  }

  isBinary(content: string): boolean {
    return content.includes('\0');
  }
}
