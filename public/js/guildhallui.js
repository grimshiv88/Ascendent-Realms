// The guild's side of the Party and Guild window (Y): founding one with a badge (only inside the
// Main Guild Hall), the guilds of the realm and asking to join one, and for a guild its badge,
// recruiters (members or one of the Hall's own, hired by the week), join requests and its room.
// Rules in data/groups.mjs; the badge pieces in data/badges.mjs.
import { GUILD_FEE, GUILD_LEVEL, GUILD_MAX, BADGE_FEE, NPC_FEE, GUILD_ROOM_FEE, RECRUITERS_MAX, NPC_RECRUITERS } from './data/groups.mjs';
import { GUILD_ROOMS } from './data/interiors.mjs';
import { badgeSvg } from './data/badges.mjs';
import { CLASSES } from './data/game-data.mjs';
import { money } from './data/money.mjs';
import { maker, makerHtml } from './badgemaker.js';

// main.js says whether you stand in the Guild Hall now
export const guildHall = { here: () => false };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cls = (id) => (CLASSES[id] ? ` · ${esc(CLASSES[id].name)}` : '');
const days = (ms) => { const d = Math.ceil((ms - Date.now()) / 86400000); return d <= 1 ? 'less than a day' : `${d} days`; };

// the badge beside a guild's name
export const guildTitle = (name, badge, size = 40) => `<span class="guild-title">${badgeSvg(badge, size, `${name}'s badge`)}<b>${esc(name)}</b></span>`;

// For a player with no guild: their requests, "looking for a guild", and (in the Hall) founding one
// and the guilds of the realm.
export function noGuildHtml(v, c, G) {
  const h = v.hall || {};
  const atHall = guildHall.here();
  const reqs = (h.myRequests || []).map((r) => `<div class="sk-row"><span class="sk-icon">📜</span><span class="sk-name"><b>${esc(r.guild)}</b><small>${r.status ? `Your request was ${r.status}.` : 'Your request is waiting for an answer.'}</small></span>
    ${r.status ? '' : `<button type="button" class="link-button" data-guild="unapply" data-id="${r.id}">Take it back</button>`}</div>`).join('');
  const seek = `<p class="bag-hint">${h.seeking ? 'You are on the list of players <b>looking for a guild</b>. Guild recruiters can see you and invite you.' : 'Put your name on the list of players looking for a guild, and guild recruiters can find you and invite you.'}</p>
    <button type="button" class="link-button" data-guild="seek">${h.seeking ? 'Take my name off the list' : "I'm looking for a guild"}</button>`;
  if (!atHall) {
    return `<p class="bag-hint">You're not in a ${G.toLowerCase()}. Join one by invite, or go to the <b>Main Guild Hall</b> to found your own (${money(GUILD_FEE)}, from level ${GUILD_LEVEL}) or ask to join one.</p>${reqs}${seek}`;
  }
  const dir = (h.directory || []).filter((g) => !!g.dark === (G === 'Dark Guild'));
  const sent = new Set((h.myRequests || []).filter((r) => !r.status).map((r) => r.guild));
  const rows = dir.map((g) => {
    const why = !g.open ? 'Not taking requests' : g.members >= GUILD_MAX ? 'Full' : c.level < g.minLevel ? `From level ${g.minLevel}` : sent.has(g.name) ? 'Asked' : '';
    return `<div class="sk-row">${badgeSvg(g.badge, 36, g.name)}<span class="sk-name"><b>${esc(g.name)}</b><small>${g.members} of ${GUILD_MAX} · Guild Master ${esc(g.master)}${g.minLevel > 1 ? ` · level ${g.minLevel}+` : ''}${g.npc ? ' · recruiting' : ''}</small></span>
      ${why ? `<small>${why}</small>` : `<button type="button" class="gold-button small" data-guild="apply" data-id="${g.id}">Ask to join</button>`}</div>`;
  }).join('');
  return `<p class="bag-hint">You're not in a ${G.toLowerCase()}. Found your own below, or ask to join one of the realm's ${G === 'Dark Guild' ? 'Dark Guilds' : 'guilds'}.</p>${reqs}${seek}
    <h3 class="bag-sub">Found a ${G.toLowerCase()}</h3>
    <p class="bag-hint">It costs ${money(GUILD_FEE)} and you must be level ${GUILD_LEVEL}. The founder is the Guild Master. Make its badge from the pieces below: a shape, a pattern, a symbol and its colours.${G === 'Dark Guild' ? ' A Dark Guild takes only monsters.' : ''}</p>
    ${makerHtml()}
    <div class="room-form"><label>${G} name <input type="text" data-guild-name maxlength="24" placeholder="3 to 24 letters" autocomplete="off"></label>
    <button type="button" class="gold-button small" data-group="found" data-kind="guild" ${c.level < GUILD_LEVEL || c.coins < GUILD_FEE ? 'disabled' : ''}>Found the ${G.toLowerCase()} (${money(GUILD_FEE)})</button></div>
    <h3 class="bag-sub">${G === 'Dark Guild' ? 'Dark Guilds' : 'Guilds'} of the realm</h3>
    ${rows || '<p class="bag-hint">No guild has been founded yet. Be the first!</p>'}`;
}

