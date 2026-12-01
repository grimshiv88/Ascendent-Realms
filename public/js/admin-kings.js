// The Admin Board's "Kings & dragons" tab (admin.html): every crown and every dragon in one place, with
// their health, strength, level, stats and where they are, and the owner's changes to them
// (server/adminkings.js). Every change is written in the admin log.
//   - Kings of the classes: one for the players and one for the monsters in each class (number 1 in
//     the class, above level 1000); until someone is, who leads. Change their level and stats here,
//     everything else on their card.
//   - The Monster Kings' thrones: the NPC King's name, level, health and strength, and the Overlords.
//   - The King of the Wild Dragons and the great beasts: name, levels, health, strength, speed, how
//     soon one comes back; bring a slain one back to life.
//   - Dragons and wyverns players own: level, EXP, name, heal.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
    <div class="kd-nums"><span>HP <b>${big(p.hp)}</b>/${big(p.maxHp)}</span><span>ATK <b>${big(p.atk)}</b></span><span>MATK <b>${big(p.matk)}</b></span><span>DEF <b>${big(p.def)}</b></span></div>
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
  const edit = k.npc ? fold('Change the King and the Overlords', `<form data-form="court" data-race="${esc(t.race)}">
      <div class="statgrid">
        <label>King's name <input name="name" maxlength="40" value="${esc(k.name)}"></label>
        <label>Level <input name="level" type="number" min="1" max="10000" value="${k.level}"></label>
        <label>Health (empty: the usual) <input name="hp" type="number" min="1" max="1000000000000" value="${k.hp || ''}" placeholder="${big(k.maxHp)}"></label>
        <label>Strength × <input name="str" type="number" min="0.1" max="1000" step="0.1" value="${k.str}"></label>
      </div>
      <h4>Overlords</h4>
      <div class="statgrid">${t.overlords.map((o, i) => o.player ? `<div class="quiet">${esc(o.name)} (a player) Lv ${o.level}</div>`
        : `<label>Name <input name="o${i}name" maxlength="40" value="${esc(o.name.replace(/^Overlord /, ''))}"></label><label>Level <input name="o${i}level" type="number" min="1" max="10000" value="${o.level}"></label>`).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="primary" type="submit">Save</button></div></form>`)
    : `<div class="row">${k.id ? `<button type="button" data-look="${k.id}">Change them on their card</button>` : ''}<button type="button" class="danger" data-king="${esc(t.race)}">Put the first King back</button></div>`;
  return `<div class="kd-item">
    <h3>${esc(t.title)} <span class="quiet">· ${esc(t.castle)}</span></h3>
    <div>${look(k.id, k.name)} ${status}</div>
    <div class="kd-nums"><span>Lv <b>${k.level}</b></span>${k.npc ? `<span>HP <b>${big(k.maxHp)}</b></span>` : ''}<span>Strength <b>×${k.str}</b></span>${k.npc ? `<span>ATK about <b>${big(k.atk)}</b></span>` : ''}<span>DEF <b>${big(k.def)}</b></span></div>
    <div class="quiet">${esc(k.npc ? t.weapon : '')}${k.npc ? ' · ' : ''}Unique: ${esc(t.unique)}</div>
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
function beast(b) {
  const lv = b.levels[0] === b.levels[1] ? `Lv ${b.levels[0]}` : `Lv ${b.levels[0]}-${b.levels[1]}`;
  const range = (k) => (b.low[k] === b.high[k] ? big(b.low[k]) : `${big(b.low[k])}-${big(b.high[k])}`);
  return `<div class="kd-item${b.king ? ' kd-king' : ''}">
    <h3>${b.king ? '👑 ' : ''}${esc(b.name)}${b.title ? ` <span class="quiet">· ${esc(b.title)}</span>` : ''}${b.changed ? '<span class="tag">changed</span>' : ''}</h3>
    <div class="kd-nums"><span><b>${lv}</b></span><span>HP <b>${range('hp')}</b></span><span>ATK <b>${range('atk')}</b></span><span>DEF <b>${range('def')}</b></span><span>Speed <b>${Math.round(b.fly * 3.6)}</b> km/h</span></div>
    <div class="kd-nums"><span>Health <b>×${b.hpMul}</b></span><span>Strength <b>×${b.atkMul}</b></span><span>Comes back after <b>${b.returns >= 120 ? `${Math.round(b.returns / 6) / 10} h` : `${b.returns} min`}</b></span></div>
    <div class="quiet">${esc(nice(b.shape))}${b.breath ? ` · breathes ${esc(b.breath)}` : ''}${b.peaceful ? ' · never strikes first' : ''}${b.tame ? ` · a Dragon Bridle holds ${Math.round(b.tame * 100)}%` : b.king ? ' · can never be tamed' : ''}</div>
    <div class="quiet">Drops: ${b.drops.map((d) => `${esc(d.name)} ${d.min === d.max ? d.min : `${d.min}-${d.max}`}${d.chance < 1 ? ` (${Math.round(d.chance * 100)}%)` : ''}`).join(', ')}</div>
    <div class="quiet">${b.lairs.length === 1 ? 'Lair' : `${b.lairs.length} lairs`}: ${b.lairs.map((L) => place(L)).join('; ')}</div>
    ${fold('Change', `<form data-form="beast" data-id="${esc(b.id)}"><div class="statgrid">
      <label>Name <input name="name" maxlength="40" value="${esc(b.name)}"></label>
      ${b.title ? `<label>Title <input name="title" maxlength="60" value="${esc(b.title)}"></label>` : ''}
      <label>Lowest level <input name="lo" type="number" min="1" max="10000" value="${b.levels[0]}"></label>
      <label>Highest level <input name="hi" type="number" min="1" max="10000" value="${b.levels[1]}"></label>
      <label>Health × <input name="hpMul" type="number" min="0.1" max="1000" step="0.1" value="${b.hpMul}"></label>
      <label>Strength × <input name="atkMul" type="number" min="0.1" max="1000" step="0.1" value="${b.atkMul}"></label>
      <label>Flying speed (m/s, ×3.6 for km/h) <input name="fly" type="number" min="1" max="200" step="0.5" value="${b.fly}"></label>
      <label>Comes back after (min) <input name="returns" type="number" min="1" max="43200" value="${b.returns}"></label>
    </div><div class="row" style="margin-top:8px"><button class="primary" type="submit">Save</button>${b.changed ? `<button type="button" data-reset="${esc(b.id)}">Back to the starting numbers</button>` : ''}</div></form>`)}
    <div class="row" style="margin-top:6px"><button type="button" data-revive="${esc(b.id)}">Bring back to life</button></div></div>`;
}
const beasts = () => {
  const order = [...data.beasts].sort((a, b) => b.king - a.king);
  const rv = data.revive;
  return `<div class="card kd-wide">
  <h2>The King of the Wild Dragons and the great beasts</h2>
  <p class="quiet">Dragons, wyverns and the Spirit King. Each game draws its own copy at the lair, so how hurt one is right now differs from player to player: these are the numbers each one starts with. A change reaches every open game within a few seconds: the ones flying now take their new numbers at once (keeping how hurt they are). "Bring back to life" fills a slain one's empty lair at once in every game.${rv ? ` Last brought back: ${esc(rv.kind === 'all' ? 'every great beast' : data.beasts.find((b) => b.id === rv.kind)?.name || rv.kind)}, ${new Date(rv.at).toLocaleString()}.` : ''}</p>
  <div class="row" style="margin-bottom:10px"><button type="button" data-revive="all">Bring every slain great beast back</button></div>
  <div class="kd-grid">${order.map(beast).join('')}</div></div>`;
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
    const body = { id: f.dataset.id };
    for (const k of ['name', 'title', 'lo', 'hi', 'hpMul', 'atkMul', 'fly', 'returns']) if (f.elements[k]) body[k] = val(f, k);
    return go('api/admin/beast', body, 'Saved. Every open game has it within a few seconds.');
  }
  if (kind === 'court') {
    const t = data.thrones.find((x) => x.race === f.dataset.race);
    const body = { race: f.dataset.race, king: { name: val(f, 'name'), level: Number(val(f, 'level')), hp: val(f, 'hp') === '' ? 0 : Number(val(f, 'hp')), str: Number(val(f, 'str')) },
      overlords: t.overlords.map((o, i) => (o.player ? null : { name: val(f, `o${i}name`), level: Number(val(f, `o${i}level`)) })) };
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
  if (b.dataset.reset) return go('api/admin/beast', { id: b.dataset.reset, reset: true }, 'Back to its starting numbers.', 'Put this beast back to its starting numbers?');
  if (b.dataset.revive) return go('api/admin/revive', { kind: b.dataset.revive }, 'Brought back. Its lair has it again in every open game within a few seconds.');
  if (b.dataset.king) return go('api/admin/kings/reset', { race: b.dataset.king }, 'The first King is back on the throne.', 'Take the throne from the player King and give it back to the first King?');
  if (b.dataset.pet) return go('api/admin/pet', { id: Number(b.dataset.id), item: b.dataset.item, action: b.dataset.pet }, 'Done. Their game has it within a few seconds.', b.dataset.pet === 'take' ? 'Take this dragon away from them for good?' : null);
});
