import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User';
import { AuthedRequest, requireAuth, signToken, userIdOf } from '../middleware/auth';
import { HttpError } from '../middleware/errors';

const router = Router();

const registerBody = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128),
});
const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

function publicUser(u: { _id: unknown; name: string; email: string; resumeSkills: string[]; resumeText: string }) {
  return { id: String(u._id), name: u.name, email: u.email, resumeSkills: u.resumeSkills, hasResume: u.resumeText.length > 0 };
}

router.post('/register', async (req, res) => {
  const body = registerBody.parse(req.body);
  if (await User.exists({ email: body.email })) throw new HttpError(409, 'Email already registered');
  const passwordHash = await bcrypt.hash(body.password, 10);
  const user = await User.create({ name: body.name, email: body.email, passwordHash });
  res.status(201).json({ token: signToken(String(user._id)), user: publicUser(user) });
});

router.post('/login', async (req, res) => {
  const body = loginBody.parse(req.body);
  const user = await User.findOne({ email: body.email }).select('+passwordHash');
  // Same message for unknown email and wrong password, so attackers can't probe which emails exist.
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid email or password');
  }
  res.json({ token: signToken(String(user._id)), user: publicUser(user) });
});

router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const user = await User.findById(userIdOf(req));
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user: publicUser(user) });
});

export { publicUser };
export default router;
