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
import { Injectable } from '@nestjs/common';
let FileFilterService = (() => {
    let _classDecorators = [Injectable()];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    var FileFilterService = _classThis = class {
        constructor() {
            this.SKIP_DIRS = new Set([
                'node_modules',
                '.git',
                '.next',
                'dist',
                'build',
                '__pycache__',
                '.pytest_cache',
                'venv',
                '.venv',
                'target',
                'bin',
                'obj',
            ]);
            this.INCLUDE_EXTENSIONS = new Set([
                '.ts',
                '.tsx',
                '.js',
                '.jsx',
                '.mjs',
                '.py',
                '.pyi',
                '.go',
                '.rs',
                '.java',
                '.c',
                '.cc',
                '.cpp',
                '.h',
                '.hpp',
                '.cs',
                '.rb',
                '.php',
                '.sql',
                '.json',
                '.yaml',
                '.yml',
                '.xml',
                '.md',
                '.html',
                '.css',
            ]);
            this.MAX_FILE_SIZE_BYTES = 1000000;
            // Files that contain secrets and should never be indexed
            this.SECRET_FILES = new Set([
                'credentials.json',
                'credentials.yaml',
                'secrets.json',
                'secrets.yaml',
                '.aws',
                '.ssh',
            ]);
            this.SECRET_EXTENSIONS = new Set(['.pem', '.key', '.pub', '.pfx', '.p12', '.jks']);
        }
        filterFiles(files) {
            return files.filter((file) => this.shouldIndex(file.path, file.size));
        }
        shouldIndex(filePath, fileSize) {
            if (this.isInSkipDir(filePath)) {
                return false;
            }
            if (fileSize && fileSize > this.MAX_FILE_SIZE_BYTES) {
                return false;
            }
            const ext = this.getExtension(filePath);
            if (!this.INCLUDE_EXTENSIONS.has(ext)) {
                return false;
            }
            if (this.isGeneratedFile(filePath)) {
                return false;
            }
            // Skip secret files
            if (this.isSecretFile(filePath)) {
                return false;
            }
            return true;
        }
        detectLanguage(filePath) {
            const ext = this.getExtension(filePath).toLowerCase();
            const languageMap = {
                '.ts': 'TYPESCRIPT',
                '.tsx': 'TYPESCRIPT',
                '.js': 'JAVASCRIPT',
                '.jsx': 'JAVASCRIPT',
                '.mjs': 'JAVASCRIPT',
                '.py': 'PYTHON',
                '.pyi': 'PYTHON',
                '.go': 'GO',
                '.rs': 'RUST',
                '.java': 'JAVA',
                '.c': 'CPP',
                '.cc': 'CPP',
                '.cpp': 'CPP',
                '.h': 'CPP',
                '.hpp': 'CPP',
                '.cs': 'CSHARP',
                '.rb': 'RUBY',
                '.php': 'PHP',
                '.sql': 'SQL',
                '.json': 'JSON',
                '.yaml': 'YAML',
                '.yml': 'YAML',
                '.xml': 'XML',
                '.md': 'MARKDOWN',
                '.html': 'HTML',
                '.css': 'CSS',
            };
            return languageMap[ext] ?? 'UNKNOWN';
        }
        getExtension(filePath) {
            const lastDot = filePath.lastIndexOf('.');
            return lastDot === -1 ? '' : filePath.slice(lastDot);
        }
        isInSkipDir(filePath) {
            const parts = filePath.split('/');
            for (const part of parts) {
                if (this.SKIP_DIRS.has(part)) {
                    return true;
                }
            }
            return false;
        }
        isGeneratedFile(filePath) {
            const name = filePath.split('/').pop() || '';
            const generatedPatterns = [
                'package-lock.json',
                'pnpm-lock.yaml',
                'yarn.lock',
                '.gitignore',
                '.env',
                '.env.local',
                '.env.production',
                '.npmrc',
                '.yarnrc',
            ];
            return generatedPatterns.some((pattern) => name.includes(pattern));
        }
        isSecretFile(filePath) {
            const name = filePath.split('/').pop() || '';
            // Check file names
            if (this.SECRET_FILES.has(name)) {
                return true;
            }
            // Check extensions
            const ext = this.getExtension(filePath);
            if (this.SECRET_EXTENSIONS.has(ext)) {
                return true;
            }
            // Check path patterns
            if (filePath.includes('/.aws/') || filePath.includes('/.ssh/')) {
                return true;
            }
            return false;
        }
    };
    __setFunctionName(_classThis, "FileFilterService");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        FileFilterService = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return FileFilterService = _classThis;
})();
export { FileFilterService };
//# sourceMappingURL=file-filter.service.js.map