import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GitHubTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

export interface GitHubProfile {
  id: number;
  login: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
}

interface GitHubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

@Injectable()
export class GitHubOAuthService {
  constructor(private readonly config: ConfigService) {}

  /** Builds the GitHub consent URL the browser is redirected to. */
  buildAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.get<string>('github.clientId')!,
      redirect_uri: this.config.get<string>('github.callbackUrl')!,
      scope: this.config.get<string>('github.scope')!,
      state,
      allow_signup: 'true',
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  /** Exchanges the one-time code from the callback for an access token. */
  async exchangeCodeForToken(code: string): Promise<GitHubTokenResponse> {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: this.config.get<string>('github.clientId'),
        client_secret: this.config.get<string>('github.clientSecret'),
        code,
        redirect_uri: this.config.get<string>('github.callbackUrl'),
      }),
    });

    if (!response.ok) {
      throw new UnauthorizedException('Failed to exchange GitHub OAuth code');
    }

    // GitHub returns HTTP 200 with an `error` field on failure.
    const data = (await response.json()) as GitHubTokenResponse & {
      error?: string;
      error_description?: string;
    };

    if (data.error || !data.access_token) {
      throw new UnauthorizedException(
        data.error_description ?? 'GitHub denied the OAuth code exchange'
      );
    }

    return data;
  }

  async fetchProfile(accessToken: string): Promise<GitHubProfile> {
    const response = await fetch('https://api.github.com/user', {
      headers: this.apiHeaders(accessToken),
    });

    if (!response.ok) {
      throw new UnauthorizedException('Failed to fetch GitHub profile');
    }

    return (await response.json()) as GitHubProfile;
  }

  /**
   * A GitHub profile's `email` is null when the user hides it, so fall back to
   * the verified primary address from the emails endpoint.
   */
  async fetchPrimaryEmail(accessToken: string): Promise<string | null> {
    const response = await fetch('https://api.github.com/user/emails', {
      headers: this.apiHeaders(accessToken),
    });

    if (!response.ok) {
      return null;
    }

    const emails = (await response.json()) as GitHubEmail[];
    const primary = emails.find((e) => e.primary && e.verified);
    return primary?.email ?? emails.find((e) => e.verified)?.email ?? null;
  }

  private apiHeaders(accessToken: string): Record<string, string> {
    return {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'CodeLensAI',
    };
  }
}
