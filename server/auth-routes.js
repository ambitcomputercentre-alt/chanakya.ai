import { HttpError, normalizeEmail } from './validate.js';
import {
  createAccount,
  loginWithPassword,
  getPublicUser,
  getStaffOverview,
  searchColleges,
} from './accounts.js';
import { createSession, deleteSession, requireAuth, requireRole, rateLimit, purgeExpiredSessions } from './auth.js';
import { db } from './db.js';

// Wrap a handler so thrown HttpErrors become clean JSON answers and anything unexpected
// becomes a generic 500 (details go to the server log, never to the browser).
export function safely(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message, field: err.field });
      }
      console.error('[api] unexpected error:', err);
      return res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
    }
  };
}

function loadUserRow(userId) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

export const handlers = {
  signup: safely(async (req, res) => {
    const { userId } = await createAccount(req.body || {});
    const session = createSession(userId);
    res.status(201).json({ ok: true, ...session, user: getPublicUser(loadUserRow(userId)) });
  }),

  login: safely(async (req, res) => {
    const { email, password } = req.body || {};
    const result = await loginWithPassword(email, String(password ?? ''));
    res.json({
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt,
      user: getPublicUser(loadUserRow(result.userId)),
    });
  }),

  logout: safely(async (req, res) => {
    deleteSession(req.token);
    res.json({ ok: true });
  }),

  me: safely(async (req, res) => {
    res.json({ ok: true, user: getPublicUser(loadUserRow(req.user.id)) });
  }),

  colleges: safely(async (req, res) => {
    res.json({ colleges: searchColleges(String(req.query?.q ?? '')) });
  }),

  staffOverview: safely(async (req, res) => {
    res.json({ ok: true, ...getStaffOverview(req.user.id) });
  }),
};

export function createAuthRouter(express) {
  const router = express.Router();
  const ip = (req) => req.ip || 'unknown';

  const signupLimit = rateLimit({
    windowMs: 60 * 60 * 1000, max: 15, keyFn: (req) => `signup:${ip(req)}`,
    message: 'Too many sign-ups from this network. Please try again in an hour.',
  });
  const loginLimitPerAccount = rateLimit({
    windowMs: 15 * 60 * 1000, max: 8,
    keyFn: (req) => `login:${ip(req)}:${normalizeEmail(req.body?.email)}`,
    message: 'Too many log-in attempts. Please wait 15 minutes and try again.',
  });
  const loginLimitPerIp = rateLimit({
    windowMs: 15 * 60 * 1000, max: 60, keyFn: (req) => `loginip:${ip(req)}`,
    message: 'Too many log-in attempts from this network. Please wait and try again.',
  });
  const collegeLimit = rateLimit({
    windowMs: 60 * 1000, max: 60, keyFn: (req) => `colleges:${ip(req)}`,
  });

  router.post('/api/auth/signup', signupLimit, handlers.signup);
  router.post('/api/auth/login', loginLimitPerIp, loginLimitPerAccount, handlers.login);
  router.post('/api/auth/logout', requireAuth, handlers.logout);
  router.get('/api/auth/me', requireAuth, handlers.me);
  router.get('/api/colleges', collegeLimit, handlers.colleges);
  router.get('/api/staff/overview', requireAuth, requireRole('staff'), handlers.staffOverview);

  // Tidy up old sessions now and then.
  purgeExpiredSessions();
  setInterval(purgeExpiredSessions, 6 * 60 * 60 * 1000).unref();

  return router;
}
