import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { BarChart, Card, ErrorNote, ScoreBadge, Spinner } from '../components/ui';
import type { Stats } from '../types';
import { STATUSES, STATUS_LABEL } from '../types';

function weekLabel(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.stats().then(setStats).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ErrorNote error={error} />;
  if (!stats) return <Spinner />;

  return (
    <>
      <div className="page-head">
        <h1>Hi {user?.name.split(' ')[0]}</h1>
        <Link to="/analyze" className="btn btn-primary">
          Analyze a job
        </Link>
      </div>

      {!user?.hasResume && (
        <div className="banner">
          Add your resume first so match scores mean something. <Link to="/resume">Add resume →</Link>
        </div>
      )}

      <div className="kpis">
        <div className="kpi">
          <span className="kpi-label">Applications</span>
          <span className="kpi-value">{stats.total}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Average match</span>
          <span className="kpi-value">{stats.total ? <ScoreBadge score={stats.avgScore} size="lg" /> : '–'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Interviews</span>
          <span className="kpi-value">{stats.byStatus.interview}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">Response rate</span>
          <span className="kpi-value">{stats.responseRate}%</span>
        </div>
      </div>

      <div className="grid-2">
        <Card title="Applications per week">
          <BarChart data={stats.perWeek.map((w) => ({ label: w.week, value: w.count }))} labelFormat={weekLabel} />
        </Card>

        <Card title="Pipeline">
          <ul className="pipeline">
            {STATUSES.map((s) => (
              <li key={s}>
                <Link to={`/applications?status=${s}`}>
                  <span className={`dot-status pill-${s}`} />
                  {STATUS_LABEL[s]}
                </Link>
                <strong>{stats.byStatus[s]}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Skills you're missing most often">
        {stats.topMissingSkills.length === 0 ? (
          <p className="muted small">Track a few jobs to see which skills come up again and again.</p>
        ) : (
          <ol className="missing-list">
            {stats.topMissingSkills.map((m) => (
              <li key={m.skill}>
                <span>{m.skill}</span>
                <span className="muted small">
                  in {m.count} of {stats.total} jobs
                </span>
                <div className="meter">
                  <div style={{ width: `${(m.count / Math.max(1, stats.total)) * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
