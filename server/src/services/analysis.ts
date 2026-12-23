import { User } from '../models/User';
import { HttpError } from '../middleware/errors';
import { extractJob } from './llm';
import { computeMatch } from './matcher';

export interface Analysis {
  title: string;
  company: string;
  requiredSkills: string[];
  niceToHaveSkills: string[];
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  extractionSource: 'llm' | 'fallback';
}

/** Extract skills from a job description and score the user's resume against them. */
export async function analyzeForUser(userId: string, description: string): Promise<Analysis> {
  const user = await User.findById(userId).select('resumeSkills');
  if (!user) throw new HttpError(404, 'User not found');

  const job = await extractJob(description);
  const match = computeMatch(user.resumeSkills, job.requiredSkills, job.niceToHaveSkills);

  return {
    title: job.title,
    company: job.company,
    requiredSkills: job.requiredSkills,
    niceToHaveSkills: job.niceToHaveSkills,
    matchScore: match.score,
    matchedSkills: match.matchedSkills,
    missingSkills: match.missingSkills,
    extractionSource: job.source,
  };
}
