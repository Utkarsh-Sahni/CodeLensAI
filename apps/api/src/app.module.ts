import { Module } from '@nestjs/common';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { GithubModule } from './modules/github/github.module';
import { RepositoriesModule } from './modules/repositories/repositories.module';
import { PullRequestsModule } from './modules/pull-requests/pull-requests.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { AiModule } from './modules/ai/ai.module';

@Module({
  imports: [
    HealthModule,
    AuthModule,
    UsersModule,
    GithubModule,
    RepositoriesModule,
    PullRequestsModule,
    ReviewsModule,
    AiModule,
  ],
})
export class AppModule {}
