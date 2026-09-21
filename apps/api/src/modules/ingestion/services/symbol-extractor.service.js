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
let SymbolExtractorService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var SymbolExtractorService = _classThis = class {
        constructor() {
            this.logger = new Logger(SymbolExtractorService.name);
        }
        /**
         * Extracts TypeScript/JavaScript symbols from content.
         * Simple regex-based approach for MVP (not AST parsing).
         */
        extractSymbols(content, language) {
            // Only extract symbols for code files
            if (language && !['TYPESCRIPT', 'JAVASCRIPT'].includes(language)) {
                return [];
            }
            const symbols = [];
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
        findSymbolForChunk(symbols, chunkStartLine, chunkEndLine) {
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
        buildMetadata(options) {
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
        findEndLine(lines, startIndex, delimiter) {
            let depth = 0;
            let foundDelimiter = false;
            for (let i = startIndex; i < lines.length; i++) {
                const line = lines[i];
                // Count opening delimiters
                for (const char of line) {
                    if (char === delimiter) {
                        foundDelimiter = true;
                        depth++;
                    }
                    else if (char === this.getClosingDelimiter(delimiter)) {
                        depth--;
                        if (depth === 0 && foundDelimiter) {
                            return i + 1;
                        }
                    }
                }
            }
            return lines.length;
        }
        getClosingDelimiter(delimiter) {
            const pairs = {
                '{': '}',
                '[': ']',
                '(': ')',
            };
            return pairs[delimiter] || delimiter;
        }
        isInsideClass(lines, currentIndex) {
            let braceDepth = 0;
            let isInClass = false;
            for (let i = 0; i <= currentIndex; i++) {
                const line = lines[i];
                if (line.match(/^\s*(?:export\s+)?class\s+\w+/)) {
                    isInClass = true;
                    braceDepth = 0;
                }
                for (const char of line) {
                    if (char === '{')
                        braceDepth++;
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
    };
    __setFunctionName(_classThis, "SymbolExtractorService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        SymbolExtractorService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return SymbolExtractorService = _classThis;
})();
export { SymbolExtractorService };
//# sourceMappingURL=symbol-extractor.service.js.map