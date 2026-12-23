export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Saved',
  applied: 'Applied',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
};

export interface User {
  id: string;
  name: string;
  email: string;
  resumeSkills: string[];
  hasResume: boolean;
}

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

export interface Application extends Omit<Analysis, 'title' | 'company'> {
  _id: string;
  company: string;
  title: string;
  url: string;
  status: Status;
  notes: string;
  appliedAt?: string;
  createdAt: string;
  description?: string;
}

export interface Stats {
  total: number;
  avgScore: number;
  byStatus: Record<Status, number>;
  responseRate: number;
  perWeek: Array<{ week: string; count: number }>;
  topMissingSkills: Array<{ skill: string; count: number }>;
}

export interface Job {
  _id: string;
  title: string;
  company: string;
  url: string;
  location: string;
  tags: string[];
  publishedAt?: string;
}

export interface JobPage {
  items: Job[];
  total: number;
  page: number;
  pages: number;
}
