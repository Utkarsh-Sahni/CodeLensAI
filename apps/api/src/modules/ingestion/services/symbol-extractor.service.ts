import { Injectable, Logger } from '@nestjs/common';
import { ChunkMetadata } from './chunking.service';

export interface Symbol {
  name: string;
  type: 'function' | 'method' | 'class' | 'interface' | 'type' | 'constant' | 'unknown';
  startLine: number;
  endLine: number;
}

@Injectable()
export class SymbolExtractorService {
  private readonly logger = new Logger(SymbolExtractorService.name);

  /**
   * Extracts TypeScript/JavaScript symbols from content.
   * Simple regex-based approach for MVP (not AST parsing).
   */
  extractSymbols(content: string, language?: string): Symbol[] {
    // Only extract symbols for code files
    if (language && !['TYPESCRIPT', 'JAVASCRIPT'].includes(language)) {
      return [];
    }

    const symbols: Symbol[] = [];
    const lines = content.split('\n');

    // Pattern matching for TypeScript/JavaScript
    const classPattern = /^\s*(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/;
    const functionPattern = /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)/;
    const methodPattern = /^\s*(?:public|private|protected)?\s*(?:async\s+)?(\w+)\s*\(/;
    const interfacePattern = /^\s*(?:export\s+)?interface\s+(\w+)/;
    const typePattern = /^\s*(?:export\s+)?type\s+(\w+)\s*=/;
    const constPattern = /^\s*(?:export\s+)?const\s+(\w+)\s*=/;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;

      // Check class
      const classMatch = line.match(classPattern);
      if (classMatch) {
        symbols.push({
          name: classMatch[1],
          type: 'class',
          startLine: lineNum,
          endLine: this.findEndLine(lines, i, '{'),
        });
      }

      // Check function
      const funcMatch = line.match(functionPattern);
      if (funcMatch) {
        symbols.push({
          name: funcMatch[1],
          type: 'function',
          startLine: lineNum,
          endLine: this.findEndLine(lines, i, '{'),
        });
      }

      // Check method (within class context)
      if (this.isInsideClass(lines, i)) {
        const methodMatch = line.match(methodPattern);
        if (methodMatch && !line.includes('constructor')) {
          symbols.push({
            name: methodMatch[1],
            type: 'method',
            startLine: lineNum,
            endLine: this.findEndLine(lines, i, '{'),
          });
        }
      }

      // Check interface
      const interfaceMatch = line.match(interfacePattern);
      if (interfaceMatch) {
        symbols.push({
          name: interfaceMatch[1],
          type: 'interface',
          startLine: lineNum,
          endLine: this.findEndLine(lines, i, '}'),
        });
      }

      // Check type
      const typeMatch = line.match(typePattern);
      if (typeMatch) {
        symbols.push({
          name: typeMatch[1],
          type: 'type',
          startLine: lineNum,
          endLine: lineNum,
        });
      }

      // Check const
      const constMatch = line.match(constPattern);
      if (constMatch && line.includes('=>')) {
        symbols.push({
          name: constMatch[1],
          type: 'constant',
          startLine: lineNum,
          endLine: this.findEndLine(lines, i, ';'),
        });
      }
    }

    return symbols;
  }

  /**
   * Finds the symbol name that a chunk belongs to.
   * Returns symbol if chunk overlaps with it, undefined otherwise.
   */
  findSymbolForChunk(
    symbols: Symbol[],
    chunkStartLine: number,
    chunkEndLine: number
  ): Symbol | undefined {
    // Find symbol that contains the chunk
    for (const symbol of symbols) {
      if (chunkStartLine >= symbol.startLine && chunkEndLine <= symbol.endLine) {
        return symbol;
      }
    }
    return undefined;
  }

  /**
   * Builds metadata for a chunk based on file context.
   */
  buildMetadata(options: {
    filePath: string;
    language?: string;
    commitSha?: string;
    chunkStartLine: number;
    chunkEndLine: number;
    symbols?: Symbol[];
    repositoryId?: string;
    documentId?: string;
  }): ChunkMetadata {
    const symbol = options.symbols
      ? this.findSymbolForChunk(options.symbols, options.chunkStartLine, options.chunkEndLine)
      : undefined;

    return {
      filePath: options.filePath,
      language: options.language,
      commitSha: options.commitSha,
      symbolName: symbol?.name,
      symbolType: symbol?.type || 'unknown',
      repositoryId: options.repositoryId,
      documentId: options.documentId,
    };
  }

  private findEndLine(lines: string[], startIndex: number, delimiter: string): number {
    let depth = 0;
    let foundDelimiter = false;

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];

      // Count opening delimiters
      for (const char of line) {
        if (char === delimiter) {
          foundDelimiter = true;
          depth++;
        } else if (char === this.getClosingDelimiter(delimiter)) {
          depth--;
          if (depth === 0 && foundDelimiter) {
            return i + 1;
          }
        }
      }
    }

    return lines.length;
  }

  private getClosingDelimiter(delimiter: string): string {
    const pairs: Record<string, string> = {
      '{': '}',
      '[': ']',
      '(': ')',
    };
    return pairs[delimiter] || delimiter;
  }

  private isInsideClass(lines: string[], currentIndex: number): boolean {
    let braceDepth = 0;
    let isInClass = false;

    for (let i = 0; i <= currentIndex; i++) {
      const line = lines[i];

      if (line.match(/^\s*(?:export\s+)?class\s+\w+/)) {
        isInClass = true;
        braceDepth = 0;
      }

      for (const char of line) {
        if (char === '{') braceDepth++;
        if (char === '}') {
          braceDepth--;
          if (braceDepth === 0 && isInClass) {
            isInClass = false;
          }
        }
      }
    }

    return isInClass && braceDepth > 0;
  }
}
