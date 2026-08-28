import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CryptoService } from './crypto.service';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';
import { GithubModule } from '../github/github.module';

@Module({
  imports: [
    GithubModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('session.secret'),
        signOptions: { expiresIn: config.get<number>('session.maxAge') },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, SessionService, SessionGuard, CryptoService],
  exports: [AuthService, SessionService, SessionGuard, CryptoService],
})
export class AuthModule {}
