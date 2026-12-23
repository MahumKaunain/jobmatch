import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { Card, ErrorNote, ScoreBadge, SkillChips, Spinner, StatusPill } from '../components/ui';
import type { Application, Status } from '../types';
import { STATUSES, STATUS_LABEL } from '../types';

export function ApplicationDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [app, setApp] = useState<Application | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .getApplication(id)
      .then((a) => {
        setApp(a);
        setNotes(a.notes);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  async function update(body: { status?: Status; notes?: string }) {
    setError(null);
    try {
      setApp(await api.updateApplication(id, body));
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove() {
    if (!confirm('Delete this application? This cannot be undone.')) return;
    try {
      await api.deleteApplication(id);
      navigate('/applications');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error && !app) return <ErrorNote error={error} />;
  if (!app) return <Spinner />;

  return (
    <>
      <Link to="/applications" className="back">
        ← All applications
      </Link>
      <div className="page-head">
        <div>
          <h1>{app.title}</h1>
          <p className="muted">
            {app.company}
            {app.url && (
              <>
                {' · '}
                <a href={app.url} target="_blank" rel="noreferrer">
                  View posting ↗
                </a>
              </>
            )}
          </p>
        </div>
        <ScoreBadge score={app.matchScore} size="lg" />
      </div>

      <div className="grid-2 align-start">
        <Card title="Skills">
          <h3>You have</h3>
          <SkillChips skills={app.matchedSkills} tone="have" />
          <h3>Missing</h3>
          <SkillChips skills={app.missingSkills} tone="missing" empty="Nothing missing." />
          {app.niceToHaveSkills.length > 0 && (
            <>
              <h3>Nice to have (from the posting)</h3>
              <SkillChips skills={app.niceToHaveSkills} tone="neutral" />
            </>
          )}
          <p className="muted small">
            Skills read by {app.extractionSource === 'llm' ? 'AI' : 'keyword matching'}. Update your resume and scores refresh
            automatically.
          </p>
        </Card>

        <Card title="Progress" action={<StatusPill status={app.status} />}>
          <label>
            Status
            <select value={app.status} onChange={(e) => update({ status: e.target.value as Status })}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          {app.appliedAt && <p className="muted small">Applied {new Date(app.appliedAt).toLocaleDateString()}</p>}
          <label>
            Notes
            <textarea rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Interview dates, contacts, follow-ups…" />
          </label>
          <div className="row">
            <button className="btn btn-primary" onClick={() => update({ notes })} disabled={notes === app.notes}>
              Save notes
            </button>
            {saved && <span className="muted small">Saved ✓</span>}
            <span className="spacer" />
            <button className="btn btn-danger" onClick={remove}>
              Delete
            </button>
          </div>
          <ErrorNote error={error} />
        </Card>
      </div>

      {app.description && (
        <Card title="Job description">
          <pre className="jd">{app.description}</pre>
        </Card>
      )}
    </>
  );
}
