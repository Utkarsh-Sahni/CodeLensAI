import { GitHubTreeItem } from '../../github/github-api.service';
type DocumentLanguage = 'TYPESCRIPT' | 'JAVASCRIPT' | 'PYTHON' | 'JAVA' | 'GO' | 'RUST' | 'CPP' | 'CSHARP' | 'RUBY' | 'PHP' | 'SQL' | 'MARKDOWN' | 'JSON' | 'YAML' | 'XML' | 'HTML' | 'CSS' | 'UNKNOWN';
export declare class FileFilterService {
    private readonly SKIP_DIRS;
    private readonly INCLUDE_EXTENSIONS;
    private readonly MAX_FILE_SIZE_BYTES;
    private readonly SECRET_FILES;
    private readonly SECRET_EXTENSIONS;
    filterFiles(files: GitHubTreeItem[]): GitHubTreeItem[];
    shouldIndex(filePath: string, fileSize?: number): boolean;
    detectLanguage(filePath: string): DocumentLanguage;
    private getExtension;
    private isInSkipDir;
    private isGeneratedFile;
    private isSecretFile;
}
export {};
//# sourceMappingURL=file-filter.service.d.ts.map