// For a guild's members: the badge, and for its Guild Master and recruiters the recruiting desk
// and the room.
export function guildExtrasHtml(v, c) {
  const g = v.guild, h = v.hall?.guild;
  if (!g || !h) return '';
  const atHall = guildHall.here();
  let out = '';
  if (g.mine) {
    out += maker.editing
      ? `<h3 class="bag-sub">A new badge</h3>${makerHtml()}<button type="button" class="gold-button small" data-guild="badge">Save the badge (${money(BADGE_FEE)})</button> <button type="button" class="link-button" data-guild-badge-cancel>Keep the old one</button>`
      : `<button type="button" class="link-button" data-guild-badge-edit>Change the badge (${money(BADGE_FEE)})</button>`;
  }
  if (h.recruiter) {
    const reqs = h.requests.map((r) => `<div class="sk-row"><span class="sk-icon">📜</span><span class="sk-name"><b>${esc(r.from)}</b><small>Lv ${r.level}${cls(r.cls)} asks to join</small></span>
      <button type="button" class="gold-button small" data-guild="decide" data-id="${r.id}" data-accept="1">Accept</button><button type="button" class="link-button" data-guild="decide" data-id="${r.id}">Turn down</button></div>`).join('');
    const scout = h.scout.map((x) => `<div class="sk-row"><span class="sk-icon">🔎</span><span class="sk-name"><b>${esc(x.name)}</b><small>Lv ${x.level}${cls(x.cls)} · looking for a guild</small></span>
      <button type="button" class="gold-button small" data-guild="invite" data-name="${esc(x.name)}">Invite</button></div>`).join('');
    out += `<h3 class="bag-sub">Recruiting</h3>
      <p class="bag-hint">${g.mine ? `You and your recruiters (${h.recruiters.length ? h.recruiters.map(esc).join(', ') : 'none yet'}; up to ${RECRUITERS_MAX}, chosen from the members above)` : 'You are one of the guild\'s recruiters. You and the Guild Master'} invite players and answer their requests to join.</p>
      <h4 class="bm-h">Requests to join</h4>${reqs || '<p class="bag-hint">No requests waiting.</p>'}
      <h4 class="bm-h">Players looking for a guild</h4>${scout || '<p class="bag-hint">Nobody new is on the list right now.</p>'}`;
  }
  if (g.mine) {
    out += `<h4 class="bm-h">Who may ask to join</h4>
      <div class="room-form"><label>Lowest level <input type="number" min="1" max="1000" data-guild-minlevel value="${h.minLevel}"></label>
      <label class="bm-check"><input type="checkbox" data-guild-open ${h.open ? 'checked' : ''}> Take requests to join</label>
      <button type="button" class="gold-button small" data-guild="rules">Save</button></div>
      <h4 class="bm-h">A recruiter from the Hall</h4>
      <p class="bag-hint">${h.npc ? `<b>${esc(h.npc.name)}</b> works for you for ${days(h.npc.until)} more: they invite players of level ${h.npc.minLevel} and over who are looking for a guild, and answer requests (yes from level ${h.npc.minLevel}, no below it) while there is room.` : `Hire one of the Hall's recruiters (like ${esc(NPC_RECRUITERS[0])}) for a week. They invite good players looking for a guild and answer requests to join for you, by the lowest level you choose.`}</p>
      <div class="room-form"><label>Recruit from level <input type="number" min="1" max="1000" data-guild-npclevel value="${h.npc?.minLevel || Math.max(1, c.level - 20)}"></label>
      <button type="button" class="gold-button small" data-guild="npc" ${c.coins < NPC_FEE ? 'disabled' : ''}>${h.npc ? 'Another week' : 'Hire for a week'} (${money(NPC_FEE)})</button>
      ${h.npc ? '<button type="button" class="link-button" data-guild="npc-off">Let them go</button>' : ''}</div>`;
  }
  // the guild's room upstairs in the Hall
  const room = h.room && GUILD_ROOMS.find((r) => r.id === h.room.id);
  out += `<h4 class="bm-h">The guild's room</h4>
    <p class="bag-hint">${room ? `Your guild has the <b>${esc(room.name)}</b> upstairs in the Main Guild Hall for ${days(h.room.until)} more. Only your members may go in.` : 'A guild can rent a room of its own upstairs in the Main Guild Hall, a week at a time. Only its members may go in.'}</p>
    ${g.mine ? (room
      ? `<button type="button" class="gold-button small" data-guild="room" data-room="${room.id}" ${c.coins < GUILD_ROOM_FEE ? 'disabled' : ''}>Another week (${money(GUILD_ROOM_FEE)})</button>`
      : atHall ? `<div class="bm-rooms">${GUILD_ROOMS.map((r) => `<button type="button" class="gold-button small" data-guild="room" data-room="${r.id}" ${c.coins < GUILD_ROOM_FEE ? 'disabled' : ''}>${esc(r.name)} · ${money(GUILD_ROOM_FEE)} a week</button>`).join('')}</div>`
      : '<p class="bag-hint">Rent one at the Main Guild Hall.</p>') : ''}`;
  return out;
}
