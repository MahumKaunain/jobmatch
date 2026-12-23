import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { config } from './config';
import authRoutes from './routes/auth';
import profileRoutes from './routes/profile';
import applicationRoutes from './routes/applications';
import jobRoutes from './routes/jobs';
import statsRoutes from './routes/stats';
import { errorHandler, notFound } from './middleware/errors';

/** Builds the Express app without starting it, so tests can use it with Supertest. */
export function createApp() {
  const app = express();
  // Behind a hosting proxy (Render, Vercel, nginx), trust its X-Forwarded-For header so the
  // rate limiter sees each visitor's real IP instead of the proxy's.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '200kb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  // Slow down password guessing on the auth routes.
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 50,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'up' : 'down' });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/applications', applicationRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/stats', statsRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
