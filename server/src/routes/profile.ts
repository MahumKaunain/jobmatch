import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Application } from '../models/Application';
import { AuthedRequest, requireAuth, userIdOf } from '../middleware/auth';
import { HttpError } from '../middleware/errors';
import { extractSkillsFromText, normalizeSkills } from '../services/skills';
import { computeMatch } from '../services/matcher';
import { publicUser } from './auth';

const router = Router();
router.use(requireAuth);

const resumeBody = z.object({
  resumeText: z.string().max(20000),
  /** Skills the user adds by hand, on top of the ones found in the text. */
  extraSkills: z.array(z.string().max(60)).max(50).optional().default([]),
});

router.get('/resume', async (req: AuthedRequest, res) => {
  const user = await User.findById(userIdOf(req));
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ resumeText: user.resumeText, resumeSkills: user.resumeSkills });
});

/**
 * Save resume text, detect its skills, then re-score every saved application
 * so match scores stay in sync with the latest resume.
 */
router.put('/resume', async (req: AuthedRequest, res) => {
  const body = resumeBody.parse(req.body);
  const userId = userIdOf(req);
  const resumeSkills = normalizeSkills([...extractSkillsFromText(body.resumeText), ...body.extraSkills]);

  const user = await User.findByIdAndUpdate(
    userId,
    { resumeText: body.resumeText, resumeSkills },
    { returnDocument: 'after' },
  );
  if (!user) throw new HttpError(404, 'User not found');

  const apps = await Application.find({ user: userId }).select('requiredSkills niceToHaveSkills');
  if (apps.length > 0) {
    await Application.bulkWrite(
      apps.map((a) => {
        const m = computeMatch(resumeSkills, a.requiredSkills, a.niceToHaveSkills);
        return {
          updateOne: {
            filter: { _id: a._id },
            update: { $set: { matchScore: m.score, matchedSkills: m.matchedSkills, missingSkills: m.missingSkills } },
          },
        };
      }),
    );
  }

  res.json({ user: publicUser(user), rescored: apps.length });
});

export default router;
