import { normalizeSkills } from './skills';

export interface MatchResult {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
}

const REQUIRED_WEIGHT = 0.8;
const NICE_WEIGHT = 0.2;

/**
 * Score a resume against a job, 0-100.
 * Required skills carry 80% of the score and nice-to-have skills 20%.
 * If the job lists only one kind, that kind carries the full score.
 * Missing skills are listed required-first, so the most important gaps come first.
 */
export function computeMatch(
  resumeSkills: string[],
  requiredSkills: string[],
  niceToHaveSkills: string[] = [],
): MatchResult {
  const have = new Set(normalizeSkills(resumeSkills).map((s) => s.toLowerCase()));
  const required = normalizeSkills(requiredSkills);
  const requiredKeys = new Set(required.map((s) => s.toLowerCase()));
  const nice = normalizeSkills(niceToHaveSkills).filter((s) => !requiredKeys.has(s.toLowerCase()));

  const hits = (list: string[]) => list.filter((s) => have.has(s.toLowerCase()));
  const reqHits = hits(required);
  const niceHits = hits(nice);

  let score: number;
  if (required.length === 0 && nice.length === 0) {
    score = 0;
  } else if (nice.length === 0) {
    score = reqHits.length / required.length;
  } else if (required.length === 0) {
    score = niceHits.length / nice.length;
  } else {
    score =
      (reqHits.length / required.length) * REQUIRED_WEIGHT +
      (niceHits.length / nice.length) * NICE_WEIGHT;
  }

  const missing = [...required, ...nice].filter((s) => !have.has(s.toLowerCase()));

  return {
    score: Math.round(score * 100),
    matchedSkills: [...reqHits, ...niceHits],
    missingSkills: missing,
  };
}
