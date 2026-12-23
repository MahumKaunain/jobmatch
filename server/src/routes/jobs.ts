import { Router } from 'express';
import { z } from 'zod';
import { Job } from '../models/Job';
import { Application } from '../models/Application';
import { AuthedRequest, requireAuth, userIdOf } from '../middleware/auth';
import { HttpError } from '../middleware/errors';
import { analyzeForUser } from '../services/analysis';
import { runSync } from '../services/scheduler';
import { config } from '../config';

const router = Router();
router.use(requireAuth);

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(100).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

/** Jobs pulled in by the connector, newest first, with simple text search. */
router.get('/', async (req, res) => {
  const { q, page, limit } = listQuery.parse(req.query);
  const filter: Record<string, unknown> = {};
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: re }, { company: re }, { tags: re }];
  }
  const [items, total] = await Promise.all([
    Job.find(filter)
      .sort({ publishedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-description'),
    Job.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

/** Manually run the connector (the cron job runs it on a schedule too). */
router.post('/sync', async (_req, res) => {
  const result = await runSync(config.connector.query);
  if (!result) throw new HttpError(409, 'A sync is already running');
  res.json(result);
});

/** Turn a fetched job into a tracked application, analysed against the user's resume. */
router.post('/:id/track', async (req: AuthedRequest, res) => {
  const userId = userIdOf(req);
  const job = await Job.findById(req.params.id);
  if (!job) throw new HttpError(404, 'Job not found');

  const existing = await Application.findOne({ user: userId, jobRef: job._id });
  if (existing) throw new HttpError(409, 'You are already tracking this job');

  const text = job.description || `${job.title} at ${job.company}. ${job.tags.join(', ')}`;
  const analysis = await analyzeForUser(userId, text);
  const app = await Application.create({
    user: userId,
    jobRef: job._id,
    company: job.company,
    title: job.title,
    url: job.url,
    description: text,
    requiredSkills: analysis.requiredSkills,
    niceToHaveSkills: analysis.niceToHaveSkills,
    matchScore: analysis.matchScore,
    matchedSkills: analysis.matchedSkills,
    missingSkills: analysis.missingSkills,
    extractionSource: analysis.extractionSource,
  });
  res.status(201).json(app);
});

export default router;
