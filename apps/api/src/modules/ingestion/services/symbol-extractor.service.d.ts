import { ChunkMetadata } from './chunking.service';
export interface Symbol {
    name: string;
    type: 'function' | 'method' | 'class' | 'interface' | 'type' | 'constant' | 'unknown';
    startLine: number;
    endLine: number;
}
export declare class SymbolExtractorService {
    private readonly logger;
    /**
     * Extracts TypeScript/JavaScript symbols from content.
     * Simple regex-based approach for MVP (not AST parsing).
     */
    extractSymbols(content: string, language?: string): Symbol[];
    /**
     * Finds the symbol name that a chunk belongs to.
     * Returns symbol if chunk overlaps with it, undefined otherwise.
     */
    findSymbolForChunk(symbols: Symbol[], chunkStartLine: number, chunkEndLine: number): Symbol | undefined;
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
    }): ChunkMetadata;
    private findEndLine;
    private getClosingDelimiter;
    private isInsideClass;
}
//# sourceMappingURL=symbol-extractor.service.d.ts.map