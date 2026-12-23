/**
 * Skill dictionary used to (a) normalise skill names coming from the LLM, so "ReactJS"
 * and "React.js" count as the same skill, and (b) extract skills without an LLM.
 * Key = canonical name, value = aliases (lowercase). The canonical name is matched too.
 */
const SKILL_ALIASES: Record<string, string[]> = {
  Python: [],
  Java: [],
  JavaScript: ['js', 'ecmascript'],
  TypeScript: ['ts'],
  'C++': ['cpp'],
  'C#': ['csharp', 'c sharp'],
  Go: ['golang'],
  Kotlin: [],
  SQL: [],
  HTML: ['html5'],
  CSS: ['css3'],
  React: ['react.js', 'reactjs'],
  'Next.js': ['nextjs', 'next js'],
  'Vue.js': ['vue', 'vuejs'],
  Angular: ['angularjs'],
  'Node.js': ['node', 'nodejs', 'node js'],
  Express: ['express.js', 'expressjs'],
  Flask: [],
  Django: [],
  FastAPI: [],
  'Spring Boot': ['spring', 'springboot'],
  'REST APIs': ['rest', 'rest api', 'restful', 'restful apis', 'rest apis'],
  GraphQL: [],
  JSON: [],
  MongoDB: ['mongo', 'mongodb aggregation'],
  MySQL: [],
  PostgreSQL: ['postgres'],
  SQLite: [],
  Firebase: [],
  Redis: [],
  Git: ['github', 'git-flow', 'gitflow'],
  Docker: ['containers'],
  Kubernetes: ['k8s'],
  AWS: ['amazon web services'],
  GCP: ['google cloud'],
  Azure: [],
  'CI/CD': ['ci', 'github actions', 'continuous integration'],
  Linux: [],
  'Unit Testing': ['unit tests', 'unit test', 'jest', 'pytest', 'junit', 'tdd', 'test-driven development'],
  'Data Structures and Algorithms': ['dsa', 'data structures', 'algorithms'],
  OOP: ['object-oriented programming', 'object oriented programming', 'object-oriented'],
  'Operating Systems': ['os concepts'],
  'Computer Networks': ['networking'],
  DBMS: ['databases', 'database management'],
  Agile: ['scrum', 'sdlc'],
  'Machine Learning': ['ml'],
  NLP: ['natural language processing'],
  'LLM APIs': ['llm', 'llms', 'large language models', 'openai api', 'generative ai', 'genai'],
  'Data Pipelines': ['etl', 'data pipeline', 'data integration', 'integrations', 'connectors'],
  Pandas: [],
  NumPy: [],
  'Scikit-learn': ['sklearn', 'scikit learn'],
  Concurrency: ['multithreading', 'multi-threading'],
  'System Design': [],
};

const lookup = new Map<string, string>();
for (const [canonical, aliases] of Object.entries(SKILL_ALIASES)) {
  lookup.set(canonical.toLowerCase(), canonical);
  for (const alias of aliases) lookup.set(alias, canonical);
}

/** Map any spelling to its canonical name. Unknown skills are kept, trimmed. */
export function normalizeSkill(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  return lookup.get(cleaned.toLowerCase()) ?? cleaned;
}

/** Normalise and de-duplicate case-insensitively, keeping first-seen order. */
export function normalizeSkills(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (!item || !item.trim()) continue;
    const skill = normalizeSkill(item);
    const key = skill.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(skill);
    }
  }
  return out;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Build a regex that matches the term as a whole word, also for terms like "C++" or "Node.js". */
function termRegex(term: string): RegExp {
  return new RegExp(`(^|[^a-z0-9+#])${escapeRegex(term)}(?=$|[^a-z0-9+#])`, 'i');
}

/** Everyday English words that are also skill names; matched only through their longer aliases. */
const AMBIGUOUS = new Set(['express', 'rest', 'spring', 'node', 'containers', 'go', 'mongo', 'networking']);

const matchers: Array<{ canonical: string; re: RegExp }> = [];
for (const [lower, canonical] of lookup) {
  // Very short aliases ("ts", "ml", "os", "ci", "js") give false positives in free text.
  if (lower.length <= 2 && lower !== 'c#') continue;
  if (AMBIGUOUS.has(lower)) continue;
  matchers.push({ canonical, re: termRegex(lower) });
}
// "Go" is ambiguous in English, so only accept the explicit form.
matchers.push({ canonical: 'Go', re: /\bgolang\b/i });

/** Keyword-based skill extraction. Used when no LLM is configured or the LLM fails. */
export function extractSkillsFromText(text: string): string[] {
  const found: string[] = [];
  for (const { canonical, re } of matchers) {
    if (re.test(text)) found.push(canonical);
  }
  return normalizeSkills(found);
}
