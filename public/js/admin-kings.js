// The Admin Board's "Kings & dragons" tab (admin.html): every crown and every dragon in one place, with
// their health, strength, level, stats and where they are, and the owner's changes to them
// (server/adminkings.js). Every change is written in the admin log.
//   - Kings of the classes: one for the players and one for the monsters in each class (number 1 in
//     the class, above level 1000); until someone is, who leads. Change their level and stats here,
//     everything else on their card.
//   - The Monster Kings' thrones: the NPC King's name, level, health, strength, ATK and DEF, the
//     Overlords, the court's title, castle name, weapon, Unique power and skills; fill an empty throne.
//   - The King of the Wild Dragons and the great beasts: everything on their cards (numbers, breath,
//     temper, taming, colours, drops, lairs); bring a slain one back to life.
//   - Dragons and wyverns players own: level, EXP, name, heal.
const $ = (id) => document.getElementById(id);
import { esc } from './esc.mjs';
import { BEAST_EDITS } from './data/beasts.mjs';
const nice = (s) => String(s || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const big = (n) => Number(n || 0).toLocaleString();
const STATS = [['str', 'STR'], ['agi', 'AGI'], ['dex', 'DEX'], ['sta', 'STA'], ['int', 'INT']];
const board = () => window.adminBoard;
let data = null;

const place = (w) => (w ? `${esc(w.land || 'the wilds')} · X ${w.x}, Z ${w.z}` : '<span class="quiet">not known</span>');
const look = (id, text) => (id ? `<button type="button" class="link" data-look="${id}">${esc(text)}</button>` : esc(text));
const fold = (title, body) => `<details class="kd-edit"><summary>${title}</summary>${body}</details>`;

// ---------- Kings of the classes ----------
function leader(p, side) {
  if (!p) return `<span class="quiet">No ${side} in this class yet.</span>`;
  const crown = p.king ? '<span class="tag">👑 King</span>' : `<span class="tag bad">not King yet</span>`;
  return `<div>${look(p.id, p.name)} ${crown}</div>
    <div class="quiet">Lv ${p.level} ${esc(nice(p.race))} · ${esc(p.username)}${p.king ? '' : ` · leads the class (King from Lv ${data.kingLevel + 1})`}</div>
    <div class="kd-nums"><span>HP <b>${big(p.hp)}</b>/${big(p.maxHp)}</span><span>ATK <b>${big(p.atk)}</b></span><span>EATK <b>${big(p.matk)}</b></span><span>DEF <b>${big(p.def)}</b></span></div>
    <div class="kd-nums">${STATS.map(([k, n]) => `<span>${n} <b>${big(p.stats[k])}</b></span>`).join('')}${p.unspent ? `<span>unspent <b>${p.unspent}</b></span>` : ''}</div>
    <div class="quiet">Where: ${place(p.where)}</div>
    ${fold('Change', `<form class="statgrid" data-form="leader" data-id="${p.id}">
      <label>Level <input name="level" type="number" min="1" max="10000" value="${p.level}"></label>
      ${STATS.map(([k, n]) => `<label>${n} <input name="${k}" type="number" min="0" max="1000000" value="${p.stats[k] ?? 0}"></label>`).join('')}
      <label class="kd-check"><input type="checkbox" name="heal"> Heal fully</label>
      <div class="row"><button class="primary" type="submit">Save</button><button type="button" data-look="${p.id}">Their full card</button></div></form>`)}`;
}
const classKings = () => `<div class="card kd-wide">
  <h2>Kings of the classes</h2>
  <p class="quiet">One King for the players and one for the monsters in every class: whoever is number 1 in the class (by level, then EXP) once they are above level ${data.kingLevel}. Until then, the one who leads is shown. Click a name to open their card.</p>
  <div class="tablewrap"><table><thead><tr><th>Class</th><th>Players' King</th><th>Monsters' King</th></tr></thead><tbody>
  ${data.classKings.map((k) => `<tr><td><b>${esc(k.name)}</b></td><td>${leader(k.player, 'player')}</td><td>${leader(k.monster, 'monster')}</td></tr>`).join('')}
  </tbody></table></div></div>`;

// ---------- the Monster Kings' thrones ----------
function throne(t) {
  const k = t.king;
  const status = t.empty ? `<span class="tag bad">Throne empty</span> <span class="quiet">a King sits it again ${new Date(t.backAt).toLocaleString()}</span>`
    : k.npc ? '<span class="tag">NPC King</span>' : '<span class="tag">👑 a player</span>';
  // the words about the court (any King), then the NPC King's numbers and the Overlords
  const looks = `<h4>The court</h4><div class="statgrid">
        <label>Title <input name="l_title" maxlength="60" value="${esc(t.title)}"></label>
        <label>Castle <input name="l_castle" maxlength="60" value="${esc(t.castle)}"></label>
        <label class="kd-wide2">Weapon <input name="l_weapon" maxlength="80" value="${esc(t.weapon)}"></label>
      </div>
      <label>Unique power <textarea name="l_unique" maxlength="200" rows="2">${esc(t.unique)}</textarea></label>
      <label>Skills <span class="quiet">(one a line, up to 8)</span><textarea name="l_skills" rows="6">${esc(t.skills.join('\n'))}</textarea></label>`;
  const npcKing = k.npc ? `<h4>The King</h4><div class="statgrid">
        <label>King's name <input name="name" maxlength="40" value="${esc(k.name)}"></label>
        <label>Level <input name="level" type="number" min="1" max="10000" value="${k.level}"></label>
        <label>Health <span class="quiet">(empty: the usual)</span> <input name="hp" type="number" min="1" max="1000000000000" value="${k.hp || ''}" placeholder="${big(k.maxHp)}"></label>
        <label>Strength × <input name="str" type="number" min="0.1" max="1000" step="0.1" value="${k.str}"></label>
        <label>ATK <span class="quiet">(empty: by level)</span> <input name="atk" type="number" min="1" max="1000000000" value="${k.atkSet || ''}" placeholder="${big(k.atk)}"></label>
        <label>DEF <span class="quiet">(empty: by level)</span> <input name="def" type="number" min="1" max="1000000000" value="${k.defSet || ''}" placeholder="${big(k.def)}"></label>
      </div>
      <h4>Overlords <span class="quiet">(name, level)</span></h4>
      <div class="kd-overlords">${t.overlords.map((o, i) => o.player ? `<div class="quiet">${esc(o.name)} (a player) Lv ${o.level}</div>`
        : `<div class="kd-over"><input name="o${i}name" maxlength="40" value="${esc(o.name.replace(/^Overlord /, ''))}" aria-label="Overlord's name"><input name="o${i}level" type="number" min="1" max="10000" value="${o.level}" aria-label="Level"></div>`).join('')}</div>` : '';
  const edit = fold(k.npc ? 'Change the King, the Overlords and the court' : 'Change the court', `<form data-form="court" data-race="${esc(t.race)}">
      ${looks}${npcKing}
      <div class="row" style="margin-top:8px"><button class="primary" type="submit">Save</button></div></form>`)
    + `<div class="row" style="margin-top:6px">${t.empty ? `<button type="button" data-refill="${esc(t.race)}">Fill the throne now</button>` : ''}${!k.npc ? `${k.id ? `<button type="button" data-look="${k.id}">Change them on their card</button>` : ''}<button type="button" class="danger" data-king="${esc(t.race)}">Put the first King back</button>` : ''}</div>`;
  return `<div class="kd-item">
    <h3>${esc(t.title)} <span class="quiet">· ${esc(t.castle)}</span>${t.changed ? '<span class="tag">changed</span>' : ''}</h3>
    <div>${look(k.id, k.name)} ${status}</div>
    <div class="kd-nums"><span>Lv <b>${k.level}</b></span>${k.npc ? `<span>HP <b>${big(k.maxHp)}</b></span>` : ''}<span>Strength <b>×${k.str}</b></span>${k.npc ? `<span>ATK ${k.atkSet ? '' : 'about '}<b>${big(k.atk)}</b></span>` : ''}<span>DEF <b>${big(k.def)}</b></span></div>
    <div class="quiet">${esc(t.weapon)} · Unique: ${esc(t.unique)}</div>
    <div class="quiet">Skills: ${t.skills.map(esc).join(', ')}</div>
    <div class="quiet">Overlords: ${t.overlords.map((o) => `${esc(o.name)} Lv ${o.level}`).join(', ')}</div>
    ${t.challenge ? `<div class="quiet">Challenged by ${esc(t.challenge.by)} (Lv ${t.challenge.level})${t.challenge.answered ? ', accepted' : ', waiting for an answer'}</div>` : ''}
    <div class="quiet">Castle: ${place(t.where)}</div>
    ${edit}</div>`;
}
const thrones = () => `<div class="card kd-wide">
  <h2>Monster Kings' thrones</h2>
  <p class="quiet">The six Monster Kings, one for each monster race, in their castles. A King you change here takes it at once in every game where the castle is loaded (Overlords: the next time the castle is loaded). A player King is changed on their own card.</p>
  <div class="kd-grid">${data.thrones.map(throne).join('')}</div></div>`;

// ---------- the great beasts ----------
// Everything on a beast's card can be changed: its name and levels, its health, attack and defence
// (by its level, or set outright), how it flies and fights, its breath and temper, whether it can be
// tamed, its colours, its drops and where its lairs are. The server checks it all (data/beasts.mjs
// cleanBeastRule) and every open game has it within seconds.
const PARTS = { scales: 'Scales', belly: 'Belly', wing: 'Wings', horn: 'Horns', eye: 'Eyes', spine: 'Spines', body: 'Body', glow: 'Glow', crown: 'Crown', pearl: 'Pearl' };
const COLS = { look: ['name', 'title'], strength: ['lo', 'hi', 'hpMul', 'atkMul', 'hp', 'atk', 'def'], moves: ['fly', 'cruise', 'circle', 'notice', 'range', 'size'], ways: ['returns', 'tame'] };
const STEP = { hpMul: 0.1, atkMul: 0.1, fly: 0.5, size: 0.05 };
function field(b, k) {
  const f = BEAST_EDITS[k];
  if (!b.fields.includes(k)) return '';
  if (f.text) return `<label>${f.label} <input name="${k}" maxlength="${f.max}" value="${esc(b[k] || '')}"></label>`;
  const v = k === 'lo' ? b.levels[0] : k === 'hi' ? b.levels[1] : b[k];
  // (HP, ATK and DEF: empty is "from its level", and shows that number at its highest level)
  const outright = k === 'hp' || k === 'atk' || k === 'def';
  const label = outright ? `${f.label} <span class="quiet">(empty: by level)</span>` : k === 'fly' ? `${f.label} <span class="quiet">= ${Math.round(b.fly * 3.6)} km/h</span>` : k === 'tame' ? `${f.label} <span class="quiet">(0: never)</span>` : f.label;
  return `<label>${label} <input name="${k}" type="number" min="${f.min}" max="${f.max}" step="${STEP[k] || 1}" value="${outright && !v ? '' : v ?? ''}"${outright ? ` placeholder="${big(b.high[k])}"` : ''}></label>`;
}
const dropRow = (d = { item: '', chance: 1, min: 1, max: 1 }) => `<div class="kd-drop">
  <input name="dItem" list="kd-items" value="${esc(d.name || '')}" placeholder="Item" aria-label="Item">
  <input name="dChance" type="number" min="0.1" max="100" step="0.1" value="${Math.round(d.chance * 1000) / 10}" aria-label="Chance %">
  <input name="dMin" type="number" min="1" max="999" value="${d.min}" aria-label="Fewest">
  <input name="dMax" type="number" min="1" max="999" value="${d.max}" aria-label="Most">
  <button type="button" class="kd-x" data-drop-off title="Take this drop off">✕</button></div>`;
function beast(b) {
  const lv = b.levels[0] === b.levels[1] ? `Lv ${b.levels[0]}` : `Lv ${b.levels[0]}-${b.levels[1]}`;
  const range = (k) => (b.low[k] === b.high[k] ? big(b.low[k]) : `${big(b.low[k])}-${big(b.high[k])}`);
  const group = (title, keys) => { const inner = keys.map((k) => field(b, k)).join(''); return inner ? `<h4>${title}</h4><div class="statgrid">${inner}</div>` : ''; };
  return `<div class="kd-item${b.king ? ' kd-king' : ''}">
    <h3>${b.king ? '👑 ' : ''}${esc(b.name)}${b.title ? ` <span class="quiet">· ${esc(b.title)}</span>` : ''}${b.changed ? '<span class="tag">changed</span>' : ''}</h3>
    <div class="kd-nums"><span><b>${lv}</b></span><span>HP <b>${range('hp')}</b></span><span>ATK <b>${range('atk')}</b></span><span>DEF <b>${range('def')}</b></span><span>Speed <b>${Math.round(b.fly * 3.6)}</b> km/h</span></div>
    <div class="kd-nums"><span>Health <b>×${b.hpMul}</b></span><span>Strength <b>×${b.atkMul}</b></span>${b.size !== 1 ? `<span>Size <b>×${b.size}</b></span>` : ''}<span>Comes back after <b>${b.returns >= 120 ? `${Math.round(b.returns / 6) / 10} h` : `${b.returns} min`}</b></span></div>
    <div class="quiet">${esc(nice(b.shape))}${b.breath ? ` · breathes ${esc(b.breath)}` : ' · breathes nothing'}${b.peaceful || b.spirit ? ' · never strikes first' : ''}${b.tame ? ` · a Dragon Bridle holds ${b.tame}%` : ' · can never be tamed'}</div>
    <div class="quiet">Drops: ${b.drops.map((d) => `${esc(d.name)} ${d.min === d.max ? d.min : `${d.min}-${d.max}`}${d.chance < 1 ? ` (${Math.round(d.chance * 1000) / 10}%)` : ''}`).join(', ') || 'nothing'}</div>
    <div class="quiet">${b.lairs.length === 1 ? 'Lair' : `${b.lairs.length} lairs`}: ${b.lairs.map((L) => `${place(L)}${L.moved ? ' (moved)' : ''}`).join('; ')}</div>
    ${fold('Change', `<form data-form="beast" data-id="${esc(b.id)}">
      ${group('Name', COLS.look)}${group('Level and strength', COLS.strength)}
      <p class="quiet kd-note">HP, ATK and DEF left empty come from its level (and Health × or Strength ×). A number there is what it has at every level.</p>
      ${group('How it flies and hunts', COLS.moves)}
      <h4>Its ways</h4><div class="statgrid">
        <label>Breathes <select name="breath">${data.breaths.map((x) => `<option value="${x}"${(b.breath || 'none') === x ? ' selected' : ''}>${x === 'none' ? 'nothing' : x}</option>`).join('')}</select></label>
        ${b.spirit ? '' : `<label class="kd-check kd-wide2"><input type="checkbox" name="peaceful"${b.peaceful ? ' checked' : ''}> Never strikes first</label>`}
        ${field(b, 'returns')}${field(b, 'tame')}
      </div>${b.tameable ? '' : '<p class="quiet kd-note">There is no saddle for this one, so it can never be tamed.</p>'}
      <h4>Colours</h4><div class="kd-colours">${Object.entries(b.colors).map(([k, c]) => `<label><input type="color" name="c_${k}" value="${esc(c)}"> ${PARTS[k] || nice(k)}</label>`).join('')}</div>
      <h4>Drops <span class="quiet">(each time it is slain)</span></h4><div class="kd-drop kd-head quiet"><span>Item</span><span>Chance %</span><span>Fewest</span><span>Most</span><span></span></div><div class="kd-drops">${b.drops.map(dropRow).join('')}</div>
      <button type="button" data-drop-add>+ Add a drop</button>
      <h4>${b.lairs.length === 1 ? 'Lair' : 'Lairs'}</h4><div class="kd-lairs">${b.lairs.map((L) => `<div class="statgrid" data-lair="${esc(L.id)}"><label>X <input name="lx" type="number" step="1" value="${L.x}" placeholder="${L.start.x}"></label><label>Z <input name="lz" type="number" step="1" value="${L.z}" placeholder="${L.start.z}"></label><div class="quiet">${L.moved ? `Moved. Its own place: X ${L.start.x}, Z ${L.start.z}` : esc(L.land || '')}</div></div>`).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="primary" type="submit">Save</button>${b.changed ? `<button type="button" data-reset="${esc(b.id)}">Back to the starting numbers</button>` : ''}</div></form>`)}
    <div class="row" style="margin-top:6px"><button type="button" data-revive="${esc(b.id)}">Bring back to life</button></div></div>`;
}
const beasts = () => {
  const order = [...data.beasts].sort((a, b) => b.king - a.king);
  const rv = data.revive;
  return `<div class="card kd-wide">
  <h2>The King of the Wild Dragons and the great beasts</h2>
  <p class="quiet">Dragons, wyverns and the Tide Warden. Each game draws its own copy at the lair, so how hurt one is right now differs from player to player: these are the numbers each one starts with. A change reaches every open game within a few seconds: the ones flying now take their new numbers at once (keeping how hurt they are). "Bring back to life" fills a slain one's empty lair at once in every game.${rv ? ` Last brought back: ${esc(rv.kind === 'all' ? 'every great beast' : data.beasts.find((b) => b.id === rv.kind)?.name || rv.kind)}, ${new Date(rv.at).toLocaleString()}.` : ''}</p>
  <div class="row" style="margin-bottom:10px"><button type="button" data-revive="all">Bring every slain great beast back</button></div>
  <div class="kd-grid">${order.map(beast).join('')}</div>
  <datalist id="kd-items">${data.items.map((i) => `<option value="${esc(i.name)}">`).join('')}</datalist></div>`;
};

// ---------- dragons players own ----------
const owned = () => `<div class="card kd-wide">
  <h2>Dragons and wyverns players own</h2>
  <p class="quiet">Every tamed or hatched dragon and wyvern. A change reaches its owner's game at once.</p>
  ${data.owned.length ? `<div class="tablewrap"><table><thead><tr><th>Dragon</th><th>Owner</th><th>Level</th><th>Health</th><th>ATK · DEF · speed</th><th>Nature, skills, order</th><th>Where</th><th></th></tr></thead><tbody>
  ${data.owned.map((d) => d.young ? `<tr><td><b>${esc(d.name)}</b>${d.n > 1 ? ` ×${d.n}` : ''}</td><td>${look(d.ownerId, d.owner)} <span class="quiet">${esc(d.character)}</span></td><td colspan="5" class="quiet">A hatchling: it grows into a dragon after 45 minutes with them.</td><td></td></tr>`
    : `<tr><td><b>${esc(d.name)}</b><div class="quiet">${esc(d.kind)}</div></td><td>${look(d.ownerId, d.owner)} <div class="quiet">${esc(d.character)}</div></td>
      <td>${d.level}<div class="quiet">${big(d.exp)} EXP</div></td><td>${big(d.hp)}/${big(d.maxHp)}</td><td>${big(d.atk)} · ${big(d.def)} · ×${d.speed}</td>
      <td class="quiet">${esc(d.nature)}<br>${d.skills.map(esc).join(', ')}<br>${esc(d.order)}</td><td class="quiet">${esc(d.where)}</td>
      <td>${fold('Change', `<form data-form="dragon" data-id="${d.ownerId}" data-item="${esc(d.item)}" class="statgrid">
        <label>Name <input name="name" maxlength="24" value="${esc(d.name === d.kind || d.name.startsWith('Tamed ') ? '' : d.name)}" placeholder="(no name)"></label>
        <label>Level <input name="level" type="number" min="1" max="999" value="${d.level}"></label>
        <label>EXP <input name="exp" type="number" min="0" value="${d.exp}"></label>
        <label class="kd-check"><input type="checkbox" name="heal"> Heal fully</label>
        <div class="row"><button class="primary" type="submit">Save</button></div></form>
        <div class="row" style="margin-top:6px"><button type="button" data-pet="call" data-id="${d.ownerId}" data-item="${esc(d.item)}">Call it to them</button><button type="button" data-pet="home" data-id="${d.ownerId}" data-item="${esc(d.item)}">Send it home</button><button type="button" class="danger" data-pet="take" data-id="${d.ownerId}" data-item="${esc(d.item)}">Take it away</button></div>`)}</td></tr>`).join('')}
  </tbody></table></div>` : '<p class="quiet">Nobody owns a dragon or a wyvern yet.</p>'}</div>`;

function show(d) {
  data = d;
  // (what is unfolded stays unfolded while the board is drawn again)
  const openForms = [...$('kd').querySelectorAll('details.kd-edit[open] form')].map((f) => `${f.dataset.form}:${f.dataset.id || f.dataset.race}:${f.dataset.item || ''}`);
  $('kd').innerHTML = `${beasts()}${thrones()}${classKings()}${owned()}`;
  for (const f of $('kd').querySelectorAll('details.kd-edit form')) if (openForms.includes(`${f.dataset.form}:${f.dataset.id || f.dataset.race}:${f.dataset.item || ''}`)) f.closest('details').open = true;
}
async function draw() {
  if (!$('kd').innerHTML) $('kd').innerHTML = '<p class="quiet">Loading…</p>';
  show(await board().call('api/admin/kingsdragons'));
}
window.adminKings = { draw };

const go = async (path, body, done, ask) => {
  if (ask && !confirm(ask)) return;
  try { const r = await board().call(path, body); board().say(done, true); if (r.beasts) show(r); else await draw(); } catch (err) { board().say(err.message); }
};
const val = (f, k) => f.elements[k]?.value;

$('kd').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form;
  if (kind === 'beast') {
    const b = data.beasts.find((x) => x.id === f.dataset.id);
    const body = { id: b.id, breath: val(f, 'breath'), colors: {}, lairs: {} };
    for (const k of b.fields) if (f.elements[k]) body[k] = val(f, k);
    for (const k of ['hp', 'atk', 'def']) if (body[k] === '') body[k] = 0; // (empty: by its level again)
    if (f.elements.peaceful) body.peaceful = f.elements.peaceful.checked;
    for (const k of Object.keys(b.colors)) body.colors[k] = val(f, `c_${k}`);
    // the drops: each item by its name (or its id)
    const byName = new Map(data.items.map((i) => [i.name.toLowerCase(), i.id])), ids = new Set(data.items.map((i) => i.id));
    body.drops = [];
    for (const row of f.querySelectorAll('.kd-drops .kd-drop')) {
      const name = row.querySelector('[name=dItem]').value.trim();
      if (!name) continue;
      const item = byName.get(name.toLowerCase()) || (ids.has(name) ? name : null);
      if (!item) return board().say(`There is no item called "${name}".`);
      const n = (k) => Number(row.querySelector(`[name=${k}]`).value);
      body.drops.push([item, n('dChance') / 100, n('dMin'), n('dMax')]);
    }
    for (const row of f.querySelectorAll('[data-lair]')) body.lairs[row.dataset.lair] = [row.querySelector('[name=lx]').value || row.querySelector('[name=lx]').placeholder, row.querySelector('[name=lz]').value || row.querySelector('[name=lz]').placeholder];
    return go('api/admin/beast', body, 'Saved. Every open game has it within a few seconds.');
  }
  if (kind === 'court') {
    const t = data.thrones.find((x) => x.race === f.dataset.race);
    const body = { race: t.race, looks: { title: val(f, 'l_title'), castle: val(f, 'l_castle'), weapon: val(f, 'l_weapon'), unique: val(f, 'l_unique'), skills: val(f, 'l_skills').split('\n') } };
    if (t.king.npc) {
      const num = (k) => (val(f, k) === '' ? 0 : Number(val(f, k)));
      body.king = { name: val(f, 'name'), level: Number(val(f, 'level')), hp: num('hp'), str: Number(val(f, 'str')), atk: num('atk'), def: num('def') };
      body.overlords = t.overlords.map((o, i) => (o.player ? null : { name: val(f, `o${i}name`), level: Number(val(f, `o${i}level`)) }));
    }
    return go('api/admin/court', body, 'Saved. The King on the throne takes it within a minute.');
  }
  if (kind === 'dragon') {
    return go('api/admin/dragon', { id: Number(f.dataset.id), item: f.dataset.item, name: val(f, 'name'), level: Number(val(f, 'level')), exp: Number(val(f, 'exp')), heal: f.elements.heal.checked }, 'Saved. Their game has it at once.');
  }
  if (kind === 'leader') {
    // the level (and healing) in one change, then each stat that changed (the same as on their card)
    const id = Number(f.dataset.id), p = data.classKings.flatMap((k) => [k.player, k.monster]).find((x) => x?.id === id);
    const calls = [];
    const level = Number(val(f, 'level'));
    if (level !== p.level || f.elements.heal.checked) calls.push({ id, ...(level !== p.level ? { level } : {}), ...(f.elements.heal.checked ? { heal: true } : {}) });
    for (const [k] of STATS) { const v = Number(val(f, k)); if (v !== (p.stats[k] ?? 0)) calls.push({ id, stat: { key: k, value: v } }); }
    if (!calls.length) return board().say('Nothing to change.');
    try { for (const c of calls) await board().call('api/admin/edit', c); board().say('Saved. Their game has it at once.', true); await draw(); } catch (err) { board().say(err.message); draw(); }
  }
});
$('kd').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.type === 'submit') return;
  if (b.dataset.look) return board().look(Number(b.dataset.look));
  if ('dropOff' in b.dataset) return b.closest('.kd-drop').remove();
  if ('dropAdd' in b.dataset) return b.previousElementSibling.insertAdjacentHTML('beforeend', dropRow());
  if (b.dataset.reset) return go('api/admin/beast', { id: b.dataset.reset, reset: true }, 'Back to its starting numbers.', 'Put this beast back to its starting numbers?');
  if (b.dataset.revive) return go('api/admin/revive', { kind: b.dataset.revive }, 'Brought back. Its lair has it again in every open game within a few seconds.');
  if (b.dataset.refill) return go('api/admin/court', { race: b.dataset.refill, refill: true }, 'The King sits the throne again in every game within a minute.');
  if (b.dataset.king) return go('api/admin/kings/reset', { race: b.dataset.king }, 'The first King is back on the throne.', 'Take the throne from the player King and give it back to the first King?');
  if (b.dataset.pet) return go('api/admin/pet', { id: Number(b.dataset.id), item: b.dataset.item, action: b.dataset.pet }, 'Done. Their game has it within a few seconds.', b.dataset.pet === 'take' ? 'Take this dragon away from them for good?' : null);
});
