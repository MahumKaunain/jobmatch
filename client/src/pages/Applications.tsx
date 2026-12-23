import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { ErrorNote, ScoreBadge, Spinner } from '../components/ui';
import type { Application, Status } from '../types';
import { STATUSES, STATUS_LABEL } from '../types';

export function Applications() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') ?? '') as Status | '';
  const sort = (params.get('sort') === 'score' ? 'score' : 'newest') as 'newest' | 'score';

  const [apps, setApps] = useState<Application[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.listApplications({ status, sort }).then(setApps).catch((e: Error) => setError(e.message));
  }, [status, sort]);

  useEffect(load, [load]);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  async function changeStatus(app: Application, next: Status) {
    const previous = apps;
    setApps((list) => list?.map((a) => (a._id === app._id ? { ...a, status: next } : a)) ?? null); // optimistic
    try {
      await api.updateApplication(app._id, { status: next });
      if (status && status !== next) load();
    } catch (e) {
      setApps(previous);
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Applications</h1>
        <div className="filters">
          <select aria-label="Filter by status" value={status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setParam('sort', e.target.value === 'newest' ? '' : e.target.value)}>
            <option value="newest">Newest first</option>
            <option value="score">Best match first</option>
          </select>
        </div>
      </div>

      <ErrorNote error={error} />
      {!apps ? (
        <Spinner />
      ) : apps.length === 0 ? (
        <div className="card empty">
          <p>No applications {status ? `with status "${STATUS_LABEL[status]}"` : 'yet'}.</p>
          <Link to="/analyze" className="btn btn-primary">
            Analyze your first job
          </Link>
        </div>
      ) : (
        <div className="table-wrap card">
          <table>
            <thead>
              <tr>
                <th>Role</th>
                <th>Match</th>
                <th>Top gaps</th>
                <th>Status</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a._id}>
                  <td>
                    <Link to={`/applications/${a._id}`} className="role-link">
                      <strong>{a.title}</strong>
                      <span className="muted small">{a.company}</span>
                    </Link>
                  </td>
                  <td>
                    <ScoreBadge score={a.matchScore} />
                  </td>
                  <td className="small">{a.missingSkills.slice(0, 3).join(', ') || <span className="muted">None</span>}</td>
                  <td>
                    <select
                      className={`status-select pill-${a.status}`}
                      aria-label={`Status for ${a.title} at ${a.company}`}
                      value={a.status}
                      onChange={(e) => changeStatus(a, e.target.value as Status)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="muted small">{new Date(a.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {apps && apps.length > 0 && <p className="muted small">{apps.length} shown</p>}
    </>
  );
}
