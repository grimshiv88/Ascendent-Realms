// The Party and Guild window (Y): your party, your guild, and invites waiting for you.
import { PARTY_MAX, GUILD_MAX } from './data/groups.mjs';
import { now as clockNow } from './data/clock.mjs';
import { COUNTRY_PLOTS } from './data/building.mjs';
import { CLASSES, RACES } from './data/game-data.mjs';
import { noGuildHtml, guildExtrasHtml, guildTitle } from './guildhallui.js';
import { money } from './data/money.mjs';
import { CHANGE_FEE } from './data/nations.mjs';
import { GATE_PRICE, BUY_BEFORE_MS, RANK, riftName, riftWhere, timeLeft } from './data/rifts.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const who = (m) => `${esc(m.name)}${m.level ? ` <small>Lv ${m.level}${CLASSES[m.cls] ? ` · ${esc(CLASSES[m.cls].name)}` : ''}</small>` : ''}`;

function members(kind, g, me, recruiters = []) {
  const boss = kind === 'party' ? g.leader : g.master;
  const rec = (name) => recruiters.includes(name);
  return g.members.map((m) => `
    <div class="sk-row"><span class="sk-icon">${m.name === boss ? '👑' : rec(m.name) ? '📯' : '🛡️'}</span><span class="sk-name"><b>${who(m)}</b><small>${m.name === boss ? (kind === 'party' ? 'Leader' : 'Guild Master') : rec(m.name) ? 'Recruiter' : 'Member'}</small></span>
      ${g.mine && m.name !== me ? `${kind === 'guild' ? `<button type="button" class="link-button" data-guild="recruiter" data-name="${esc(m.name)}">${rec(m.name) ? 'No longer recruiter' : 'Make recruiter'}</button>` : ''}<button type="button" class="link-button" data-group="lead" data-kind="${kind}" data-name="${esc(m.name)}">Make ${kind === 'party' ? 'leader' : 'Guild Master'}</button><button type="button" class="link-button" data-group="remove" data-kind="${kind}" data-name="${esc(m.name)}">Remove</button>` : ''}
    </div>`).join('') + (g.pending?.length ? `<p class="bag-hint">Invited: ${g.pending.map(esc).join(', ')}</p>` : '');
}
const inviteRow = (kind) => `<div class="room-form"><label>Invite a player <input type="text" data-group-name="${kind}" maxlength="16" placeholder="Username" autocomplete="off"></label>
  <button type="button" class="gold-button small" data-group="invite" data-kind="${kind}">Send invite</button></div>`;

// The Gates open now, for a guild: its Guild Master can buy one, so only the guild may go in
function gatesFor(guild, gates) {
  const now = clockNow();
  const rows = gates.map((g) => {
    const R = RANK[g.rank];
    const ours = g.ownerId === guild.id;
    const right = g.owner ? `<small>${ours ? 'Your guild holds it' : `Held by ${esc(g.owner)}`}</small>`
      : guild.mine && g.breaks - now >= BUY_BEFORE_MS ? `<button type="button" class="gold-button small" data-buy-gate="${g.id}">Buy (${money(GATE_PRICE[g.rank])})</button>`
      : `<small>${money(GATE_PRICE[g.rank])}</small>`;
    return `<div class="sk-row"><span class="sk-icon" style="color:${R.colour}">🌀</span><span class="sk-name"><b>${esc(riftName(g))}</b><small>Lv ${R.lv[0]}-${R.lv[1]} · ${esc(riftWhere(g))} · breaks in ${timeLeft(g.breaks - now)}</small></span>${right}</div>`;
  }).join('');
  return `<h3 class="bag-sub">Gates open now</h3>
    <p class="bag-hint">${guild.mine ? 'Buy a Gate for your guild and only your members may go in and close it.' : 'Your Guild Master can buy a Gate for the guild, so only your members may go in.'} If nobody closes it in time it still breaks. Gates are marked on your map.</p>
    ${rows || '<p class="bag-hint">No Gate is open right now. One opens about every half hour.</p>'}`;
}

