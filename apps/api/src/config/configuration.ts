function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. See apps/api/.env.example.`
    );
  }
  return value;
}

export const configuration = () => ({
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '8080', 10),
  webUrl: process.env.WEB_URL ?? 'http://localhost:3000',

  // Internal API URL — used by worker and other services to call this API
  internalUrl: process.env.API_INTERNAL_URL ?? 'http://localhost:8080',

  // Publicly reachable base URL for this API, used as the webhook callback.
  // In local dev this is a tunnel URL (cloudflared/ngrok), not localhost.
  publicUrl: process.env.PUBLIC_URL ?? '',

  session: {
    // Signs the session JWT stored in the HTTP-only cookie.
    secret: required('SESSION_SECRET'),
    // 7 days, in seconds.
    maxAge: parseInt(process.env.SESSION_MAX_AGE ?? '604800', 10),
    cookieName: 'codelens_session',
  },

  github: {
    clientId: required('GITHUB_CLIENT_ID'),
    clientSecret: required('GITHUB_CLIENT_SECRET'),
    callbackUrl:
      process.env.GITHUB_CALLBACK_URL ??
      'http://localhost:8080/auth/github/callback',
    // Minimum scope to read repos and post review comments.
    scope: 'read:user user:email repo',
  },

  encryption: {
    // 32-byte hex key used to encrypt GitHub access tokens at rest.
    key: required('TOKEN_ENCRYPTION_KEY'),
  },

  redis: {
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
    // Upstash (and most managed Redis) requires TLS on a rediss:// URL, and
    // BullMQ needs maxRetriesPerRequest: null to retry indefinitely instead
    // of giving up on a connection blip.
    options: {
      maxRetriesPerRequest: null as null,
      ...((process.env.REDIS_URL ?? '').startsWith('rediss://')
        ? { tls: {} }
        : {}),
    },
  },

  voyage: {
    apiKey: process.env.VOYAGE_API_KEY ?? '',
  },
});

export type AppConfig = ReturnType<typeof configuration>;
