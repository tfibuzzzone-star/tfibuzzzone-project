import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { filmBySlug, languages } from './src/catalog.js';

const deriveKey = promisify(scrypt);
const sessionAge = 30 * 24 * 60 * 60;
const emptyState = () => ({ list: [], progress: {} });

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function reply(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(data));
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function sessionCookie(request, token, age) {
  const secure = request.socket.encrypted || request.headers['x-forwarded-proto'] === 'https';
  return 'tbz_session=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');
}

function sessionToken(request) {
  return /(?:^|;\s*)tbz_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.cookie ?? '')?.[1];
}

function requireEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RequestError(400, 'Enter a valid email address.');
  }
  return email;
}

async function readBody(request) {
  if (!(request.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new RequestError(415, 'Expected a JSON request.');
  }
  if (request.headers['sec-fetch-site'] === 'cross-site') {
    throw new RequestError(403, 'This request must come from TBZ OTT.');
  }

  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (Buffer.byteLength(text) > 24_000) throw new RequestError(413, 'This request is too large.');
  }
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new RequestError(400, 'Invalid request data.');
  }
}

function cleanProgress(value) {
  if (!value || !Number.isFinite(value.currentTime) || !Number.isFinite(value.duration) ||
      value.duration < 1 || value.duration > 86_400) return null;
  const updatedAt = value.updatedAt > 0 && value.updatedAt <= Date.now() + 60_000
    ? Math.floor(value.updatedAt) : Date.now();
  return {
    currentTime: Math.min(value.duration, Math.max(0, value.currentTime)),
    duration: value.duration,
    updatedAt,
  };
}

