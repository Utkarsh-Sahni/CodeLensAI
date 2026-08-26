import { Module } from '@nestjs/common';
import { GitHubOAuthService } from './github-oauth.service';

@Module({
  providers: [GitHubOAuthService],
  exports: [GitHubOAuthService],
})
export class GithubModule {}
