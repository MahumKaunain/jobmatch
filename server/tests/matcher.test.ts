import { computeMatch } from '../src/services/matcher';

describe('computeMatch', () => {
  it('gives 100 when every required skill is present', () => {
    const r = computeMatch(['Python', 'React'], ['python', 'reactjs']);
    expect(r.score).toBe(100);
    expect(r.missingSkills).toEqual([]);
  });

  it('weights required skills 80% and nice-to-have 20%', () => {
    // 1 of 2 required (0.5 * 80 = 40) + 1 of 1 nice (1 * 20 = 20) = 60
    const r = computeMatch(['Python', 'Docker'], ['Python', 'Java'], ['Docker']);
    expect(r.score).toBe(60);
    expect(r.matchedSkills).toEqual(['Python', 'Docker']);
    expect(r.missingSkills).toEqual(['Java']);
  });

  it('lists required gaps before nice-to-have gaps', () => {
    const r = computeMatch([], ['Java'], ['Docker']);
    expect(r.missingSkills).toEqual(['Java', 'Docker']);
    expect(r.score).toBe(0);
  });

  it('uses nice-to-have alone when nothing is required', () => {
    expect(computeMatch(['Docker'], [], ['Docker', 'AWS']).score).toBe(50);
  });

  it('does not count a skill twice when it is in both lists', () => {
    const r = computeMatch(['Python'], ['Python'], ['python']);
    expect(r.score).toBe(100);
    expect(r.matchedSkills).toEqual(['Python']);
  });

  it('returns 0 when the job lists no skills', () => {
    expect(computeMatch(['Python'], []).score).toBe(0);
  });
});
