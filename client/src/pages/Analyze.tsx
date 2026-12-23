import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Card, ErrorNote, ScoreBadge, SkillChips } from '../components/ui';
import type { Analysis, Status } from '../types';
import { STATUSES, STATUS_LABEL } from '../types';

export function Analyze() {
  const navigate = useNavigate();
  const [description, setDescription] = useState('');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState<Status>('saved');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'analyze' | 'save' | null>(null);

  async function runAnalysis(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy('analyze');
    try {
      const a = await api.analyze(description);
      setAnalysis(a);
      setCompany((c) => c || a.company);
      setTitle((t) => t || a.title);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setError(null);
    setBusy('save');
    try {
      await api.createApplication({ description, company, title, url, status });
      navigate('/applications');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Analyze a job</h1>
      </div>

      <div className="grid-2 align-start">
        <form className="card" onSubmit={runAnalysis}>
          <label>
            Job description
            <textarea
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setAnalysis(null);
              }}
              rows={16}
              placeholder="Paste the full job posting here…"
              required
              minLength={30}
            />
          </label>
          <ErrorNote error={!analysis ? error : null} />
          <button className="btn btn-primary" disabled={busy !== null || description.trim().length < 30}>
            {busy === 'analyze' ? 'Analyzing…' : 'Analyze match'}
          </button>
        </form>

        {analysis ? (
          <Card
            title="Your match"
            action={<span className="muted small">{analysis.extractionSource === 'llm' ? 'Read by AI' : 'Keyword match'}</span>}
          >
            <div className="match-hero">
              <ScoreBadge score={analysis.matchScore} size="lg" />
              <p className="muted">
                You have {analysis.matchedSkills.length} of {analysis.requiredSkills.length + analysis.niceToHaveSkills.length} skills
                this job asks for.
              </p>
            </div>

            <h3>You have</h3>
            <SkillChips skills={analysis.matchedSkills} tone="have" empty="No matching skills found yet." />
            <h3>Missing</h3>
            <SkillChips skills={analysis.missingSkills} tone="missing" empty="Nothing missing. Strong fit!" />

            <hr />
            <h3>Save to your tracker</h3>
            <div className="form-row">
              <label>
                Company
                <input value={company} onChange={(e) => setCompany(e.target.value)} required />
              </label>
              <label>
                Job title
                <input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </label>
            </div>
            <div className="form-row">
              <label>
                Posting link (optional)
                <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
              </label>
              <label>
                Status
                <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <ErrorNote error={error} />
            <button className="btn btn-primary" onClick={save} disabled={busy !== null || !company.trim() || !title.trim()}>
              {busy === 'save' ? 'Saving…' : 'Save application'}
            </button>
          </Card>
        ) : (
          <div className="card empty">
            <p>Paste a job description and press <strong>Analyze match</strong>.</p>
            <p className="muted small">You'll see your score out of 100, the skills you have, and the ones you're missing.</p>
          </div>
        )}
      </div>
    </>
  );
}
