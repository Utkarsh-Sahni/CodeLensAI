import {
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CurrentUserId } from './current-user.decorator';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';
import { GitHubOAuthService } from '../github/github-oauth.service';

const STATE_COOKIE = 'codelens_oauth_state';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly githubOAuth: GitHubOAuthService,
    private readonly session: SessionService,
    private readonly config: ConfigService
  ) {}

  /** Kicks off the OAuth flow by redirecting to GitHub's consent screen. */
  @Get('github')
  startGitHubAuth(@Res() res: Response): void {
    const state = randomBytes(32).toString('hex');
    const isProd = this.config.get<string>('nodeEnv') === 'production';

    // The state is echoed back by GitHub; comparing it proves the callback
    // was initiated by this browser and not forged by a third party.
    res.cookie(STATE_COOKIE, state, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60 * 1000,
    });

    res.redirect(this.githubOAuth.buildAuthorizeUrl(state));
  }

  @Get('github/callback')
  async gitHubCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const webUrl = this.config.get<string>('webUrl')!;
    const expectedState = req.cookies?.[STATE_COOKIE] as string | undefined;

    // Clear the state cookie regardless of outcome — it is single-use.
    res.clearCookie(STATE_COOKIE, { path: '/' });

    // The user clicked "Cancel" on GitHub's consent screen.
    if (error) {
      res.redirect(`${webUrl}/login?error=access_denied`);
      return;
    }

    if (!code || !state || !expectedState || !safeEquals(state, expectedState)) {
      res.redirect(`${webUrl}/login?error=invalid_state`);
      return;
    }

    try {
      const userId = await this.authService.handleGitHubCallback(code);
      await this.session.issue(res, userId);
      res.redirect(`${webUrl}/dashboard`);
    } catch {
      res.redirect(`${webUrl}/login?error=auth_failed`);
    }
  }

  @Get('me')
  @UseGuards(SessionGuard)
  async me(@CurrentUserId() userId: string) {
    const user = await this.authService.getAuthenticatedUser(userId);
    if (!user) {
      // Session is validly signed but the user row is gone.
      throw new UnauthorizedException('User no longer exists');
    }
    return user;
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    this.session.clear(res);
    return { success: true };
  }
}

/** Constant-time string comparison, resistant to timing attacks. */
function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
