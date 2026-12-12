import { randomBytes, randomUUID, createHash, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db, transaction, audit } from './cms-db.mjs';
import { publicOrigin, problem, requireOrigin } from './http-utils.mjs';

const scrypt = promisify(scryptCallback);
const digest = text => createHash('sha256').update(text).digest('hex');
const secure = publicOrigin.startsWith('https://');
const cookieName = secure ? '__Host-psea-admin' : 'psea-admin';
const attempts = new Map();
export const setupToken = process.env.ADMIN_SETUP_TOKEN || randomBytes(32).toString('hex');
export const needsSetup = () => !db.prepare('SELECT id FROM users LIMIT 1').get();
export function session(req) {
  const token = req.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.prepare('SELECT users.id, users.email, users.role, sessions.csrf FROM sessions JOIN users ON users.id = sessions.user_id WHERE token = ? AND expires > ?')
    .get(digest(token), Date.now()) || null;
}
function setCookie(res, token, age) {
  res.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`);
}
function createSession(res, user) {
  const token = randomBytes(32).toString('hex'), csrf = randomBytes(24).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
  db.prepare('INSERT INTO sessions(token,user_id,csrf,expires) VALUES (?,?,?,?)').run(digest(token), user.id, csrf, Date.now() + 12 * 60 * 60 * 1000);
  setCookie(res, token, 43200);
  return { email: user.email, csrf, role: user.role || db.prepare('SELECT role FROM users WHERE id=?').get(user.id).role };
}
export function requireAdmin(req, mutation = false) {
  const user = session(req);
  if (!user) throw problem('Sign in to continue.', 401);
  if (mutation) {
    requireOrigin(req);
    if (req.headers['x-csrf-token'] !== user.csrf) throw problem('Refresh the admin dashboard and try again.', 403);
  }
  return user;
}
export async function authenticate(req, res, input, setup = false) {
  requireOrigin(req);
  const key = req.socket.remoteAddress;
  const now = Date.now();
  for (const [address, attempt] of attempts) if (attempt.until <= now) attempts.delete(address);
  const attempt = attempts.get(key) || { count: 0, until: now + 900000 };
  if (attempt.count >= 10) throw problem('Too many attempts. Try again in 15 minutes.', 429);
  attempt.count++; attempts.set(key, attempt);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  if (email.length > 254 || password.length > 1024) throw problem('Check your email and password.');
  if (setup) {
    if (!needsSetup() || typeof input.token !== 'string' || digest(input.token) !== digest(setupToken)) throw problem('The setup link is invalid or has already been used.', 403);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) throw problem('Use a valid email and a password of at least 12 characters.');
    const salt = randomBytes(16).toString('hex');
    const hash = (await scrypt(password, salt, 64)).toString('hex');
    const user = { id: randomUUID(), email };
    transaction(() => {
      if (!needsSetup()) throw problem('The administrator has already been created.', 409);
      db.prepare('INSERT INTO users(id,email,password,created) VALUES (?,?,?,?)').run(user.id, email, salt + ':' + hash, new Date().toISOString());
      db.prepare("UPDATE users SET role='owner' WHERE id=?").run(user.id);
      audit(email, 'admin.created', user.id);
    });
    attempts.delete(key);
    return createSession(res, user);
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const [salt, expected] = (user?.password || 'invalid:' + '00'.repeat(64)).split(':');
  const actual = await scrypt(password, salt, 64);
  if (!timingSafeEqual(Buffer.from(expected, 'hex'), actual) || !user) throw problem('The email or password is incorrect.', 401);
  attempts.delete(key);
  audit(email, 'admin.login', user.id);
  return createSession(res, user);
}
export function logout(req, res) {
  const user = requireAdmin(req, true);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND csrf = ?').run(user.id, user.csrf);
  setCookie(res, '', 0);
}
