import { z } from 'zod';
import { config } from '../config';
import { extractSkillsFromText, normalizeSkills } from './skills';

/** Shape the LLM must return. Anything else is rejected and retried. */
export const extractionSchema = z.object({
  title: z.string().max(200).optional().default(''),
  company: z.string().max(200).optional().default(''),
  requiredSkills: z.array(z.string().min(1).max(60)).max(40),
  niceToHaveSkills: z.array(z.string().min(1).max(60)).max(40).optional().default([]),
});

export interface JobExtraction {
  title: string;
  company: string;
  requiredSkills: string[];
  niceToHaveSkills: string[];
  source: 'llm' | 'fallback';
}

type FetchFn = typeof fetch;

const SYSTEM_PROMPT = `You extract structured data from job descriptions.
Reply with ONLY a JSON object, no markdown, in exactly this shape:
{"title": string, "company": string, "requiredSkills": string[], "niceToHaveSkills": string[]}
Rules:
- Skills are short technical names (e.g. "Python", "React", "REST APIs", "MongoDB", "Unit Testing").
- requiredSkills = must-haves; niceToHaveSkills = "plus", "preferred", "bonus".
- No soft skills, no degrees, no years of experience. Max 20 items per list.
- Use "" for title or company if not stated.`;

/** LLMs sometimes wrap JSON in ```json fences or add a sentence around it. Pull out the object. */
export function parseLlmJson(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : raw;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON object in LLM response');
  return JSON.parse(body.slice(start, end + 1));
}

async function callLlm(description: string, fetchFn: FetchFn): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
  try {
    const res = await fetchFn(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: config.llm.model,
        temperature: 0,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: description.slice(0, 12000) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('LLM returned no content');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

function fallback(description: string): JobExtraction {
  return {
    title: '',
    company: '',
    requiredSkills: extractSkillsFromText(description),
    niceToHaveSkills: [],
    source: 'fallback',
  };
}

/**
 * Extract title, company and skills from a job description.
 * Tries the LLM up to 1 + maxRetries times, validating the JSON each time.
 * If no API key is set, or every attempt fails, falls back to keyword extraction,
 * so the app keeps working when the LLM is down or misbehaves.
 */
export async function extractJob(description: string, fetchFn: FetchFn = fetch): Promise<JobExtraction> {
  if (!config.llm.apiKey) return fallback(description);

  for (let attempt = 0; attempt <= config.llm.maxRetries; attempt++) {
    try {
      const raw = await callLlm(description, fetchFn);
      const parsed = extractionSchema.parse(parseLlmJson(raw));
      const requiredSkills = normalizeSkills(parsed.requiredSkills);
      if (requiredSkills.length === 0) throw new Error('LLM found no skills');
      return {
        title: parsed.title,
        company: parsed.company,
        requiredSkills,
        niceToHaveSkills: normalizeSkills(parsed.niceToHaveSkills),
        source: 'llm',
      };
    } catch (err) {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`[llm] attempt ${attempt + 1} failed: ${(err as Error).message}`);
      }
    }
  }
  return fallback(description);
}
