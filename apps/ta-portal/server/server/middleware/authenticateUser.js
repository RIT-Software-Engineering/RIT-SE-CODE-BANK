const { randomBytes } = require('node:crypto');
const { prisma } = require('../database/prisma');

const sessions = new Map();
const lifetime = 8 * 60 * 60 * 1000;
const cookie = 'ta_portal_session';
const options = { httpOnly: true, secure: true, sameSite: 'lax', path: '/ta-portal-api' };

function startSession(req, res, username) {
  sessions.delete(req.cookies?.[cookie]);
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { username, expires: Date.now() + lifetime });
  res.cookie(cookie, token, { ...options, maxAge: lifetime });
}

setInterval(() => {
  for (const [token, session] of sessions) {
    if (session.expires <= Date.now()) sessions.delete(token);
  }
}, 15 * 60 * 1000).unref();

function logout(req, res) {
  sessions.delete(req.cookies?.[cookie]);
  res.clearCookie(cookie, options).sendStatus(204);
}

// Password logins establish their session in /db/login. Only the development
// picker may select an identity directly. Shibboleth must verify it upstream.
async function externalLogin(req, res) {
  const mode = process.env.LOGIN_MODE?.toLowerCase();
  const username = req.body?.username;
  if (!req.is('application/json') || typeof username !== 'string' || !username) {
    return res.status(400).json({ error: 'Username required' });
  }
  try {
    if (mode === 'shibb') {
      const { AUTH_URL, AUTH_COOKIE_NAME } = process.env;
      if (!AUTH_URL || !AUTH_COOKIE_NAME || !AUTH_URL.startsWith('https://')) {
        return res.status(503).json({ error: 'Shibboleth verification is unavailable' });
      }
      const ticket = req.cookies?.[AUTH_COOKIE_NAME];
      if (!ticket) return res.sendStatus(401);
      const response = await fetch(AUTH_URL + '/me', {
        headers: { cookie: AUTH_COOKIE_NAME + '=' + encodeURIComponent(ticket) },
        redirect: 'error', signal: AbortSignal.timeout(5000),
      });
      if (!response.ok || (await response.json()).user?.id !== username) return res.sendStatus(401);
    } else if (mode !== 'dev' || process.env.NODE_ENV === 'production') {
      return res.sendStatus(403);
    }
    const user = await prisma.user.findUnique({ where: { username }, select: { username: true } });
    if (!user) return res.sendStatus(401);
    startSession(req, res, user.username);
    return res.sendStatus(204);
  } catch (error) {
    console.error('Session verification failed:', error.message);
    return res.sendStatus(503);
  }
}

async function requireSession(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const session = sessions.get(req.cookies?.[cookie]);
  if (!session || session.expires <= Date.now()) return res.sendStatus(401);
  try {
    const user = await prisma.user.findUnique({
      where: { username: session.username },
      select: { username: true, role: true, employer: { select: { _count: { select: { jobPositions: true } } } } },
    });
    if (!user) return res.sendStatus(401);
    req.user = user;
    next();
  } catch (error) {
    console.error('Session lookup failed:', error.message);
    res.sendStatus(503);
  }
}

function requireOwner(req, res, next) {
  return requireSession(req, res, () => {
    const identifiers = [req.params.identifier, req.query.username, req.body?.username, req.query.expectedUser];
    if (identifiers.some(id => id !== undefined && id !== req.user.username)) return res.sendStatus(403);
    next();
  });
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'ADMIN') return res.status(403).json({ error: 'Administrator access required.' });
  next();
}

module.exports = { requireSession, requireOwner, requireAdmin, startSession, externalLogin, logout };
