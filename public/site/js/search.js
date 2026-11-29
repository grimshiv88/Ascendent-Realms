// Searching the Codex. Every word of the question must be found in an entry; where it is found
// decides how high the entry comes: the whole name, the start of the name, the start of a word in
// the name, anywhere in the name, then its kind, tags and text. A word of four letters or more may
// be one letter off a word of the name, so "exscalibur" still finds its sword.

const words = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);

// are a and b at most one letter apart (one changed, added or missing)?
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, slips = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++slips > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return slips + (a.length - i) + (b.length - j) <= 1;
}

function wordScore(w, e) {
  if (e.nameLow.startsWith(w)) return 60;
  if (e.nameWords.some((n) => n.startsWith(w))) return 45;
  if (e.nameLow.includes(w)) return 30;
  if (e.restLow.includes(w)) return 12;
  if (w.length >= 4 && e.nameWords.some((n) => near(w, n) || (n.length > w.length + 1 && near(w, n.slice(0, w.length))))) return 8;
  return 0;
}

// The entries that answer `q`, best first. `cat` narrows to one category. With no question, the
// category's entries in the order given by `sort`.
export function search(entries, q, { cat = null, sort = 'best' } = {}) {
  const asked = words(q || '');
  const whole = asked.join(' ');
  const out = [];
  for (const e of entries) {
    if (cat && e.cat !== cat) continue;
    e.nameWords ||= words(e.name);
    let score = 0;
    let found = true;
    for (const w of asked) {
      const s = wordScore(w, e);
      if (!s) { found = false; break; }
      score += s;
    }
    if (!found) continue;
    if (whole && e.nameWords.join(' ') === whole) score += 100;
    out.push({ e, score });
  }
  const byName = (a, b) => a.e.name.localeCompare(b.e.name);
  const byRank = (a, b) => (b.e.rank?.order ?? -1) - (a.e.rank?.order ?? -1) || byName(a, b);
  out.sort(sort === 'name' ? byName : sort === 'rank' ? byRank : (a, b) => b.score - a.score || a.e.name.length - b.e.name.length || byName(a, b));
  return out.map((r) => r.e);
}
