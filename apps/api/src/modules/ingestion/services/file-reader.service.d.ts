import { GitHubApiService } from '../../github/github-api.service';
import { FileFilterService } from './file-filter.service';
export interface RepositoryFile {
    path: string;
    content: string;
    language: string;
    size: number;
    sha: string;
}
export declare class FileReaderService {
    private readonly github;
    private readonly fileFilter;
    private readonly logger;
    constructor(github: GitHubApiService, fileFilter: FileFilterService);
    readRepositoryFiles(token: string, owner: string, repo: string, ref?: string): Promise<RepositoryFile[]>;
}
//# sourceMappingURL=file-reader.service.d.ts.map