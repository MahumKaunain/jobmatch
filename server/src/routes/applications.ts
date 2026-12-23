import { Router } from 'express';
import { z } from 'zod';
import { Application, STATUSES } from '../models/Application';
import { AuthedRequest, requireAuth, userIdOf } from '../middleware/auth';
import { HttpError } from '../middleware/errors';
import { analyzeForUser } from '../services/analysis';

const router = Router();
router.use(requireAuth);

const description = z.string().trim().min(30, 'Paste the full job description (at least 30 characters)').max(30000);

const createBody = z.object({
  description,
  company: z.string().trim().max(120).optional().default(''),
  title: z.string().trim().max(160).optional().default(''),
  url: z.union([z.string().trim().url(), z.literal('')]).optional().default(''),
  status: z.enum(STATUSES).optional().default('saved'),
  notes: z.string().max(5000).optional().default(''),
});

const updateBody = z
  .object({
    company: z.string().trim().min(1).max(120),
    title: z.string().trim().min(1).max(160),
    url: z.union([z.string().trim().url(), z.literal('')]),
    status: z.enum(STATUSES),
    notes: z.string().max(5000),
  })
  .partial()
  .strict();

const listQuery = z.object({
  status: z.enum(STATUSES).optional(),
  sort: z.enum(['newest', 'score']).optional().default('newest'),
});

/** Preview: extract skills and score, without saving anything. */
router.post('/analyze', async (req: AuthedRequest, res) => {
  const { description: text } = z.object({ description }).parse(req.body);
  res.json(await analyzeForUser(userIdOf(req), text));
});

router.post('/', async (req: AuthedRequest, res) => {
  const body = createBody.parse(req.body);
  const userId = userIdOf(req);
  const analysis = await analyzeForUser(userId, body.description);

  // Typed values win; otherwise use what the LLM read from the posting.
  const company = body.company || analysis.company;
  const title = body.title || analysis.title;
  if (!company || !title) {
    throw new HttpError(400, 'Company and job title are required (they could not be read from the description)');
  }

  const app = await Application.create({
    user: userId,
    company,
    title,
    url: body.url,
    description: body.description,
    status: body.status,
    notes: body.notes,
    appliedAt: body.status === 'saved' ? undefined : new Date(),
    requiredSkills: analysis.requiredSkills,
    niceToHaveSkills: analysis.niceToHaveSkills,
    matchScore: analysis.matchScore,
    matchedSkills: analysis.matchedSkills,
    missingSkills: analysis.missingSkills,
    extractionSource: analysis.extractionSource,
  });
  res.status(201).json(app);
});

router.get('/', async (req: AuthedRequest, res) => {
  const q = listQuery.parse(req.query);
  const filter: Record<string, unknown> = { user: userIdOf(req) };
  if (q.status) filter.status = q.status;
  const sort: Record<string, 1 | -1> = q.sort === 'score' ? { matchScore: -1, createdAt: -1 } : { createdAt: -1 };
  const apps = await Application.find(filter).sort(sort).select('-description').limit(500);
  res.json(apps);
});

router.get('/:id', async (req: AuthedRequest, res) => {
  const app = await Application.findOne({ _id: req.params.id, user: userIdOf(req) });
  if (!app) throw new HttpError(404, 'Application not found');
  res.json(app);
});

router.patch('/:id', async (req: AuthedRequest, res) => {
  const body = updateBody.parse(req.body);
  // Filtering by user as well as id stops one user from editing another user's data.
  const app = await Application.findOne({ _id: req.params.id, user: userIdOf(req) });
  if (!app) throw new HttpError(404, 'Application not found');

  Object.assign(app, body);
  if (body.status && body.status !== 'saved' && !app.appliedAt) app.appliedAt = new Date();
  await app.save();
  res.json(app);
});

router.delete('/:id', async (req: AuthedRequest, res) => {
  const result = await Application.deleteOne({ _id: req.params.id, user: userIdOf(req) });
  if (result.deletedCount === 0) throw new HttpError(404, 'Application not found');
  res.status(204).end();
});

export default router;
