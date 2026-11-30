// The Party and Guild window (Y): your party, your guild, and invites waiting for you.
import { PARTY_MAX, GUILD_MAX, GUILD_FEE, GUILD_LEVEL } from './data/groups.mjs';
import { COUNTRY_PLOTS } from './data/building.mjs';
import { CLASSES, RACES } from './data/game-data.mjs';
import { money } from './data/money.mjs';
import { CHANGE_FEE } from './data/nations.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const who = (m) => `${esc(m.name)}${m.level ? ` <small>Lv ${m.level}${CLASSES[m.cls] ? ` · ${esc(CLASSES[m.cls].name)}` : ''}</small>` : ''}`;

function members(kind, g, me) {
  const boss = kind === 'party' ? g.leader : g.master;
  return g.members.map((m) => `
    <div class="sk-row"><span class="sk-icon">${m.name === boss ? '👑' : '🛡️'}</span><span class="sk-name"><b>${who(m)}</b><small>${m.name === boss ? (kind === 'party' ? 'Leader' : 'Guild Master') : 'Member'}</small></span>
      ${g.mine && m.name !== me ? `<button type="button" class="link-button" data-group="lead" data-kind="${kind}" data-name="${esc(m.name)}">Make ${kind === 'party' ? 'leader' : 'Guild Master'}</button><button type="button" class="link-button" data-group="remove" data-kind="${kind}" data-name="${esc(m.name)}">Remove</button>` : ''}
    </div>`).join('') + (g.pending?.length ? `<p class="bag-hint">Invited: ${g.pending.map(esc).join(', ')}</p>` : '');
}
const inviteRow = (kind) => `<div class="room-form"><label>Invite a player <input type="text" data-group-name="${kind}" maxlength="16" placeholder="Username" autocomplete="off"></label>
  <button type="button" class="gold-button small" data-group="invite" data-kind="${kind}">Send invite</button></div>`;

// `v` is the view from the server (null while loading)
export function renderGroups(el, game, v, { message = '', busy = false } = {}) {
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
      ? `<p class="bag-hint"><b>${esc(v.guild.name)}</b>${v.guild.dark ? ' (a Dark Guild)' : ''} · ${v.guild.members.length} of ${GUILD_MAX} members</p>${members('guild', v.guild, me)}${v.guild.mine && v.guild.members.length < GUILD_MAX ? inviteRow('guild') : ''}
         <button type="button" class="link-button" data-group="leave" data-kind="guild">Leave the guild</button>${v.guild.mine ? ' <button type="button" class="link-button" data-group="disband" data-kind="guild">Disband the guild</button>' : ''}`
      : `<p class="bag-hint">You're not in a ${G.toLowerCase()}. Join one by invite, or found your own: it costs ${money(GUILD_FEE)} and you must be level ${GUILD_LEVEL}. The founder is the Guild Master.${G === 'Dark Guild' ? ' A Dark Guild takes only monsters; its hall stands in every Monster City.' : ''}</p>
         <div class="room-form"><label>${G} name <input type="text" data-guild-name maxlength="24" placeholder="3 to 24 letters" autocomplete="off"></label>
         <button type="button" class="gold-button small" data-group="found" data-kind="guild" ${c.level < GUILD_LEVEL ? 'disabled' : ''}>Found a ${G.toLowerCase()} (${money(GUILD_FEE)})</button></div>`;
    const nation = v.nation
      ? `<p class="bag-hint">You are <b>Emperor of ${esc(v.nation.name)}</b>. It shows on your ID card at the city gates. Design its flag and passport, build a Castle, open its Head Office and appoint your ministers under Nations and passports below.</p>
         <div class="room-form"><label>Rename your nation (costs ${money(CHANGE_FEE)}) <input type="text" data-nation-name maxlength="24" value="${esc(v.nation.name)}" autocomplete="off"></label>
         <button type="button" class="gold-button small" data-group="rename-nation">Rename</button></div>`
      : `<p class="bag-hint">Own ${COUNTRY_PLOTS} plots of land, all joined up, and you can found a nation, name it, and become its Emperor. You give up every passport you hold, to carry only your own nation's. Your biggest joined-up land: <b>${v.territory ?? 0} of ${COUNTRY_PLOTS}</b> plots.</p>
         ${(v.territory ?? 0) >= COUNTRY_PLOTS ? `<div class="room-form"><label>Nation name <input type="text" data-nation-name maxlength="24" placeholder="3 to 24 letters" autocomplete="off"></label>
         <button type="button" class="gold-button small" data-group="nation">Found the nation</button></div>` : ''}`;
    body = `${invites}<h3 class="bag-sub">Party</h3>${party}<h3 class="bag-sub">${G}</h3>${guild}<h3 class="bag-sub">Nation</h3>${nation}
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
