import { Test, TestingModule } from '@nestjs/testing';
import { FileFilterService } from '../file-filter.service';
import { GitHubTreeItem } from '../../../github/github-api.service';

describe('FileFilterService', () => {
  let service: FileFilterService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [FileFilterService],
    }).compile();

    service = module.get<FileFilterService>(FileFilterService);
  });

  describe('filterFiles', () => {
    it('should skip node_modules', () => {
      const files: GitHubTreeItem[] = [
        { path: 'src/app.ts', type: 'blob', mode: '100644', sha: '123', size: 1000, url: '' },
        { path: 'node_modules/@types/node/index.d.ts', type: 'blob', mode: '100644', sha: '456', size: 50000, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].path).toBe('src/app.ts');
    });

    it('should skip .git directory', () => {
      const files: GitHubTreeItem[] = [
        { path: 'src/app.ts', type: 'blob', mode: '100644', sha: '123', size: 1000, url: '' },
        { path: '.git/config', type: 'blob', mode: '100644', sha: '456', size: 500, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].path).toBe('src/app.ts');
    });

    it('should skip unsupported file extensions', () => {
      const files: GitHubTreeItem[] = [
        { path: 'src/app.ts', type: 'blob', mode: '100644', sha: '123', size: 1000, url: '' },
        { path: 'image.png', type: 'blob', mode: '100644', sha: '456', size: 50000, url: '' },
        { path: 'binary.exe', type: 'blob', mode: '100644', sha: '789', size: 100000, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].path).toBe('src/app.ts');
    });

    it('should skip files larger than 1MB', () => {
      const files: GitHubTreeItem[] = [
        { path: 'src/app.ts', type: 'blob', mode: '100644', sha: '123', size: 1000, url: '' },
        { path: 'data.json', type: 'blob', mode: '100644', sha: '456', size: 2_000_000, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].path).toBe('src/app.ts');
    });

    it('should skip lock files and generated files', () => {
      const files: GitHubTreeItem[] = [
        { path: 'src/app.ts', type: 'blob', mode: '100644', sha: '123', size: 1000, url: '' },
        { path: 'package-lock.json', type: 'blob', mode: '100644', sha: '456', size: 100000, url: '' },
        { path: 'pnpm-lock.yaml', type: 'blob', mode: '100644', sha: '789', size: 100000, url: '' },
        { path: '.env', type: 'blob', mode: '100644', sha: 'abc', size: 500, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].path).toBe('src/app.ts');
    });

    it('should skip secret files', () => {
      const files: GitHubTreeItem[] = [
        { path: 'src/app.ts', type: 'blob', mode: '100644', sha: '123', size: 1000, url: '' },
        { path: 'private.pem', type: 'blob', mode: '100644', sha: '456', size: 2000, url: '' },
        { path: 'aws/credentials.key', type: 'blob', mode: '100644', sha: '789', size: 1000, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(1);
      expect(filtered[0].path).toBe('src/app.ts');
    });

    it('should include supported languages', () => {
      const files: GitHubTreeItem[] = [
        { path: 'main.ts', type: 'blob', mode: '100644', sha: '1', size: 1000, url: '' },
        { path: 'utils.js', type: 'blob', mode: '100644', sha: '2', size: 1000, url: '' },
        { path: 'script.py', type: 'blob', mode: '100644', sha: '3', size: 1000, url: '' },
        { path: 'app.go', type: 'blob', mode: '100644', sha: '4', size: 1000, url: '' },
        { path: 'README.md', type: 'blob', mode: '100644', sha: '5', size: 1000, url: '' },
      ];

      const filtered = service.filterFiles(files);
      expect(filtered).toHaveLength(5);
    });
  });

  describe('shouldIndex', () => {
    it('should return true for valid code files', () => {
      expect(service.shouldIndex('src/app.ts', 5000)).toBe(true);
      expect(service.shouldIndex('lib/utils.py', 10000)).toBe(true);
      expect(service.shouldIndex('README.md', 2000)).toBe(true);
    });

    it('should return false for node_modules', () => {
      expect(service.shouldIndex('node_modules/package/index.js')).toBe(false);
    });

    it('should return false for files over 1MB', () => {
      expect(service.shouldIndex('src/data.json', 1_001_000)).toBe(false);
    });

    it('should return false for unsupported extensions', () => {
      expect(service.shouldIndex('src/image.png')).toBe(false);
      expect(service.shouldIndex('src/video.mp4')).toBe(false);
    });

    it('should return false for generated files', () => {
      expect(service.shouldIndex('package-lock.json')).toBe(false);
      expect(service.shouldIndex('.env')).toBe(false);
      expect(service.shouldIndex('pnpm-lock.yaml')).toBe(false);
    });

    it('should return false for secret files', () => {
      expect(service.shouldIndex('keys/private.pem')).toBe(false);
      expect(service.shouldIndex('config/aws_credentials.key')).toBe(false);
    });
  });

  describe('detectLanguage', () => {
    const testCases = [
      ['app.ts', 'TYPESCRIPT'],
      ['component.tsx', 'TYPESCRIPT'],
      ['script.js', 'JAVASCRIPT'],
      ['module.py', 'PYTHON'],
      ['main.go', 'GO'],
      ['app.rs', 'RUST'],
      ['Main.java', 'JAVA'],
      ['config.sql', 'SQL'],
      ['README.md', 'MARKDOWN'],
      ['data.json', 'JSON'],
      ['config.yaml', 'YAML'],
      ['style.css', 'CSS'],
      ['index.html', 'HTML'],
      ['unknown.xyz', 'UNKNOWN'],
    ];

    testCases.forEach(([filePath, expectedLanguage]) => {
      it(`should detect ${expectedLanguage} for ${filePath}`, () => {
        expect(service.detectLanguage(filePath)).toBe(expectedLanguage);
      });
    });
  });
});
