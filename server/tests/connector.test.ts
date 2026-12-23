import { htmlToText, normalizeRemotive } from '../src/connectors/remotive';

describe('htmlToText', () => {
  it('strips tags and decodes common entities', () => {
    expect(htmlToText('<p>Python &amp; Java</p><ul><li>REST</li><li>JSON</li></ul>')).toBe('Python & Java\nREST\nJSON');
  });
});

describe('normalizeRemotive', () => {
  const good = {
    id: 123,
    url: 'https://remotive.com/remote-jobs/software-dev/x-123',
    title: ' Junior Backend Engineer ',
    company_name: 'Acme',
    tags: ['python', 'api'],
    candidate_required_location: 'Worldwide',
    publication_date: '2026-12-01T10:00:00',
    description: '<p>Build <b>APIs</b></p>',
  };

  it('maps API fields to our job shape', () => {
    const { jobs, skipped } = normalizeRemotive({ jobs: [good] });
    expect(skipped).toBe(0);
    expect(jobs[0]).toMatchObject({
      source: 'remotive',
      externalId: '123',
      title: 'Junior Backend Engineer',
      company: 'Acme',
      location: 'Worldwide',
      tags: ['python', 'api'],
      description: 'Build APIs',
    });
    expect(jobs[0].publishedAt).toBeInstanceOf(Date);
  });

  it('skips bad records instead of failing the whole sync', () => {
    const { jobs, skipped } = normalizeRemotive({ jobs: [good, { id: 1, title: 'no url' }] });
    expect(jobs).toHaveLength(1);
    expect(skipped).toBe(1);
  });

  it('ignores an invalid publication date', () => {
    const { jobs } = normalizeRemotive({ jobs: [{ ...good, publication_date: 'not a date' }] });
    expect(jobs[0].publishedAt).toBeUndefined();
  });

  it('rejects a response without a jobs array', () => {
    expect(() => normalizeRemotive({ oops: true })).toThrow();
  });
});
