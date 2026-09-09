import { Injectable } from '@nestjs/common';
import { GitHubTreeItem } from '../../github/github-api.service';

type DocumentLanguage =
  | 'TYPESCRIPT'
  | 'JAVASCRIPT'
  | 'PYTHON'
  | 'JAVA'
  | 'GO'
  | 'RUST'
  | 'CPP'
  | 'CSHARP'
  | 'RUBY'
  | 'PHP'
  | 'SQL'
  | 'MARKDOWN'
  | 'JSON'
  | 'YAML'
  | 'XML'
  | 'HTML'
  | 'CSS'
  | 'UNKNOWN';

@Injectable()
export class FileFilterService {
  private readonly SKIP_DIRS = new Set([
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

  private readonly INCLUDE_EXTENSIONS = new Set([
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

  private readonly MAX_FILE_SIZE_BYTES = 1_000_000;

  // Files that contain secrets and should never be indexed
  private readonly SECRET_FILES = new Set([
    'credentials.json',
    'credentials.yaml',
    'secrets.json',
    'secrets.yaml',
    '.aws',
    '.ssh',
  ]);

  private readonly SECRET_EXTENSIONS = new Set(['.pem', '.key', '.pub', '.pfx', '.p12', '.jks']);

  filterFiles(files: GitHubTreeItem[]): GitHubTreeItem[] {
    return files.filter((file) => this.shouldIndex(file.path, file.size));
  }

  shouldIndex(filePath: string, fileSize?: number): boolean {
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

  detectLanguage(filePath: string): DocumentLanguage {
    const ext = this.getExtension(filePath).toLowerCase();

    const languageMap: Record<string, DocumentLanguage> = {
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

  private getExtension(filePath: string): string {
    const lastDot = filePath.lastIndexOf('.');
    return lastDot === -1 ? '' : filePath.slice(lastDot);
  }

  private isInSkipDir(filePath: string): boolean {
    const parts = filePath.split('/');
    for (const part of parts) {
      if (this.SKIP_DIRS.has(part)) {
        return true;
      }
    }
    return false;
  }

  private isGeneratedFile(filePath: string): boolean {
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

  private isSecretFile(filePath: string): boolean {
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
}