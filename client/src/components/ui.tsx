import type { ReactNode } from 'react';
import type { Status } from '../types';
import { STATUS_LABEL } from '../types';

export function ScoreBadge({ score, size = 'md' }: { score: number; size?: 'md' | 'lg' }) {
  const tone = score >= 75 ? 'good' : score >= 50 ? 'ok' : 'low';
  return (
    <span className={`score score-${tone} score-${size}`} title="Resume match score">
      {score}
      <small>/100</small>
    </span>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={`pill pill-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function SkillChips({ skills, tone, empty }: { skills: string[]; tone: 'have' | 'missing' | 'neutral'; empty?: string }) {
  if (skills.length === 0) return <p className="muted small">{empty ?? 'None'}</p>;
  return (
    <ul className="chips">
      {skills.map((s) => (
        <li key={s} className={`chip chip-${tone}`}>
          {s}
        </li>
      ))}
    </ul>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="error" role="alert">
      {error}
    </p>
  );
}

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      {(title || action) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="muted spinner" aria-live="polite">
      <span className="dot" /> {label}
    </p>
  );
}

/** Simple accessible bar chart with no chart library. */
export function BarChart({ data, labelFormat }: { data: Array<{ label: string; value: number }>; labelFormat?: (l: string) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (data.length === 0) return <p className="muted small">No data yet.</p>;
  return (
    <div className="bars" role="img" aria-label={data.map((d) => `${d.label}: ${d.value}`).join(', ')}>
      {data.map((d) => (
        <div className="bar-col" key={d.label}>
          <span className="bar-value">{d.value}</span>
          <div className="bar-track">
            <div className="bar" style={{ height: `${(d.value / max) * 100}%` }} />
          </div>
          <span className="bar-label">{labelFormat ? labelFormat(d.label) : d.label}</span>
        </div>
      ))}
    </div>
  );
}