// What it takes to found a nation of your own, and how far along you are
const nationNeeds = (have, isles) => {
  const left = Math.max(0, COUNTRY_PLOTS - have);
  return `<p class="bag-hint">Found a nation of your own and become its Emperor, with the whole royal family's rights over its land. You give up every passport you hold, to carry only your own nation's. You need one of these (and nothing else to pay):</p>
    <ul class="bag-hint nation-needs">
      <li><b>${COUNTRY_PLOTS} plots of land, all joined up</b> (buy them in the Land grid, L). Your biggest joined-up land: <b>${have} of ${COUNTRY_PLOTS}</b>${left ? `, ${left} more to go` : ', enough!'}
        <span class="nation-meter" role="progressbar" aria-valuemin="0" aria-valuemax="${COUNTRY_PLOTS}" aria-valuenow="${Math.min(have, COUNTRY_PLOTS)}"><i style="width:${Math.min(100, (have / COUNTRY_PLOTS) * 100)}%"></i></span></li>
      <li><b>Or an uncharted island</b> you find at sea and claim on the Map${isles ? `: you have claimed <b>${isles}</b>, enough!` : ''}. Each island you claim keeps the name you give it, and all of them are part of the one nation you rule: nobody is the royal family of two nations.</li>
    </ul>`;
};
// `v` is the view from the server (null while loading); `gates`: the Gates open now (world openRifts)
export function renderGroups(el, game, v, { message = '', busy = false, gates = [] } = {}) {
  const c = game.character;
  const me = c.name;
  // monsters have Dark Guilds
  const G = RACES[c.race]?.side === 'monster' ? 'Dark Guild' : 'Guild';
  let body = '<p class="bag-hint">Loading…</p>';
  if (v) {
    const invites = v.invites.length ? `<h3 class="bag-sub">Invites for you</h3>${v.invites.map((i) => `
      <div class="sk-row"><span class="sk-icon">✉️</span><span class="sk-name"><b>${esc(i.from)}</b><small>invites you to ${i.kind === 'party' ? 'their party' : `the guild ${esc(i.label)}`}</small></span>
        <button type="button" class="gold-button small" data-group="respond" data-id="${i.id}" data-accept="1">Join</button><button type="button" class="link-button" data-group="respond" data-id="${i.id}">No thanks</button></div>`).join('')}` : '';
    const party = v.party
      ? `${members('party', v.party, me)}${v.party.mine && v.party.members.length < PARTY_MAX ? inviteRow('party') : ''}
         <button type="button" class="link-button" data-group="leave" data-kind="party">Leave the party</button>${v.party.mine ? ' <button type="button" class="link-button" data-group="disband" data-kind="party">Break up the party</button>' : ''}`
      : `<p class="bag-hint">You're not in a party. Invite someone to start one (up to ${PARTY_MAX} players). Your party has its own chat tab.</p>${inviteRow('party')}`;
    const guild = v.guild
      ? `<p class="bag-hint">${guildTitle(v.guild.name, v.hall?.guild?.badge)}${v.guild.dark ? ' (a Dark Guild)' : ''} · ${v.guild.members.length} of ${GUILD_MAX} members</p>${members('guild', v.guild, me, v.hall?.guild?.recruiters)}${v.hall?.guild?.recruiter && v.guild.members.length < GUILD_MAX ? inviteRow('guild') : ''}
         <button type="button" class="link-button" data-group="leave" data-kind="guild">Leave the guild</button>${v.guild.mine ? ' <button type="button" class="link-button" data-group="disband" data-kind="guild">Disband the guild</button>' : ''}
         ${guildExtrasHtml(v, c)}`
      : noGuildHtml(v, c, G);
    const nation = v.nation
      ? `<p class="bag-hint">You are <b>Emperor of ${esc(v.nation.name)}</b>. It shows on your ID card at the city gates. Design its flag and passport, build a Castle, open its Head Office and appoint your ministers under Nations and passports below.</p>
         <div class="room-form"><label>Rename your nation (costs ${money(CHANGE_FEE)}) <input type="text" data-nation-name maxlength="24" value="${esc(v.nation.name)}" autocomplete="off"></label>
         <button type="button" class="gold-button small" data-group="rename-nation">Rename</button></div>`
      : `${nationNeeds(v.territory ?? 0, v.isles ?? 0)}
         ${(v.territory ?? 0) >= COUNTRY_PLOTS || v.isles ? `<div class="room-form"><label>Nation name <input type="text" data-nation-name maxlength="24" placeholder="3 to 24 letters" autocomplete="off"></label>
         <button type="button" class="gold-button small" data-group="nation">Found the nation</button></div>` : ''}`;
    body = `${invites}<h3 class="bag-sub">Party</h3>${party}<h3 class="bag-sub">${G}</h3>${guild}${v.guild ? gatesFor(v.guild, gates) : ''}<h3 class="bag-sub">Nation</h3>${nation}
      <p class="bag-hint">Every nation, its ministers, its money and your passports: <button type="button" class="link-button" data-open-nations>Nations and passports</button></p>`;
  }
  el.innerHTML = `
    <div class="status-window skills-window" role="dialog" aria-label="Party and guild">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>Party, Guild and Nation</h2>
      <p class="shop-msg" role="status">${esc(message)}</p>
      ${busy ? '<p class="bag-hint">One moment…</p>' : ''}
      ${body}
    </div>`;
}
