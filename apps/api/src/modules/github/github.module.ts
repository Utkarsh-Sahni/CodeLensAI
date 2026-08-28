import { Module } from '@nestjs/common';
import { GitHubApiService } from './github-api.service';
import { GitHubOAuthService } from './github-oauth.service';

@Module({
  providers: [GitHubOAuthService, GitHubApiService],
  exports: [GitHubOAuthService, GitHubApiService],
})
export class GithubModule {}