export function createAccountApi(filename = process.env.TBZ_DB_PATH || 'data/tbz.sqlite') {
  if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS watchlist (
      account_id INTEGER NOT NULL REFERENCES accounts(id), slug TEXT NOT NULL,
      PRIMARY KEY (account_id, slug)
    );
    CREATE TABLE IF NOT EXISTS watch_progress (
      account_id INTEGER NOT NULL REFERENCES accounts(id), slug TEXT NOT NULL, position REAL NOT NULL,
      duration REAL NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (account_id, slug)
    );
    CREATE TABLE IF NOT EXISTS language_alerts (
      email TEXT NOT NULL, language TEXT NOT NULL, created_at INTEGER NOT NULL,
      PRIMARY KEY (email, language)
    );
  `);

  const queries = {
    account: db.prepare('SELECT * FROM accounts WHERE email = ?'),
    createAccount: db.prepare('INSERT INTO accounts (email, salt, password) VALUES (?, ?, ?)'),
    session: db.prepare('SELECT a.id, a.email FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token = ? AND s.expires > ?'),
    createSession: db.prepare('INSERT INTO sessions VALUES (?, ?, ?)'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
    expireSessions: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
    list: db.prepare('SELECT slug FROM watchlist WHERE account_id = ? ORDER BY rowid DESC'),
    add: db.prepare('INSERT OR IGNORE INTO watchlist VALUES (?, ?)'),
    remove: db.prepare('DELETE FROM watchlist WHERE account_id = ? AND slug = ?'),
    progress: db.prepare('SELECT slug, position AS currentTime, duration, updated_at AS updatedAt FROM watch_progress WHERE account_id = ?'),
    saveProgress: db.prepare(`
      INSERT INTO watch_progress VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(account_id, slug) DO UPDATE
      SET position=excluded.position, duration=excluded.duration, updated_at=excluded.updated_at
      WHERE excluded.updated_at >= watch_progress.updated_at
    `),
    alert: db.prepare('INSERT OR IGNORE INTO language_alerts VALUES (?, ?, ?)'),
  };
  const limits = new Map();

  function rateLimit(request) {
    const now = Date.now();
    for (const [key, record] of limits) if (record.expires <= now) limits.delete(key);
    const key = request.socket.remoteAddress;
    const record = limits.get(key) ?? { attempts: 0, expires: now + 10 * 60_000 };
    if (++record.attempts > 50) throw new RequestError(429, 'Too many requests. Try again in a few minutes.');
    limits.set(key, record);
  }

  function readState(id) {
    return {
      list: queries.list.all(id).map(item => item.slug),
      progress: Object.fromEntries(queries.progress.all(id).map(({ slug, ...entry }) => [slug, entry])),
    };
  }

  function saveProgress(id, slug, entry) {
    const value = cleanProgress(entry);
    if (value && filmBySlug(slug)) {
      queries.saveProgress.run(id, slug, value.currentTime, value.duration, value.updatedAt);
    }
  }

  function mergeGuest(id, guest) {
    if (!guest || typeof guest !== 'object') return;
    db.exec('BEGIN');
    try {
      if (Array.isArray(guest.list)) {
        for (const slug of guest.list) if (filmBySlug(slug)) queries.add.run(id, slug);
      }
      for (const [slug, entry] of Object.entries(guest.progress ?? {})) saveProgress(id, slug, entry);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  async function signIn(request, response, body) {
    rateLimit(request);
    const email = requireEmail(body.email);
    const { password, mode } = body;
    if (!['register', 'signin'].includes(mode) || typeof password !== 'string' ||
        password.length > 128 || (mode === 'register' && password.length < 12)) {
      throw new RequestError(400, 'Use a password between 12 and 128 characters.');
    }
    let account = queries.account.get(email);
    const salt = account?.salt ?? randomBytes(16).toString('hex');
    const key = await deriveKey(password, salt, 64);
    if (mode === 'register') {
      let result;
      try {
        result = queries.createAccount.run(email, salt, key.toString('hex'));
      } catch (error) {
        if (queries.account.get(email)) throw new RequestError(409, 'An account already exists. Sign in instead.');
        throw error;
      }
      account = { id: result.lastInsertRowid, email };
    } else if (!account || !timingSafeEqual(key, Buffer.from(account.password, 'hex'))) {
      throw new RequestError(401, 'The email or password is incorrect.');
    }

    mergeGuest(account.id, body.guest);
    const token = randomBytes(32).toString('hex');
    const prior = sessionToken(request);
    if (prior) queries.deleteSession.run(hashToken(prior));
    queries.expireSessions.run(Date.now());
    queries.createSession.run(hashToken(token), account.id, Date.now() + sessionAge * 1000);
    response.setHeader('Set-Cookie', sessionCookie(request, token, sessionAge));
    reply(response, 200, { user: { email: account.email }, state: readState(account.id) });
  }

  return async function handleApi(request, response, pathname) {
    const token = sessionToken(request);
    const account = token ? queries.session.get(hashToken(token), Date.now()) : null;
    try {
      if (pathname === '/api/session' && request.method === 'GET') {
        return reply(response, 200, {
          user: account ? { email: account.email } : null,
          state: account ? readState(account.id) : emptyState(),
        });
      }
      if (request.method === 'POST' && pathname === '/api/auth') {
        return await signIn(request, response, await readBody(request));
      }
      if (request.method === 'POST' && pathname === '/api/signout') {
        await readBody(request);
        if (token) queries.deleteSession.run(hashToken(token));
        response.setHeader('Set-Cookie', sessionCookie(request, '', 0));
        return reply(response, 200, {});
      }
      if (request.method === 'POST' && pathname === '/api/language-alerts') {
        rateLimit(request);
        const { email, language } = await readBody(request);
        if (!Object.hasOwn(languages, language)) throw new RequestError(400, 'Choose a supported language.');
        queries.alert.run(requireEmail(email), language, Date.now());
        return reply(response, 200, { saved: true });
      }
      if (request.method === 'PUT' && pathname === '/api/state') {
        if (!account) throw new RequestError(401, 'Sign in to sync this change.');
        const { kind, slug, saved, progress } = await readBody(request);
        if (!filmBySlug(slug)) throw new RequestError(404, 'Film not found.');
        if (kind === 'list' && typeof saved === 'boolean') {
          (saved ? queries.add : queries.remove).run(account.id, slug);
        } else if (kind === 'progress' && cleanProgress(progress)) {
          saveProgress(account.id, slug, progress);
        } else {
          throw new RequestError(400, 'Invalid viewing activity.');
        }
        return reply(response, 200, { saved: true });
      }
      reply(response, 404, { error: 'Endpoint not found.' });
    } catch (error) {
      if (response.destroyed) return;
      if (!(error instanceof RequestError)) console.error(error);
      reply(response, error.status ?? 500, { error: error.status ? error.message : 'TBZ OTT could not save this request.' });
    }
  };
}
