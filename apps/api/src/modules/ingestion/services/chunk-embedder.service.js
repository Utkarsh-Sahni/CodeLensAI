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
let ChunkEmbedderService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var ChunkEmbedderService = _classThis = class {
        constructor(prisma, embedding) {
            this.prisma = prisma;
            this.embedding = embedding;
            this.logger = new Logger(ChunkEmbedderService.name);
        }
        /**
         * Generates embeddings for DocumentChunks that don't have them yet.
         * Orchestrates the full pipeline:
         * 1. Query chunks without embeddings
         * 2. Extract texts
         * 3. Generate embeddings (batched)
         * 4. Store back in database
         */
        async embedChunksForDocument(documentId) {
            this.logger.log(`Starting embedding generation for document ${documentId}`);
            // 1. Get chunks without embeddings
            const chunks = await this.prisma.documentChunk.findMany({
                where: {
                    documentId,
                    embedding: null,
                },
                select: {
                    id: true,
                    content: true,
                },
            });
            if (chunks.length === 0) {
                this.logger.debug(`No chunks to embed for document ${documentId}`);
                return { embedded: 0, skipped: 0 };
            }
            this.logger.log(`Found ${chunks.length} chunks to embed`);
            // 2. Extract texts
            const texts = chunks.map((chunk) => chunk.content);
            // 3. Generate embeddings (batched)
            let embeddings = [];
            try {
                embeddings = await this.embedding.generateEmbeddings(texts);
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                this.logger.error(`Failed to generate embeddings: ${message}`);
                throw error;
            }
            if (embeddings.length !== chunks.length) {
                this.logger.error(`Embedding count mismatch: got ${embeddings.length}, expected ${chunks.length}`);
                throw new Error('Embedding generation failed - count mismatch');
            }
            // 4. Store embeddings back to database
            let embedded = 0;
            let failed = 0;
            for (let i = 0; i < chunks.length; i++) {
                const chunk = chunks[i];
                const embedding = embeddings[i];
                try {
                    // Validate embedding dimensions
                    if (!this.embedding.validateEmbedding(embedding)) {
                        this.logger.warn(`Skipping chunk ${chunk.id} - invalid embedding dimensions`);
                        failed++;
                        continue;
                    }
                    // Store embedding in database
                    // Note: pgvector stores vectors as arrays, but we need to format them correctly
                    await this.prisma.documentChunk.update({
                        where: { id: chunk.id },
                        data: {
                            embedding: embedding, // pgvector will handle array conversion
                        },
                    });
                    embedded++;
                    if ((i + 1) % 10 === 0) {
                        this.logger.debug(`Progress: embedded ${i + 1}/${chunks.length} chunks`);
                    }
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    this.logger.error(`Failed to store embedding for chunk ${chunk.id}: ${message}`);
                    failed++;
                }
            }
            this.logger.log(`Completed embedding for document ${documentId}: ${embedded} embedded, ${failed} failed`);
            return { embedded, skipped: failed };
        }
        /**
         * Generates embeddings for all chunks in a repository.
         * Useful for batch processing after initial ingestion.
         */
        async embedRepository(repositoryId) {
            this.logger.log(`Starting embedding generation for repository ${repositoryId}`);
            // Get all documents in repository that have chunks without embeddings
            const documents = await this.prisma.repositoryDocument.findMany({
                where: {
                    repositoryId,
                },
                select: {
                    id: true,
                    path: true,
                },
            });
            if (documents.length === 0) {
                this.logger.debug(`No documents found for repository ${repositoryId}`);
                return { embedded: 0, skipped: 0, documents: 0 };
            }
            this.logger.log(`Processing ${documents.length} documents in repository`);
            let totalEmbedded = 0;
            let totalSkipped = 0;
            for (const doc of documents) {
                try {
                    const result = await this.embedChunksForDocument(doc.id);
                    totalEmbedded += result.embedded;
                    totalSkipped += result.skipped;
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    this.logger.error(`Failed to embed document ${doc.id} (${doc.path}): ${message}`);
                    // Continue with next document instead of failing entirely
                }
            }
            this.logger.log(`Completed embedding for repository ${repositoryId}: ` +
                `${totalEmbedded} embedded, ${totalSkipped} skipped across ${documents.length} documents`);
            return { embedded: totalEmbedded, skipped: totalSkipped, documents: documents.length };
        }
        /**
         * Gets embedding statistics for a document.
         */
        async getEmbeddingStats(documentId) {
            const [total, embedded] = await Promise.all([
                this.prisma.documentChunk.count({
                    where: { documentId },
                }),
                this.prisma.documentChunk.count({
                    where: {
                        documentId,
                        embedding: { not: null },
                    },
                }),
            ]);
            const pending = total - embedded;
            const percentComplete = total === 0 ? 0 : Math.round((embedded / total) * 100);
            return { total, embedded, pending, percentComplete };
        }
    };
    __setFunctionName(_classThis, "ChunkEmbedderService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        ChunkEmbedderService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return ChunkEmbedderService = _classThis;
})();
export { ChunkEmbedderService };
//# sourceMappingURL=chunk-embedder.service.js.map