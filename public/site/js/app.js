// The Codex website: which page shows for which address, the bar across the top, and who is signed in.
// Addresses are kept after the # (#/codex?q=fire), so the site works from any plain file host.
import { h, fill } from './dom.js';
import { session } from './api.js';

// page name -> the file that draws it (loaded the first time it is opened)
const PAGES = {
  '': () => import('./views/home.js'),
  codex: () => import('./views/codex.js'),
  signin: () => import('./views/signin.js'),
  profile: () => import('./views/profile.js'),
  chat: () => import('./views/chat.js'),
  invitations: () => import('./views/invitations.js'),
  support: () => import('./views/support.js'),
};
const NAV = [['codex', 'Codex'], ['profile', 'Profile'], ['chat', 'Chat'], ['invitations', 'Invitations'], ['support', 'Support']];

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const menuButton = document.getElementById('menu-button');
const topSearch = document.getElementById('top-search');
const topQ = document.getElementById('top-q');

// "#/codex/weapons/iron_sword?q=iron" -> { page: 'codex', parts: ['weapons', 'iron_sword'], query: { q: 'iron' } }
export function readAddress(hash = location.hash) {
  const [path, qs = ''] = hash.replace(/^#\/?/, '').split('?');
  const [page = '', ...parts] = path.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  return { page, parts, query: Object.fromEntries(new URLSearchParams(qs)) };
}
export function address(page, parts = [], query = {}) {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')).toString();
  return `#/${[page, ...parts].filter(Boolean).map(encodeURIComponent).join('/')}${qs ? `?${qs}` : ''}`;
}
// change the address without adding a step to Back (typing in the search box)
export const replaceAddress = (hash) => history.replaceState(null, '', hash);

let current = null; // the page showing: { page, leave?, update? }
let turn = 0;
async function show() {
  const at = readAddress();
  const my = ++turn;
  if (!PAGES[at.page]) { location.replace('#/'); return; }
  // the same page with new details (another search, another conversation) redraws itself
  if (current?.page === at.page && current.update) { current.update(at); mark(at); return; }
  let mod;
  try { mod = await PAGES[at.page](); } catch {
    if (my === turn) fill(view, h('section.page', null, h('h1', null, 'This page didn\'t load'), h('p', null, 'Check your connection, then ', h('a', { href: location.hash, on: { click: (e) => { e.preventDefault(); show(); } } }, 'try again'), '.')));
    return;
  }
  if (my !== turn) return;
  current?.leave?.();
  const page = mod.default(at);
  current = { page: at.page, ...page };
  fill(view, page.el);
  mark(at);
  window.scrollTo(0, 0);
  if (document.activeElement && document.activeElement !== document.body && !view.contains(document.activeElement)) view.focus({ preventScroll: true });
}

// the bar: which page is marked, the small search box (everywhere but the pages with their own), the menu
function mark(at) {
  document.title = `${current?.title?.() || 'Codex'} · Ascendant Realms`.replace(/^Codex · /, 'Codex of ');
  for (const a of nav.querySelectorAll('a[data-page]')) {
    if (a.dataset.page === at.page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  topSearch.hidden = at.page === '' || (at.page === 'codex' && !at.parts.length);
  closeMenu();
}
function drawNav(me) {
  const waiting = { invitations: me?.waiting?.invitations || 0, support: me?.waiting?.support || 0 };
  fill(nav, 
    ...NAV.map(([page, name]) => h('a', { href: address(page), 'data-page': page }, name,
      waiting[page] ? h('span.count', { title: `${waiting[page]} waiting` }, String(waiting[page])) : null)),
    me ? h('button.nav-user', { type: 'button', title: 'Sign out', on: { click: () => session.signOut() } }, me.account.username, h('span.nav-out', null, 'Sign out'))
      : h('a.nav-signin', { href: address('signin'), 'data-page': 'signin' }, 'Sign in'),
  );
  mark(readAddress());
}
const closeMenu = () => { nav.classList.remove('open'); menuButton.setAttribute('aria-expanded', 'false'); };
menuButton.addEventListener('click', () => menuButton.setAttribute('aria-expanded', String(nav.classList.toggle('open'))));
topSearch.addEventListener('submit', (e) => {
  e.preventDefault();
  location.hash = address('codex', [], { q: topQ.value.trim() });
  topQ.value = '';
});

window.addEventListener('hashchange', show);
// signing in or out redraws the bar, and the page too when it shows the account (a fresh count of
// what is waiting only redraws the bar)
let who;
session.watch((me) => {
  drawNav(me);
  const now = me ? `${me.account.username}|${me.limited || ''}` : '';
  if (now !== who && current?.account) { current.leave?.(); current = null; show(); }
  who = now;
});
drawNav(null);
show();
session.refresh();
// what is waiting (invitations, answers from Support) is looked at again when you come back to the tab
document.addEventListener('visibilitychange', () => { if (!document.hidden && session.me) session.refresh(); });
