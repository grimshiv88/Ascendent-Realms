// Limits on how often something may be tried (guessing passwords, making accounts, asking for codes).
// The counts live in the database, so they hold on every API worker and on Vercel alike.
//
//   const r = await limits.hit('signin-ip', req.ip, limits.RULES.signinIp)  → { ok } or { error, wait }
//   await limits.peek(kind, key, rule)   the same check without counting a try
//   await limits.clear(kind, key)        forget the tries (a right password)
const db = require('./db');

const MIN = 60 * 1000;
// how many tries in how long, for each kind
const RULES = {
  signinIp: { n: 30, ms: 15 * MIN },     // sign-in attempts from one address
  signinFail: { n: 10, ms: 15 * MIN },   // wrong passwords or codes for one account
  signupIp: { n: 8, ms: 60 * MIN },      // new accounts from one address
  codeIp: { n: 15, ms: 15 * MIN },       // "Forgot password?", codes and appeals from one address
};

const waitText = (ms) => {
  const m = Math.ceil(ms / MIN);
  return `Too many tries. Please wait ${m} minute${m === 1 ? '' : 's'} and try again.`;
};

// (the computer the server runs on is never limited: tests and playing on your own computer)
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const free = (key) => !key || LOCAL.has(key);

// Count one try of `kind` for `key`; refused once the rule's count is passed inside its window.
async function hit(kind, key, rule, now = Date.now()) {
  if (free(key)) return { ok: true };
  const id = `${kind}:${String(key).slice(0, 200)}`;
  const { rows: [r] } = await db.run(
    `INSERT INTO rate_hits (key, start_at, n) VALUES (?, ?, 1)
     ON CONFLICT (key) DO UPDATE SET
       n = CASE WHEN rate_hits.start_at <= ? THEN 1 ELSE rate_hits.n + 1 END,
       start_at = CASE WHEN rate_hits.start_at <= ? THEN excluded.start_at ELSE rate_hits.start_at END
     RETURNING n, start_at`, id, now, now - rule.ms, now - rule.ms);
  // now and then, old counts are swept away (about one request in 200)
  if (Math.random() < 0.005) db.run('DELETE FROM rate_hits WHERE start_at < ?', now - 24 * 60 * MIN).catch(() => {});
  if (r.n > rule.n) { const wait = r.start_at + rule.ms - now; return { error: waitText(wait), wait }; }
  return { ok: true };
}

// Is `kind` for `key` already over its count? (nothing is counted)
async function peek(kind, key, rule, now = Date.now()) {
  if (free(key)) return { ok: true };
  const r = await db.get('SELECT n, start_at FROM rate_hits WHERE key = ?', `${kind}:${String(key).slice(0, 200)}`);
  if (r && r.start_at > now - rule.ms && r.n >= rule.n) { const wait = r.start_at + rule.ms - now; return { error: waitText(wait), wait }; }
  return { ok: true };
}

async function clear(kind, key) {
  if (!free(key)) await db.run('DELETE FROM rate_hits WHERE key = ?', `${kind}:${String(key).slice(0, 200)}`);
}

module.exports = { RULES, hit, peek, clear };
