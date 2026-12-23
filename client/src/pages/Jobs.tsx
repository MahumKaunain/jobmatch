import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ErrorNote, Spinner } from '../components/ui';
import type { JobPage } from '../types';

export function Jobs() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<JobPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tracked, setTracked] = useState<Record<string, string>>({});
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api.listJobs(search, page).then(setData).catch((e: Error) => setError(e.message));
  }, [search, page]);

  useEffect(load, [load]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setSearch(query.trim());
  }

  async function sync() {
    setSyncing(true);
    setNotice(null);
    setError(null);
    try {
      const r = await api.syncJobs();
      setNotice(`Fetched ${r.fetched} jobs, ${r.upserted} new.`);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  async function track(jobId: string) {
    setError(null);
    try {
      const app = await api.trackJob(jobId);
      setTracked((t) => ({ ...t, [jobId]: app._id }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Job feed</h1>
        <button className="btn" onClick={sync} disabled={syncing}>
          {syncing ? 'Fetching…' : 'Fetch latest jobs'}
        </button>
      </div>
      <p className="muted small">Remote jobs pulled from the Remotive public API by the background connector.</p>

      <form className="search" onSubmit={submit} role="search">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, company or tag" aria-label="Search jobs" />
        <button className="btn">Search</button>
      </form>

      {notice && <p className="notice">{notice}</p>}
      <ErrorNote error={error} />

      {!data ? (
        <Spinner />
      ) : data.items.length === 0 ? (
        <div className="card empty">
          <p>No jobs {search ? `matching "${search}"` : 'yet'}.</p>
          {!search && <p className="muted small">Press "Fetch latest jobs" to run the connector.</p>}
        </div>
      ) : (
        <>
          <ul className="job-list">
            {data.items.map((j) => (
              <li key={j._id} className="card job">
                <div>
                  <a href={j.url} target="_blank" rel="noreferrer" className="job-title">
                    {j.title}
                  </a>
                  <p className="muted small">
                    {j.company}
                    {j.location && ` · ${j.location}`}
                    {j.publishedAt && ` · ${new Date(j.publishedAt).toLocaleDateString()}`}
                  </p>
                  {j.tags.length > 0 && <p className="tags small">{j.tags.slice(0, 6).join(' · ')}</p>}
                </div>
                {tracked[j._id] ? (
                  <Link to={`/applications/${tracked[j._id]}`} className="btn btn-ghost">
                    See match →
                  </Link>
                ) : (
                  <button className="btn btn-primary" onClick={() => track(j._id)}>
                    Track & score
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="pager">
            <button className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              ← Previous
            </button>
            <span className="muted small">
              Page {data.page} of {data.pages}
            </span>
            <button className="btn" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
              Next →
            </button>
          </div>
        </>
      )}
    </>
  );
}
