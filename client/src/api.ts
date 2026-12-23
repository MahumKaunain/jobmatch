import type { Analysis, Application, JobPage, Stats, Status, User } from './types';

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const TOKEN_KEY = 'jobmatch_token';

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string | null) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable: session-only login */
    }
  },
};

export class ApiError extends Error {
  status: number;
  details?: Array<{ path: string; message: string }>;
  constructor(status: number, message: string, details?: Array<{ path: string; message: string }>) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Called when the server says the token is no longer valid. Set by the auth provider. */
let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

async function request<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API running?');
  }

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const firstDetail = data.details?.[0];
    const message = firstDetail ? `${firstDetail.path}: ${firstDetail.message}` : data.error ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, message, data.details);
  }
  return data as T;
}

type AuthResponse = { token: string; user: User };

export const api = {
  register: (name: string, email: string, password: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: { name, email, password } }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }),
  me: () => request<{ user: User }>('/auth/me'),

  getResume: () => request<{ resumeText: string; resumeSkills: string[] }>('/profile/resume'),
  saveResume: (resumeText: string, extraSkills: string[]) =>
    request<{ user: User; rescored: number }>('/profile/resume', { method: 'PUT', body: { resumeText, extraSkills } }),

  analyze: (description: string) => request<Analysis>('/applications/analyze', { method: 'POST', body: { description } }),
  createApplication: (body: { description: string; company?: string; title?: string; url?: string; status?: Status }) =>
    request<Application>('/applications', { method: 'POST', body }),
  listApplications: (params: { status?: Status | ''; sort?: 'newest' | 'score' } = {}) => {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.sort) q.set('sort', params.sort);
    const qs = q.toString();
    return request<Application[]>(`/applications${qs ? `?${qs}` : ''}`);
  },
  getApplication: (id: string) => request<Application>(`/applications/${id}`),
  updateApplication: (id: string, body: Partial<Pick<Application, 'status' | 'notes' | 'company' | 'title' | 'url'>>) =>
    request<Application>(`/applications/${id}`, { method: 'PATCH', body }),
  deleteApplication: (id: string) => request<void>(`/applications/${id}`, { method: 'DELETE' }),

  stats: () => request<Stats>('/stats'),

  listJobs: (q: string, page: number) =>
    request<JobPage>(`/jobs?${new URLSearchParams({ q, page: String(page) })}`),
  syncJobs: () => request<{ fetched: number; upserted: number }>('/jobs/sync', { method: 'POST' }),
  trackJob: (id: string) => request<Application>(`/jobs/${id}/track`, { method: 'POST' }),
};
