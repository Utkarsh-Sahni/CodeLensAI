import { Injectable, Logger } from '@nestjs/common';
import { GitHubApiService } from '../../github/github-api.service';
import { FileFilterService } from './file-filter.service';

export interface RepositoryFile {
  path: string;
  content: string;
  language: string;
  size: number;
  sha: string;
}

@Injectable()
export class FileReaderService {
  private readonly logger = new Logger(FileReaderService.name);

  constructor(
    private readonly github: GitHubApiService,
    private readonly fileFilter: FileFilterService
  ) {}

  async readRepositoryFiles(
    token: string,
    owner: string,
    repo: string,
    ref: string = 'HEAD'
  ): Promise<RepositoryFile[]> {
    this.logger.log(`[FILEREADER] Fetching repository tree for ${owner}/${repo}@${ref}`);
    this.logger.log(`[FILEREADER] Token length: ${token.length}`);

    let allFiles: any[] = [];
    try {
      allFiles = await this.github.getRepositoryTree(token, owner, repo, ref);
    } catch (error) {
      this.logger.error(`[FILEREADER] Failed to get tree: ${(error as Error).message}`);
      throw error;
    }

    this.logger.log(`[FILEREADER] Got ${allFiles.length} files from GitHub tree`);
    const filesToIngest = this.fileFilter.filterFiles(allFiles);
    this.logger.log(`[FILEREADER] After filtering: ${filesToIngest.length} files to ingest`);

    const results: RepositoryFile[] = [];
    for (const file of filesToIngest) {
      try {
        const content = await this.github.getFileContent(
          token,
          owner,
          repo,
          file.path,
          ref
        );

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
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to read ${file.path}: ${message}`);
      }
    }

    this.logger.log(`Successfully read ${results.length} files`);
    return results;
  }
}
