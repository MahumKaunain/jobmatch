import request from 'supertest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { Job } from '../src/models/Job';
import { runSync } from '../src/services/scheduler';
import { useTestDb } from './helpers/db';

useTestDb();
const app = createApp();

// Keep these tests offline and deterministic: use the keyword extractor, not a real LLM.
beforeAll(() => {
  config.llm.apiKey = '';
});

const JD =
  'Associate Software Engineer at Hevo. Requirements: Python, Java, REST APIs, JSON and ' +
  'data structures. Experience with MongoDB and Docker is a plus.';

async function signup(email = 'mahum@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Mahum', email, password: 'password123' })
    .expect(201);
  return res.body.token as string;
}

describe('health', () => {
  it('reports ok', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('auth', () => {
  it('registers, logs in and returns the current user', async () => {
    await signup();
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'MAHUM@example.com', password: 'password123' })
      .expect(200);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
    expect(me.body.user).toMatchObject({ name: 'Mahum', email: 'mahum@example.com' });
    expect(me.body.user.passwordHash).toBeUndefined();
  });

  it('rejects a duplicate email', async () => {
    await signup();
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Other', email: 'mahum@example.com', password: 'password123' })
      .expect(409);
  });

  it('rejects a wrong password with a generic message', async () => {
    await signup();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'mahum@example.com', password: 'wrong-password' })
      .expect(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('validates input', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(res.body.details.length).toBeGreaterThanOrEqual(3);
  });

  it('blocks protected routes without a valid token', async () => {
    await request(app).get('/api/applications').expect(401);
    await request(app).get('/api/applications').set('Authorization', 'Bearer nonsense').expect(401);
  });
});

describe('resume and applications', () => {
  it('scores a job against the saved resume and lists missing skills', async () => {
    const token = await signup();
    const auth = { Authorization: `Bearer ${token}` };

    const resume = await request(app)
      .put('/api/profile/resume')
      .set(auth)
      .send({ resumeText: 'Skills: Python, Java, REST APIs, Data Structures and Algorithms', extraSkills: ['json'] })
      .expect(200);
    expect(resume.body.user.resumeSkills).toEqual(
      expect.arrayContaining(['Python', 'Java', 'REST APIs', 'Data Structures and Algorithms', 'JSON']),
    );

    const preview = await request(app).post('/api/applications/analyze').set(auth).send({ description: JD }).expect(200);
    expect(preview.body.extractionSource).toBe('fallback');
    expect(preview.body.missingSkills).toEqual(expect.arrayContaining(['MongoDB', 'Docker']));
    expect(preview.body.matchScore).toBeGreaterThan(0);
    expect(preview.body.matchScore).toBeLessThan(100);

    const created = await request(app)
      .post('/api/applications')
      .set(auth)
      .send({ description: JD, company: 'Hevo', title: 'Associate SDE', status: 'applied' })
      .expect(201);
    expect(created.body.matchScore).toBe(preview.body.matchScore);
    expect(created.body.appliedAt).toBeTruthy();
  });

  it('re-scores saved applications when the resume changes', async () => {
    const token = await signup();
    const auth = { Authorization: `Bearer ${token}` };
    const created = await request(app)
      .post('/api/applications')
      .set(auth)
      .send({ description: JD, company: 'Hevo', title: 'Associate SDE' })
      .expect(201);
    expect(created.body.matchScore).toBe(0);

    const updated = await request(app)
      .put('/api/profile/resume')
      .set(auth)
      .send({ resumeText: 'Python Java REST APIs JSON data structures MongoDB Docker' })
      .expect(200);
    expect(updated.body.rescored).toBe(1);

    const after = await request(app).get(`/api/applications/${created.body._id}`).set(auth).expect(200);
    expect(after.body.matchScore).toBe(100);
    expect(after.body.missingSkills).toEqual([]);
  });

  it('requires company and title when they cannot be read from the description', async () => {
    const token = await signup();
    await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${token}`)
      .send({ description: JD })
      .expect(400);
  });

  it('supports update, filter, sort and delete', async () => {
    const token = await signup();
    const auth = { Authorization: `Bearer ${token}` };
    const a = await request(app)
      .post('/api/applications')
      .set(auth)
      .send({ description: JD, company: 'A', title: 'SDE' })
      .expect(201);
    await request(app)
      .post('/api/applications')
      .set(auth)
      .send({ description: JD, company: 'B', title: 'SDE' })
      .expect(201);

    const patched = await request(app)
      .patch(`/api/applications/${a.body._id}`)
      .set(auth)
      .send({ status: 'interview', notes: 'Round 1 on Monday' })
      .expect(200);
    expect(patched.body.status).toBe('interview');
    expect(patched.body.appliedAt).toBeTruthy();

    await request(app).patch(`/api/applications/${a.body._id}`).set(auth).send({ user: 'hacker' }).expect(400);

    const interviews = await request(app).get('/api/applications?status=interview').set(auth).expect(200);
    expect(interviews.body).toHaveLength(1);
    expect(interviews.body[0].description).toBeUndefined();

    await request(app).delete(`/api/applications/${a.body._id}`).set(auth).expect(204);
    const all = await request(app).get('/api/applications').set(auth).expect(200);
    expect(all.body).toHaveLength(1);
  });

  it("never exposes or changes another user's applications", async () => {
    const tokenA = await signup('a@example.com');
    const tokenB = await signup('b@example.com');
    const a = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ description: JD, company: 'A', title: 'SDE' })
      .expect(201);

    const asB = { Authorization: `Bearer ${tokenB}` };
    await request(app).get(`/api/applications/${a.body._id}`).set(asB).expect(404);
    await request(app).patch(`/api/applications/${a.body._id}`).set(asB).send({ status: 'offer' }).expect(404);
    await request(app).delete(`/api/applications/${a.body._id}`).set(asB).expect(404);
    const list = await request(app).get('/api/applications').set(asB).expect(200);
    expect(list.body).toHaveLength(0);
  });

  it('returns 400 for a malformed id', async () => {
    const token = await signup();
    await request(app).get('/api/applications/not-an-id').set('Authorization', `Bearer ${token}`).expect(400);
  });
});

describe('stats', () => {
  it('aggregates totals, statuses, response rate and top missing skills', async () => {
    const token = await signup();
    const auth = { Authorization: `Bearer ${token}` };
    for (const status of ['applied', 'interview', 'rejected', 'saved']) {
      await request(app)
        .post('/api/applications')
        .set(auth)
        .send({ description: JD, company: 'X', title: 'SDE', status })
        .expect(201);
    }

    const res = await request(app).get('/api/stats').set(auth).expect(200);
    expect(res.body.total).toBe(4);
    expect(res.body.byStatus).toEqual({ saved: 1, applied: 1, interview: 1, offer: 0, rejected: 1 });
    expect(res.body.responseRate).toBe(67); // 2 responses out of 3 sent
    expect(res.body.perWeek.reduce((n: number, w: { count: number }) => n + w.count, 0)).toBe(4);
    expect(res.body.topMissingSkills[0]).toEqual({ skill: expect.any(String), count: 4 });
  });

  it('returns zeros for a new user', async () => {
    const token = await signup();
    const res = await request(app).get('/api/stats').set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body).toMatchObject({ total: 0, avgScore: 0, responseRate: 0, perWeek: [], topMissingSkills: [] });
  });
});

describe('job connector', () => {
  const payload = {
    jobs: [
      {
        id: 1,
        url: 'https://remotive.com/remote-jobs/1',
        title: 'Junior Python Developer',
        company_name: 'Acme',
        tags: ['python'],
        publication_date: '2026-12-01T10:00:00',
        description: '<p>Python, REST APIs, MongoDB</p>',
      },
      {
        id: 2,
        url: 'https://remotive.com/remote-jobs/2',
        title: 'Frontend Intern',
        company_name: 'Beta',
        tags: ['react'],
        publication_date: '2026-12-02T10:00:00',
        description: '<p>React and TypeScript</p>',
      },
    ],
  };
  const fakeFetch = (async () => new Response(JSON.stringify(payload), { status: 200 })) as unknown as typeof fetch;

  it('upserts jobs without creating duplicates on re-run', async () => {
    const first = await runSync('python', fakeFetch);
    expect(first).toMatchObject({ fetched: 2, upserted: 2 });
    const second = await runSync('python', fakeFetch);
    expect(second).toMatchObject({ fetched: 2, upserted: 0 });
    expect(await Job.countDocuments()).toBe(2);
  });

  it('lists, searches and tracks a fetched job once', async () => {
    await runSync('python', fakeFetch);
    const token = await signup();
    const auth = { Authorization: `Bearer ${token}` };

    const list = await request(app).get('/api/jobs').set(auth).expect(200);
    expect(list.body.total).toBe(2);
    expect(list.body.items[0].title).toBe('Frontend Intern'); // newest first

    const search = await request(app).get('/api/jobs?q=python').set(auth).expect(200);
    expect(search.body.items).toHaveLength(1);

    const jobId = search.body.items[0]._id;
    const tracked = await request(app).post(`/api/jobs/${jobId}/track`).set(auth).expect(201);
    expect(tracked.body).toMatchObject({ company: 'Acme', title: 'Junior Python Developer' });
    expect(tracked.body.requiredSkills).toEqual(expect.arrayContaining(['Python', 'REST APIs', 'MongoDB']));

    await request(app).post(`/api/jobs/${jobId}/track`).set(auth).expect(409);
  });
});

describe('unknown routes', () => {
  it('returns JSON 404', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.error).toBe('Route not found');
  });
});
