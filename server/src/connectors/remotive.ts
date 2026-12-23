import { z } from 'zod';
import { Job } from '../models/Job';

/**
 * Connector for Remotive's public remote-jobs API (no key needed).
 * Docs: https://remotive.com/api-documentation  (please keep request volume low).
 * fetch -> validate -> normalise -> upsert, so re-running never creates duplicates.
 */
const API_URL = 'https://remotive.com/api/remote-jobs';

const remotiveJob = z.object({
  id: z.union([z.number(), z.string()]),
  url: z.string().url(),
  title: z.string(),
  company_name: z.string(),
  tags: z.array(z.string()).optional().default([]),
  candidate_required_location: z.string().optional().default(''),
  publication_date: z.string().optional(),
  description: z.string().optional().default(''),
});
const remotiveResponse = z.object({ jobs: z.array(z.unknown()) });

export interface NormalizedJob {
  source: string;
  externalId: string;
  title: string;
  company: string;
  url: string;
  location: string;
  tags: string[];
  description: string;
  publishedAt?: Date;
}

/** Turn job-description HTML into readable plain text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*(br|\/p|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Validate raw API items one by one; a single bad record is skipped, not fatal. */
export function normalizeRemotive(payload: unknown): { jobs: NormalizedJob[]; skipped: number } {
  const { jobs: rawJobs } = remotiveResponse.parse(payload);
  const jobs: NormalizedJob[] = [];
  let skipped = 0;
  for (const raw of rawJobs) {
    const parsed = remotiveJob.safeParse(raw);
    if (!parsed.success) {
      skipped++;
      continue;
    }
    const j = parsed.data;
    const date = j.publication_date ? new Date(j.publication_date) : undefined;
    jobs.push({
      source: 'remotive',
      externalId: String(j.id),
      title: j.title.trim(),
      company: j.company_name.trim(),
      url: j.url,
      location: j.candidate_required_location,
      tags: j.tags,
      description: htmlToText(j.description),
      publishedAt: date && !Number.isNaN(date.getTime()) ? date : undefined,
    });
  }
  return { jobs, skipped };
}

export interface SyncResult {
  fetched: number;
  upserted: number;
  updated: number;
  skipped: number;
}

export async function syncRemotiveJobs(
  query: string,
  fetchFn: typeof fetch = fetch,
  limit = 50,
): Promise<SyncResult> {
  const url = `${API_URL}?search=${encodeURIComponent(query)}&limit=${limit}`;
  const res = await fetchFn(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Remotive HTTP ${res.status}`);

  const { jobs, skipped } = normalizeRemotive(await res.json());
  if (jobs.length === 0) return { fetched: 0, upserted: 0, updated: 0, skipped };

  const result = await Job.bulkWrite(
    jobs.map((job) => ({
      updateOne: {
        filter: { source: job.source, externalId: job.externalId },
        update: { $set: job },
        upsert: true,
      },
    })),
  );

  return {
    fetched: jobs.length,
    upserted: result.upsertedCount,
    updated: result.modifiedCount,
    skipped,
  };
}
