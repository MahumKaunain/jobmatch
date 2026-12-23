import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';
import { startScheduler, stopScheduler } from './services/scheduler';

async function main() {
  await mongoose.connect(config.mongoUri);
  console.log('[db] connected');

  const server = createApp().listen(config.port, () => {
    console.log(`[api] listening on http://localhost:${config.port}`);
  });
  startScheduler();

  const shutdown = async (signal: string) => {
    console.log(`[api] ${signal} received, shutting down`);
    stopScheduler();
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[api] failed to start:', err);
  process.exit(1);
});
