import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GitHubOAuthService } from '../github/github-oauth.service';
import { CryptoService } from './crypto.service';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  githubLogin: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly githubOAuth: GitHubOAuthService,
    private readonly crypto: CryptoService
  ) {}

  /**
   * Completes the OAuth handshake: exchanges the code, then upserts the User
   * and GitHubAccount. Returns the user id to put in the session.
   */
  async handleGitHubCallback(code: string): Promise<string> {
    const token = await this.githubOAuth.exchangeCodeForToken(code);
    const profile = await this.githubOAuth.fetchProfile(token.access_token);

    const email =
      profile.email ??
      (await this.githubOAuth.fetchPrimaryEmail(token.access_token));

    if (!email) {
      throw new UnauthorizedException(
        'Could not determine a verified email address from your GitHub account'
      );
    }

    const githubUserId = String(profile.id);
    const expiresAt = token.expires_in
      ? new Date(Date.now() + token.expires_in * 1000)
      : null;

    const encryptedAccessToken = this.crypto.encrypt(token.access_token);
    const encryptedRefreshToken = token.refresh_token
      ? this.crypto.encrypt(token.refresh_token)
      : null;

    const existing = await this.prisma.gitHubAccount.findUnique({
      where: { githubUserId },
      select: { userId: true },
    });

    if (existing) {
      // Returning user — refresh their stored credentials and profile.
      await this.prisma.gitHubAccount.update({
        where: { githubUserId },
        data: {
          login: profile.login,
          avatarUrl: profile.avatar_url,
          accessToken: encryptedAccessToken,
          refreshToken: encryptedRefreshToken,
          scope: token.scope,
          tokenType: token.token_type,
          expiresAt,
        },
      });

      await this.prisma.user.update({
        where: { id: existing.userId },
        data: {
          name: profile.name ?? profile.login,
          avatarUrl: profile.avatar_url,
        },
      });

      return existing.userId;
    }

    // First login — create the User and its GitHubAccount together so we never
    // leave a user row without credentials.
    const user = await this.prisma.user.create({
      data: {
        email,
        name: profile.name ?? profile.login,
        avatarUrl: profile.avatar_url,
        githubAccount: {
          create: {
            githubUserId,
            login: profile.login,
            avatarUrl: profile.avatar_url,
            accessToken: encryptedAccessToken,
            refreshToken: encryptedRefreshToken,
            scope: token.scope,
            tokenType: token.token_type,
            expiresAt,
          },
        },
      },
      select: { id: true },
    });

    return user.id;
  }

  /** Shape returned by GET /auth/me. Deliberately excludes tokens. */
  async getAuthenticatedUser(userId: string): Promise<AuthenticatedUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        githubAccount: { select: { login: true } },
      },
    });

    if (!user) return null;

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      githubLogin: user.githubAccount?.login ?? null,
    };
  }

  /** Decrypts a user's GitHub access token for server-side API calls. */
  async getGitHubAccessToken(userId: string): Promise<string | null> {
    const account = await this.prisma.gitHubAccount.findUnique({
      where: { userId },
      select: { accessToken: true },
    });
    return account ? this.crypto.decrypt(account.accessToken) : null;
  }
}
