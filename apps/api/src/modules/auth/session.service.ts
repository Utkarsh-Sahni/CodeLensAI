import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';

export interface SessionPayload {
  sub: string; // User id
}

@Injectable()
export class SessionService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService
  ) {}

  get cookieName(): string {
    return this.config.get<string>('session.cookieName')!;
  }

  private cookieOptions(): CookieOptions {
    const isProd = this.config.get<string>('nodeEnv') === 'production';
    return {
      // Not readable from JavaScript — the token never reaches frontend state.
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: this.config.get<number>('session.maxAge')! * 1000,
    };
  }

  async issue(res: Response, userId: string): Promise<void> {
    const token = await this.jwt.signAsync({ sub: userId } satisfies SessionPayload);
    res.cookie(this.cookieName, token, this.cookieOptions());
  }

  async verify(token: string): Promise<SessionPayload | null> {
    try {
      return await this.jwt.verifyAsync<SessionPayload>(token);
    } catch {
      return null;
    }
  }

  clear(res: Response): void {
    // maxAge must be omitted when clearing, or the browser keeps the cookie.
    const { maxAge: _maxAge, ...options } = this.cookieOptions();
    res.clearCookie(this.cookieName, options);
  }
}
