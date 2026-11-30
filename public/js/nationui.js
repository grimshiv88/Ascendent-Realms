// The Nations window: every nation, your passports, and (for citizens and ministers) the inside of
// a nation's government. Rules in data/nations.mjs.
import { POSTS, OFFICE_FEE, PASSPORT_FEE_MAX, MARKET_MAX, TARIFF_MAX, SPREAD_MAX, NOTE_MIN, NOTE_MAX, WAR_COST, NOBLE_WAIT_MS, MAX_SOLDIERS, WAGE, ARMS, ARMOUR, roleName } from './data/nations.mjs';
import { ITEMS } from './data/items.mjs';
import { money } from './data/money.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coin = (n) => (n ? money(n) : 'nothing');
const num = (f, { min = 0, max = '', value = '', hint = '' } = {}) => `<input type="number" data-f="${f}" min="${min}" max="${max}" step="1" inputmode="numeric" value="${value}" placeholder="${esc(hint)}">`;
const btn = (op, label, extra = '', cls = 'gold-button small') => `<button type="button" class="${cls}" data-nation-op="${op}" ${extra}>${label}</button>`;
const form = (label, inner) => `<div class="room-form" data-nation-form><label>${label}</label>${inner}</div>`;

// "1.2 km to the north-east"
function wayTo(here, to) {
  if (!here || !to) return '';
  const dx = to.x - here.x, dz = to.z - here.z, d = Math.hypot(dx, dz);
  if (d < 45) return 'you are standing in it';
  const dir = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][Math.round(Math.atan2(dz, dx) / (Math.PI / 4) + 8) % 8];
  return `${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`} to the ${dir}`;
}

function listPage(v) {
  const mine = v.nations.filter((n) => n.role);
  const rows = v.nations.slice().sort((a, b) => b.citizens - a.citizens).map((n) => `
    <div class="sk-row"><span class="sk-icon">${n.role ? '🛂' : '🏰'}</span>
      <span class="sk-name"><b>${esc(n.name)}</b><small>Emperor ${esc(n.emperor)} · ${n.citizens} citizen${n.citizens === 1 ? '' : 's'}${n.cur ? ` · 1 ${esc(n.cur.name)} = ${money(n.cur.value)}` : ''}${n.role ? ` · you: ${esc(roleName(n.role))}` : n.passed ? ' · your passport is approved' : n.asked ? ' · you asked for a passport' : ''}${n.office ? '' : ' · no Head Office yet'}${n.wars.length ? ` · <span class="nation-war">⚔ at war with ${n.wars.map((w) => esc(w.with)).join(', ')}</span>` : ''}</small></span>
      <button type="button" class="gold-button small" data-nation-pick="${n.id}">Open</button></div>`).join('');
  return `<p class="bag-hint">Your passports: <b>${mine.length} of ${v.max}</b>${mine.length ? ` (${mine.map((n) => esc(n.name)).join(', ')})` : ''}. A passport is given at a nation's castle, and nobody holds more than ${v.max}.</p>
    ${rows || '<p class="bag-hint">No nation has been founded yet. Own 100 joined-up plots of land to found one (Party, Guild and Nation window).</p>'}`;
}

const hours = (ms) => { const h = Math.max(1, Math.ceil(ms / 3600000)); return h < 48 ? `${h} hour${h === 1 ? '' : 's'}` : `${Math.ceil(h / 24)} days`; };
// what anyone may know of a nation abroad: its allies, its wars and their score, its truces
function abroad(n) {
  const allies = n.pacts.filter((p) => p.on);
  const wars = n.wars.map((w) => `<div class="sk-row"><span class="sk-icon">⚔️</span><span class="sk-name"><b>War with ${esc(w.with)}</b><small>${w.ally ? 'defending an ally' : w.declared ? 'declared by us' : 'declared on us'} · ${w.on ? `score ${w.score[0]} to ${w.score[1]}` : `the fighting begins in ${hours(w.from - Date.now())}`}</small></span></div>`).join('');
  return `${allies.length ? `<p class="bag-hint">Allies: <b>${allies.map((p) => esc(p.with)).join(', ')}</b>.</p>` : ''}${wars}
    ${n.truces.length ? `<p class="bag-hint">Truce with ${n.truces.map((t) => `${esc(t.with)} (${hours(t.until - Date.now())} more)`).join(', ')}.</p>` : ''}`;
}
// the Emperor, the Prime Minister, the Minister of Foreign Affairs and Nobles: alliances, war, peace
function foreignPage(n, v) {
  const busy = new Set([...n.pacts.map((p) => p.withId), ...n.wars.map((w) => w.withId)]);
  const others = v.nations.filter((o) => o.id !== n.id && o.office);
  const pick = (list) => `<select data-f="other">${list.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select>`;
  const canAlly = others.filter((o) => !busy.has(o.id)), canWar = others.filter((o) => !n.pacts.some((p) => p.on && p.withId === o.id) && !n.wars.some((w) => w.withId === o.id) && !n.truces.some((t) => t.withId === o.id));
  const pacts = n.pacts.map((p) => `<div class="sk-row"><span class="sk-icon">🛡️</span><span class="sk-name"><b>${esc(p.with)}</b><small>${p.on ? 'allies' : p.mine ? 'waiting for their answer' : 'they offer an alliance'}</small></span>
    ${!p.on && !p.mine ? `${btn('ally-answer', 'Sign', `data-id="${p.id}" data-accept`)}${btn('ally-answer', 'Turn down', `data-id="${p.id}"`, 'link-button')}` : btn('ally-end', p.on ? 'End the alliance' : 'Withdraw', `data-id="${p.id}"`, 'link-button')}</div>`).join('');
  const peace = n.wars.filter((w) => !w.ally).map((w) => {
    const o = w.offer;
    const offer = !o ? '' : o.mine ? `<p class="bag-hint">You offered ${esc(w.with)} peace${o.amount ? ` (${o.wePay ? 'we pay' : 'they pay'} ${money(o.amount)})` : ''}. ${btn('peace-answer', 'Withdraw', `data-id="${w.id}"`, 'link-button')}</p>`
      : `<p class="bag-hint">${esc(w.with)} offers peace${o.amount ? `: ${o.wePay ? 'we pay them' : 'they pay us'} ${money(o.amount)}` : ' with nothing paid'}. ${btn('peace-answer', 'Sign the peace', `data-id="${w.id}" data-accept`)}${btn('peace-answer', 'Turn down', `data-id="${w.id}"`, 'link-button')}</p>`;
    return `${offer}${form(`Offer ${esc(w.with)} peace. Coins from one vault to the other, in Copper (0 for none)`, `${num('amount', { min: 0, value: 0, hint: 'Copper' })}<select data-f="payer"><option value="us">we pay</option><option value="them">they pay</option></select>${btn('peace', 'Offer peace', `data-id="${w.id}"`)}`)}`;
  }).join('');
  return `<h3 class="bag-sub">Foreign Affairs</h3>
    <p class="bag-hint">Allies pay each other's market tax as citizens do, can't make war on each other, and defend each other: a war declared on one is fought by its allies too. Ending an alliance leaves a day before war may be declared.</p>
    ${pacts}
    ${canAlly.length ? form('Offer an alliance', `${pick(canAlly)}${btn('ally', 'Offer')}`) : ''}
    <p class="bag-hint">War costs ${money(WAR_COST)} from the free vault and begins an hour after it is declared. While it lasts, trade deals between you stop, and each enemy player slain on the land of a nation in the war (outside the safe ground of cities, towns and villages) is a point for the slayer's side. A war ends with peace, or by itself after 7 days, and a truce of 3 days follows.</p>
    ${canWar.length ? form('Declare war', `${pick(canWar)}${btn('war', 'Declare war')}`) : ''}
    ${peace}`;
}

// the Emperor, the Prime Minister and the Marshal: soldiers, their wages, their arms, the General
const gearPick = (f, list, chosen, none = '') => `<select data-f="${f}">${none ? `<option value="">${none}</option>` : ''}${list.map((id) => `<option value="${id}"${id === chosen ? ' selected' : ''}>${esc(ITEMS[id].name)} (${money(ITEMS[id].price)})</option>`).join('')}</select>`;
function armyPage(n, g) {
  const a = g.army;
  const rows = a.list.map((sd) => `<div class="sk-row"><span class="sk-icon">${sd.id === a.general ? '🎖️' : '💂'}</span><span class="sk-name"><b>${a.general === sd.id ? 'General ' : ''}${esc(sd.name)}</b><small>${esc(sd.race)} · ${sd.weapon ? `level ${sd.level} · ${esc(ITEMS[sd.weapon].name)}${sd.armour ? `, ${esc(ITEMS[sd.armour].name)}` : ''}` : 'no weapon: can\'t fight yet'} · ${money(sd.wage)} a day</small></span>${btn('dismiss', 'Send home', `data-id="${sd.id}"`, 'link-button')}</div>`).join('');
  const who = `<select data-f="id"><option value="all">every soldier</option>${a.list.map((sd) => `<option value="${sd.id}">${esc(sd.name)}</option>`).join('')}</select>`;
  return `<h3 class="bag-sub">Army</h3>
    <p class="bag-hint">Soldiers are recruited from ${esc(n.name)}'s own people and paid every day from the free vault (${money(WAGE.soldier)} each, a General ${money(WAGE.general)}): <b>${money(a.wages) || 'nothing'}</b> a day now. If the vault can't pay, the newest go home. A soldier fights only with a weapon. Armed soldiers guard the castle, and in a war they attack enemy players who come near.</p>
    ${rows}
    ${a.list.length < MAX_SOLDIERS ? form(`Recruit (up to ${MAX_SOLDIERS} in all)`, `${num('count', { min: 1, max: Math.min(10, MAX_SOLDIERS - a.list.length), value: 1 })}${btn('recruit', 'Recruit')}`) : ''}
    ${a.list.length ? form('Buy arms and armour from the vault', `${who}${gearPick('weapon', ARMS)}${gearPick('armour', ARMOUR, null, 'no armour')}${btn('equip', 'Arm')}`) : ''}
    ${a.list.length ? form('Name a General to run the army: they recruit up to this many and arm each recruit with this kit, whenever the vault can pay (and keep 3 days of wages)',
    `<select data-f="id"><option value="">No General</option>${a.list.map((sd) => `<option value="${sd.id}"${sd.id === a.general ? ' selected' : ''}>${esc(sd.name)}</option>`).join('')}</select>${num('muster', { max: MAX_SOLDIERS, value: a.muster || a.list.length })}${gearPick('weapon', ARMS, a.kit?.weapon, 'no kit')}${gearPick('armour', ARMOUR, a.kit?.armour, 'no armour')}${btn('general', 'Set')}`) : ''}`;
}

function nationPage(n, v, here) {
  const g = n.gov, can = g?.can || {};
  const post = (p) => `<div class="sk-row"><span class="sk-icon">📜</span><span class="sk-name"><b>${POSTS[p].name}</b><small>${n.posts[p] ? esc(n.posts[p]) : 'Nobody yet'} · ${POSTS[p].text}</small></span></div>`;
  let out = `<button type="button" class="link-button" data-nation-pick="">← All nations</button>
    <p class="bag-hint"><b>${esc(n.name)}</b>, ruled by Emperor <b>${esc(n.emperor)}</b>. ${n.citizens} citizen${n.citizens === 1 ? '' : 's'}.
    ${n.office ? `The Head Office is in its castle (${wayTo(here, n.seat)}). Government business is done there in person.` : 'It has no Head Office yet, so it has no government.'}</p>
    ${Object.keys(POSTS).map(post).join('')}
    <p class="bag-hint">Passport fee <b>${coin(n.fees.passport)}</b> · ${n.open ? 'open borders (pay and it is yours)' : 'passports need the Interior Minister\'s approval'} · market tax on trades on its land <b>${n.fees.market}%</b> for citizens, <b>${n.fees.tariff}%</b> for foreigners.
    ${n.deals.filter((d) => d.on).length ? `Trade deals: ${n.deals.filter((d) => d.on).map((d) => `${esc(d.with)} (${d.rate}%)`).join(', ')}.` : ''}</p>
    ${abroad(n)}
    ${n.army.soldiers ? `<p class="bag-hint">Army: <b>${n.army.soldiers}</b> soldier${n.army.soldiers === 1 ? '' : 's'}, ${n.army.guard.length} armed${n.army.guard.length ? ` (the best of level ${Math.max(...n.army.guard.map((sd) => sd.level))})` : ''}.</p>` : ''}`;

  // your passport
  out += '<h3 class="bag-sub">Passport</h3>';
  if (n.role) out += `<p class="bag-hint">You hold this passport: <b>${esc(roleName(n.role))}</b>.</p>${n.role === 'emperor' ? '' : btn('renounce', 'Give up this passport', '', 'link-button')}`;
  else if (n.passed) out += `<p class="bag-hint">Your passport is approved.</p>${btn('take', `Pay ${coin(n.fees.passport)} and take it`)}`;
  else if (n.asked) out += '<p class="bag-hint">Your request is waiting for the Minister of the Interior.</p>';
  else out += n.office ? btn('apply', n.open ? `Get the passport (${coin(n.fees.passport)})` : 'Ask for a passport') : '';
  if (n.due) out += `<p class="bag-hint">The vault has set aside <b>${money(n.due)}</b> for you.</p>${btn('collect', 'Collect it')}`;

  // the currency
  if (n.cur) {
    const swaps = n.notes ? v.nations.filter((o) => o.cur && n.deals.some((d) => d.on && d.withId === o.id)) : [];
    out += `<h3 class="bag-sub">${esc(n.cur.name)}</h3>
      <p class="bag-hint">One ${esc(n.cur.name)} is worth <b>${money(n.cur.value)}</b> today, set by the Minister of Finance and backed coin for coin by the vault. The Treasury keeps ${n.fees.spread}% when it sells or buys back. You hold <b>${n.notes}</b>.</p>
      ${form('How many notes', `${num('amount', { min: 1, hint: 'Notes' })}${btn('buy', 'Buy')}${btn('sell', 'Sell back')}`)}
      ${swaps.map((o) => form(`Swap for ${esc(o.cur.name)} (trade deal, no charge)`, `${num('amount', { min: 1, max: n.notes, hint: 'Notes' })}${btn('swap', 'Swap', `data-to="${o.id}"`)}`)).join('')}`;
  }
  if (n.office) out += form('Give to the National Vault, in Copper', `${num('amount', { min: 1, hint: 'Copper' })}${btn('give', 'Give')}`);

  if (!g) return out;
  // citizens see the books
  out += `<h3 class="bag-sub">National Vault</h3>
    <p class="bag-hint">In the vault: <b>${coin(g.vault)}</b>${g.reserve ? ` · backing the notes: ${money(g.reserve)} · free to spend: <b>${coin(g.free)}</b>` : ''}. Passport fees, market taxes, the Treasury's share on notes and gifts all come here.</p>
    <details><summary>Ledger (${g.log.length})</summary>${g.log.map((l) => `<p class="bag-hint"><small>${new Date(l.at).toLocaleDateString()}</small> <b>${esc(l.who)}</b>: ${esc(l.text)}</p>`).join('') || '<p class="bag-hint">Nothing yet.</p>'}</details>`;

  if (can.emperor && !n.office) out += `<h3 class="bag-sub">Head Office</h3><p class="bag-hint">Build a Castle on your land (Builder View, Towers and forts), stand inside it, and open the Head Office there. It costs ${money(OFFICE_FEE)}. If the castle is ever pulled down, open the office again in a new one.</p>${btn('office', `Open the Head Office (${money(OFFICE_FEE)})`)}`;
  if (!n.office) return out;
  const others = v.nations.filter((o) => o.id !== n.id && o.office && !n.deals.some((d) => d.withId === o.id));
  const people = g.people.map((p) => `<option>${esc(p)}</option>`).join('');

  if (can.appoint) {
    out += `<h3 class="bag-sub">Ministers</h3>${Object.keys(POSTS).filter((p) => can.emperor || p !== 'pm').map((p) => form(POSTS[p].name,
      `<select data-f="name"><option value="">Choose a citizen</option>${people}</select>${btn('appoint', 'Appoint', `data-post="${p}"`)}${n.posts[p] ? btn('appoint', 'Dismiss', `data-post="${p}" data-clear`, 'link-button') : ''}`)).join('')}`;
  }
  if (can.finance) {
    out += `<h3 class="bag-sub">Finance</h3>
      ${form(n.cur ? `Value of one ${esc(n.cur.name)}, in Copper (today: ${g.range.min} to ${g.range.max})` : `Found the currency: its name, and what one note is worth in Copper (${NOTE_MIN} to ${NOTE_MAX})`,
    `${n.cur ? '' : '<input type="text" data-f="name" maxlength="20" placeholder="Name" autocomplete="off">'}${num('value', { min: NOTE_MIN, max: NOTE_MAX, value: n.cur?.value ?? '', hint: 'Copper' })}${btn('currency', n.cur ? 'Set the value' : 'Found it')}`)}
      <div class="room-form" data-nation-form>
        <label>Passport fee, in Copper (up to ${PASSPORT_FEE_MAX}) ${num('passport', { max: PASSPORT_FEE_MAX, value: n.fees.passport })}</label>
        <label>Market tax for citizens, % (0 to ${MARKET_MAX}) ${num('market', { max: MARKET_MAX, value: n.fees.market })}</label>
        <label>Tariff for foreigners, % (up to ${TARIFF_MAX}) ${num('tariff', { max: TARIFF_MAX, value: n.fees.tariff })}</label>
        <label>Treasury's share on notes, % (0 to ${SPREAD_MAX}) ${num('spread', { max: SPREAD_MAX, value: n.fees.spread })}</label>
        ${btn('fees', 'Set the fees')}</div>
      ${form('Pay a citizen from the vault, in Copper', `<select data-f="name"><option>${esc(n.emperor)}</option>${people}</select>${num('amount', { min: 1, max: g.free, hint: 'Copper' })}<input type="text" data-f="why" maxlength="40" placeholder="What for" autocomplete="off">${btn('pay', 'Pay')}`)}
      ${others.length ? form('Offer a trade deal: their citizens pay this % instead of the tariff, and notes swap free', `<select data-f="other">${others.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select>${num('rate', { max: TARIFF_MAX, value: 0 })}${btn('deal', 'Offer')}`) : '<p class="bag-hint">Trade deals are made with other nations that have a Head Office. There is none yet.</p>'}
      ${n.deals.map((d) => `<div class="sk-row"><span class="sk-icon">🤝</span><span class="sk-name"><b>${esc(d.with)}</b><small>${d.rate}% · ${d.on ? 'signed' : d.mine ? 'waiting for their answer' : 'they offer this deal'}</small></span>
        ${!d.on && !d.mine ? `${btn('deal-answer', 'Sign', `data-id="${d.id}" data-accept`)}${btn('deal-answer', 'Turn down', `data-id="${d.id}"`, 'link-button')}` : btn('deal-end', d.on ? 'End the deal' : 'Withdraw', `data-id="${d.id}"`, 'link-button')}</div>`).join('')}`;
  }
  if (can.army) out += armyPage(n, g);
  if (can.foreign) out += foreignPage(n, v);
  else if (n.role === 'citizen') out += `<p class="bag-hint">Foreign affairs are for the Emperor, the Prime Minister, the ${POSTS.foreign.name} and Noble citizens who have held the passport ${NOBLE_WAIT_MS / 86400000} days.</p>`;
  if (can.interior) {
    out += `<h3 class="bag-sub">Interior</h3>
      <p class="bag-hint">${n.open ? 'The borders are open: anyone who pays the fee gets a passport.' : 'Each passport needs your approval.'} ${btn('borders', n.open ? 'Close the borders' : 'Open the borders', n.open ? '' : 'data-open', 'link-button')}</p>
      ${(g.asks || []).map((a) => `<div class="sk-row"><span class="sk-icon">✉️</span><span class="sk-name"><b>${esc(a)}</b><small>asks for a passport</small></span>${btn('decide', 'Approve', `data-name="${esc(a)}" data-accept`)}${btn('decide', 'Refuse', `data-name="${esc(a)}"`, 'link-button')}</div>`).join('')}
      ${g.people.map((p) => `<div class="sk-row"><span class="sk-icon">🛂</span><span class="sk-name"><b>${esc(p)}</b><small>Citizen</small></span>${btn('revoke', 'Take passport', `data-name="${esc(p)}"`, 'link-button')}</div>`).join('')}`;
  }
  return out;
}

// `v`: the view from the server (null while loading); `pick`: the nation that is open, if any;
// `here`: where the player stands ({ x, z })
export function renderNations(el, v, { pick = null, message = '', busy = false, here = null } = {}) {
  const n = v && pick != null ? v.nations.find((x) => x.id === pick) : null;
  el.innerHTML = `
    <div class="status-window skills-window" role="dialog" aria-label="Nations and passports">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>${n ? esc(n.name) : 'Nations and Passports'}</h2>
      <p class="shop-msg" role="status">${esc(message)}</p>
      ${busy ? '<p class="bag-hint">One moment…</p>' : ''}
      ${!v ? '<p class="bag-hint">Loading…</p>' : n ? nationPage(n, v, here) : listPage(v)}
    </div>`;
}

// The request a pressed button stands for: its own data, and the fields of the form it sits in
export function nationRequest(button, nation) {
  const d = button.dataset;
  const body = { op: d.nationOp, nation };
  for (const f of button.closest('[data-nation-form]')?.querySelectorAll('[data-f]') || []) body[f.dataset.f] = f.type === 'number' || f.dataset.f === 'other' ? Number(f.value) : f.value.trim();
  if (d.post) body.post = d.post;
  if (d.name) body.name = d.name;
  if (d.id) body.id = Number(d.id);
  if (d.to) body.to = Number(d.to);
  if ('clear' in d) body.name = '';
  if (['deal-answer', 'decide', 'ally-answer', 'peace-answer'].includes(d.nationOp)) body.accept = 'accept' in d;
  if (d.nationOp === 'borders') body.open = 'open' in d;
  return body;
}
