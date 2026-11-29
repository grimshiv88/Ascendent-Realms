// Talks to the game's server with the same sign-in as the game itself: signed in to the game in
// this browser, you are signed in here too (and the other way round).
const TOKEN_KEY = 'ar.token';

const store = (kind) => { try { return window[kind]; } catch { return null; } };
export const token = {
  get() { try { return store('sessionStorage')?.getItem(TOKEN_KEY) || store('localStorage')?.getItem(TOKEN_KEY) || null; } catch { return null; } },
  set(value, remember) {
    this.remove();
    try { (remember ? store('localStorage') : store('sessionStorage'))?.setItem(TOKEN_KEY, value); } catch { /* storage blocked: signed in until the page closes */ }
    held = value;
  },
  remove() { held = null; for (const k of ['localStorage', 'sessionStorage']) { try { store(k)?.removeItem(TOKEN_KEY); } catch { /* blocked */ } } },
};
let held = null; // the token when the browser won't store anything

// Thrown for every failed request; `status` 0 means the server couldn't be reached at all
export class ApiError extends Error {
  constructor(message, status, data = {}) { super(message); this.status = status; this.data = data; }
}

export async function api(path, body) {
  const t = token.get() || held;
  let res;
  try {
    res = await fetch(`../api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) },
      body: body && JSON.stringify(body),
    });
  } catch { throw new ApiError('The game\'s server can\'t be reached. Check your connection and try again.', 0); }
  const json = (res.headers.get('content-type') || '').includes('json');
  // a page that isn't the game's answer (a static copy of the site, with no server behind it)
  if (!json) throw new ApiError('This copy of the Codex has no game server behind it, so accounts don\'t work here.', 0);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && t) { token.remove(); session.set(null); }
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status, data);
  return data;
}

// Who is signed in, for every page: null, or what /api/site/me says (`limited` when the account
// can't use the game yet, for example before its email is confirmed)
const listeners = new Set();
export const session = {
  me: null,
  ready: false,
  set(me) { this.me = me; this.ready = true; for (const fn of listeners) fn(me); },
  watch(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  // ask the server again (after signing in, or when something that is counted may have changed)
  async refresh() {
    if (!(token.get() || held)) { this.set(null); return null; }
    try { this.set(await api('site/me')); } catch (e) {
      if (e.status === 403) {
        // signed in, but not let into the game (email not confirmed, the Terms not accepted yet, or banned): Support still works
        const who = await api('me').catch(() => null);
        this.set(who ? { limited: e.message, needsTerms: !!e.data.needsTerms, account: { username: who.account.username }, waiting: {} } : null);
      } else if (e.status !== 401) this.set(this.me); // the server is away: keep what is known
    }
    return this.me;
  },
  async signOut() {
    await api('signout', {}).catch(() => {});
    token.remove();
    this.set(null);
  },
};
