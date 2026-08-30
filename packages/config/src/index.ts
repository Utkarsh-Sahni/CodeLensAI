export const config = {
  database: {
    url: process.env.DATABASE_URL || 'postgresql://codelens:codelens_dev@localhost:5432/codelens_ai',
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  api: {
    port: parseInt(process.env.API_PORT || '8080', 10),
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY,
  },
};
