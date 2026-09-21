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
    tokens?: number;
    metadata?: ChunkMetadata;
}
export declare class ChunkingService {
    private readonly symbolExtractor;
    private readonly logger;
    private readonly TARGET_CHUNK_SIZE;
    private readonly OVERLAP_SIZE;
    constructor(symbolExtractor: SymbolExtractorService);
    chunkContent(content: string, options?: {
        filePath?: string;
        language?: string;
        commitSha?: string;
        repositoryId?: string;
        documentId?: string;
    }): Chunk[];
    countLines(content: string): number;
    isBinary(content: string): boolean;
}
//# sourceMappingURL=chunking.service.d.ts.map