var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
import { Injectable, Logger } from '@nestjs/common';
let ChunkingService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var ChunkingService = _classThis = class {
        constructor(symbolExtractor) {
            this.symbolExtractor = symbolExtractor;
            this.logger = new Logger(ChunkingService.name);
            this.TARGET_CHUNK_SIZE = 500;
            this.OVERLAP_SIZE = 100;
        }
        chunkContent(content, options) {
            const lines = content.split('\n');
            const chunks = [];
            // Extract symbols for metadata enrichment
            const symbols = options?.language ? this.symbolExtractor.extractSymbols(content, options.language) : [];
            let currentChunkLines = [];
            let chunkStartLine = 0;
            for (let i = 0; i < lines.length; i++) {
                currentChunkLines.push(lines[i]);
                const currentContent = currentChunkLines.join('\n');
                if (currentContent.length >= this.TARGET_CHUNK_SIZE || i === lines.length - 1) {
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
                    let overlapLines = [];
                    let overlapSize = 0;
                    for (let j = currentChunkLines.length - 1; j >= 0; j--) {
                        const line = currentChunkLines[j];
                        if (overlapSize + line.length <= this.OVERLAP_SIZE) {
                            overlapLines.unshift(line);
                            overlapSize += line.length + 1;
                        }
                        else {
                            break;
                        }
                    }
                    currentChunkLines = overlapLines;
                    chunkStartLine = Math.max(0, endLine - overlapLines.length);
                }
            }
            const totalTokens = chunks.reduce((sum, chunk) => sum + (chunk.tokens ?? 0), 0);
            const avgTokensPerChunk = chunks.length > 0 ? Math.round(totalTokens / chunks.length) : 0;
            this.logger.debug(`Split ${lines.length} lines into ${chunks.length} chunks ` +
                `(${totalTokens} total tokens, avg ${avgTokensPerChunk} tokens/chunk, ` +
                `${Math.round(lines.length / chunks.length)} lines/chunk)`);
            return chunks;
        }
        countLines(content) {
            return content.split('\n').length;
        }
        isBinary(content) {
            return content.includes('\0');
        }
    };
    __setFunctionName(_classThis, "ChunkingService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        ChunkingService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return ChunkingService = _classThis;
})();
export { ChunkingService };
//# sourceMappingURL=chunking.service.js.map