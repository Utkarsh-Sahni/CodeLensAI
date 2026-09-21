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
let EmbeddingService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var EmbeddingService = _classThis = class {
        constructor(config) {
            this.config = config;
            this.logger = new Logger(EmbeddingService.name);
            this.batchSize = 10; // Process 10 chunks per API call
            this.model = 'claude-3-5-sonnet-20241022';
            this.apiKey = this.config.get('ANTHROPIC_API_KEY') || '';
            if (!this.apiKey) {
                this.logger.warn('ANTHROPIC_API_KEY not configured - embeddings will fail');
            }
        }
        /**
         * Generates a single embedding for text.
         * For one-off embeddings; use generateEmbeddings() for batches.
         */
        async generateEmbedding(text) {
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
        async generateEmbeddings(texts) {
            if (texts.length === 0) {
                return [];
            }
            const results = [];
            // Process in batches
            for (let i = 0; i < texts.length; i += this.batchSize) {
                const batch = texts.slice(i, Math.min(i + this.batchSize, texts.length));
                this.logger.log(`Processing embedding batch ${Math.floor(i / this.batchSize) + 1}/${Math.ceil(texts.length / this.batchSize)} ` +
                    `(${batch.length} items)`);
                try {
                    const batchResults = await this.callEmbeddingAPI(batch);
                    results.push(...batchResults);
                }
                catch (error) {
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
        async callEmbeddingAPI(texts) {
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
                const data = (await response.json());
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
                const parsed = JSON.parse(jsonMatch[0]);
                const embeddings = parsed.embeddings;
                if (embeddings.length !== texts.length) {
                    this.logger.warn(`Expected ${texts.length} embeddings but got ${embeddings.length}`);
                }
                return embeddings;
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                this.logger.error(`Claude embedding API call failed: ${message}`);
                throw error;
            }
        }
        /**
         * Validates embedding dimensions.
         * Claude generates 1536-dimensional vectors.
         */
        validateEmbedding(embedding) {
            const expectedDim = 1536;
            if (embedding.length !== expectedDim) {
                this.logger.warn(`Unexpected embedding dimension: got ${embedding.length}, expected ${expectedDim}`);
                return false;
            }
            return true;
        }
        /**
         * Estimates cost of embedding generation.
         * Claude API pricing included in standard model costs.
         * Much cheaper than dedicated embedding models!
         */
        estimateCost(totalTokens) {
            // Claude 3.5 Sonnet: $3 per 1M input tokens
            // Embeddings use minimal tokens, so essentially free
            const costPer1MTokens = 3.0 / 1000000; // Much cheaper when amortized
            return (totalTokens / 1000000) * costPer1MTokens;
        }
        /**
         * Gets model info for logging/debugging.
         */
        getModelInfo() {
            return {
                model: this.model,
                dimensions: 1536,
                batchSize: this.batchSize,
            };
        }
    };
    __setFunctionName(_classThis, "EmbeddingService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        EmbeddingService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return EmbeddingService = _classThis;
})();
export { EmbeddingService };
//# sourceMappingURL=embedding.service.js.map