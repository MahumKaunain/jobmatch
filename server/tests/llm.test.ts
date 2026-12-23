import { config } from '../src/config';
import { extractJob, parseLlmJson } from '../src/services/llm';

const JD = 'Associate SDE. Must know Python and REST APIs. MongoDB is a plus.';

/** Fake fetch that returns the given LLM message contents in order. */
function fakeFetch(...contents: Array<string | Error | number>) {
  const calls: unknown[] = [];
  const fn = jest.fn(async (...args: unknown[]) => {
    calls.push(args);
    const next = contents.shift();
    if (next instanceof Error) throw next;
    if (typeof next === 'number') return new Response('err', { status: next });
    return new Response(JSON.stringify({ choices: [{ message: { content: next } }] }), { status: 200 });
  });
  return fn as unknown as typeof fetch & jest.Mock;
}

describe('parseLlmJson', () => {
  it('reads plain JSON', () => {
    expect(parseLlmJson('{"a":1}')).toEqual({ a: 1 });
  });
  it('reads JSON inside markdown fences and surrounding text', () => {
    expect(parseLlmJson('Sure!\n```json\n{"a":1}\n```\nHope that helps')).toEqual({ a: 1 });
  });
  it('throws when there is no JSON', () => {
    expect(() => parseLlmJson('no json here')).toThrow();
  });
});

describe('extractJob', () => {
  const originalKey = config.llm.apiKey;
  afterEach(() => {
    config.llm.apiKey = originalKey;
  });

  it('uses keyword fallback when no API key is set', async () => {
    config.llm.apiKey = '';
    const f = fakeFetch();
    const r = await extractJob(JD, f);
    expect(f).not.toHaveBeenCalled();
    expect(r.source).toBe('fallback');
    expect(r.requiredSkills).toEqual(expect.arrayContaining(['Python', 'REST APIs', 'MongoDB']));
  });

  it('returns normalised skills from a valid LLM reply', async () => {
    config.llm.apiKey = 'test';
    const f = fakeFetch(
      JSON.stringify({
        title: 'Associate SDE',
        company: 'Hevo',
        requiredSkills: ['python', 'RESTful APIs'],
        niceToHaveSkills: ['mongo'],
      }),
    );
    const r = await extractJob(JD, f);
    expect(r).toEqual({
      title: 'Associate SDE',
      company: 'Hevo',
      requiredSkills: ['Python', 'REST APIs'],
      niceToHaveSkills: ['MongoDB'],
      source: 'llm',
    });
  });

  it('retries after invalid JSON and succeeds', async () => {
    config.llm.apiKey = 'test';
    const f = fakeFetch('not json', JSON.stringify({ requiredSkills: ['Java'] }));
    const r = await extractJob(JD, f);
    expect(f).toHaveBeenCalledTimes(2);
    expect(r.source).toBe('llm');
    expect(r.requiredSkills).toEqual(['Java']);
  });

  it('retries after a wrong JSON shape', async () => {
    config.llm.apiKey = 'test';
    const f = fakeFetch(JSON.stringify({ skills: 'Python' }), JSON.stringify({ requiredSkills: ['Python'] }));
    const r = await extractJob(JD, f);
    expect(f).toHaveBeenCalledTimes(2);
    expect(r.requiredSkills).toEqual(['Python']);
  });

  it('falls back to keywords after every attempt fails', async () => {
    config.llm.apiKey = 'test';
    const f = fakeFetch(500, new Error('network down'), '{}');
    const r = await extractJob(JD, f);
    expect(f).toHaveBeenCalledTimes(config.llm.maxRetries + 1);
    expect(r.source).toBe('fallback');
    expect(r.requiredSkills).toContain('Python');
  });
});
