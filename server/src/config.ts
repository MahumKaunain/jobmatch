import dotenv from 'dotenv';

dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const isTest = process.env.NODE_ENV === 'test';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: required('MONGO_URI', isTest ? 'mongodb://unused' : undefined),
  jwtSecret: required('JWT_SECRET', isTest ? 'test-secret' : undefined),
  jwtExpiresIn: '7d',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  llm: {
    baseUrl: (process.env.LLM_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, ''),
    apiKey: process.env.LLM_API_KEY ?? '',
    model: process.env.LLM_MODEL ?? 'gpt-4o-mini',
    timeoutMs: 20000,
    maxRetries: 2,
  },
  connector: {
    enabled: process.env.CONNECTOR_ENABLED === 'true',
    cron: process.env.CONNECTOR_CRON ?? '0 */6 * * *',
    query: process.env.CONNECTOR_QUERY ?? 'software engineer',
  },
};
