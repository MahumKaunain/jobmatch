import { Router } from 'express';
import { Types } from 'mongoose';
import { Application, STATUSES } from '../models/Application';
import { AuthedRequest, requireAuth, userIdOf } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

/**
 * Dashboard numbers in one round trip, using a MongoDB $facet aggregation:
 * totals, count per status, average match score, applications per week (last 8 weeks),
 * and the skills most often missing across all tracked jobs.
 */
router.get('/', async (req: AuthedRequest, res) => {
  const user = new Types.ObjectId(userIdOf(req));
  const since = new Date(Date.now() - 8 * 7 * 24 * 60 * 60 * 1000);

  const [result] = await Application.aggregate([
    { $match: { user } },
    {
      $facet: {
        totals: [{ $group: { _id: null, total: { $sum: 1 }, avgScore: { $avg: '$matchScore' } } }],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        perWeek: [
          { $match: { createdAt: { $gte: since } } },
          {
            $group: {
              _id: { $dateTrunc: { date: '$createdAt', unit: 'week', startOfWeek: 'monday' } },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
        topMissing: [
          { $unwind: '$missingSkills' },
          { $group: { _id: '$missingSkills', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          { $limit: 5 },
        ],
      },
    },
  ]);

  const totals = result.totals[0] ?? { total: 0, avgScore: 0 };
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const row of result.byStatus as Array<{ _id: string; count: number }>) byStatus[row._id] = row.count;

  const responded = byStatus.interview + byStatus.offer + byStatus.rejected;
  const sent = totals.total - byStatus.saved;

  res.json({
    total: totals.total,
    avgScore: Math.round(totals.avgScore ?? 0),
    byStatus,
    responseRate: sent > 0 ? Math.round((responded / sent) * 100) : 0,
    perWeek: (result.perWeek as Array<{ _id: Date; count: number }>).map((w) => ({
      week: w._id.toISOString().slice(0, 10),
      count: w.count,
    })),
    topMissingSkills: (result.topMissing as Array<{ _id: string; count: number }>).map((m) => ({
      skill: m._id,
      count: m.count,
    })),
  });
});

export default router;
