import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Card, ErrorNote, SkillChips, Spinner } from '../components/ui';

export function Resume() {
  const { setUser } = useAuth();
  const [text, setText] = useState<string | null>(null);
  const [skills, setSkills] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getResume()
      .then((r) => {
        setText(r.resumeText);
        setSkills(r.resumeSkills);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const extraSkills = extra
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const r = await api.saveResume(text ?? '', extraSkills);
      setUser(r.user);
      setSkills(r.user.resumeSkills);
      setExtra('');
      setNotice(`Saved. Found ${r.user.resumeSkills.length} skills${r.rescored ? ` and re-scored ${r.rescored} applications` : ''}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (text === null) return error ? <ErrorNote error={error} /> : <Spinner />;

  return (
    <>
      <div className="page-head">
        <h1>My resume</h1>
      </div>
      <div className="grid-2 align-start">
        <form className="card" onSubmit={save}>
          <label>
            Resume text
            <textarea
              rows={18}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste the text of your resume here (copy it from your PDF)."
            />
          </label>
          <label>
            Extra skills (optional)
            <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. Docker, TypeScript" />
            <span className="hint">Comma separated. For skills the detector missed.</span>
          </label>
          <ErrorNote error={error} />
          {notice && <p className="notice">{notice}</p>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save resume'}
          </button>
        </form>

        <Card title={`Detected skills (${skills.length})`}>
          <SkillChips skills={skills} tone="have" empty="Save your resume to detect skills." />
          <p className="muted small">These are compared with each job's skills to calculate your match score.</p>
        </Card>
      </div>
    </>
  );
}
