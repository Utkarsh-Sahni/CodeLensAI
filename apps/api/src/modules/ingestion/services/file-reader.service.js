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
let FileReaderService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var FileReaderService = _classThis = class {
        constructor(github, fileFilter) {
            this.github = github;
            this.fileFilter = fileFilter;
            this.logger = new Logger(FileReaderService.name);
        }
        async readRepositoryFiles(token, owner, repo, ref = 'HEAD') {
            this.logger.log(`Fetching repository tree for ${owner}/${repo}`);
            const allFiles = await this.github.getRepositoryTree(token, owner, repo, ref);
            this.logger.log(`Filtering ${allFiles.length} files...`);
            const filesToIngest = this.fileFilter.filterFiles(allFiles);
            this.logger.log(`After filtering: ${filesToIngest.length} files to ingest`);
            const results = [];
            for (const file of filesToIngest) {
                try {
                    const content = await this.github.getFileContent(token, owner, repo, file.path, ref);
                    if (content === null) {
                        this.logger.debug(`Skipping deleted file: ${file.path}`);
                        continue;
                    }
                    results.push({
                        path: file.path,
                        content,
                        language: this.fileFilter.detectLanguage(file.path),
                        size: content.length,
                        sha: file.sha,
                    });
                    if (filesToIngest.length > 100) {
                        await new Promise((resolve) => setTimeout(resolve, 50));
                    }
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    this.logger.error(`Failed to read ${file.path}: ${message}`);
                }
            }
            this.logger.log(`Successfully read ${results.length} files`);
            return results;
        }
    };
    __setFunctionName(_classThis, "FileReaderService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        FileReaderService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return FileReaderService = _classThis;
})();
export { FileReaderService };
//# sourceMappingURL=file-reader.service.js.map