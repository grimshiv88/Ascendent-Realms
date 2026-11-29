// The Pets window: every creature you own (horses, donkeys, camels, wyverns, dragons), each with its
// own numbers (no two are alike: see data/pets.mjs), its level and skills, and its orders: fight
// beside you, just follow, stay, go home or to your land, or go free.
import { ITEMS } from './data/items.mjs';
import { MOUNTS } from './data/mounts.mjs';
import { PET_SKILLS, ORDERS, SKILL_EVERY, REVIVE_ITEM, REVIVE_SECS, natureWords, coatWord, petExpToNext, skillLine, mountOf, isBeastPet, habitatOf } from './data/pets.mjs';
import { keyName, codeFor } from './data/controls.mjs';
import { HOST_ORDERS, REST_SECS, KILLS_PER_LEVEL } from './data/host.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pct = (v) => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
const bar = (cls, now, max, label) => `<div class="pet-bar ${cls}" role="img" aria-label="${esc(label)}"><i style="width:${Math.max(0, Math.min(100, (now / max) * 100)).toFixed(1)}%"></i><span>${esc(label)}</span></div>`;
const WHERE = { out: 'With you', riding: 'You are riding it', land: 'Waiting on your land', home: 'Resting at home', away: 'Not called', fallen: 'Fallen' };

// A Soulbinder's host (world.hostList()): the orders for all of them, and each soul bound
const HOST_WHERE = { out: 'Beside you', waiting: 'Waiting: too many out at once', lantern: 'In your Soul Lantern', resting: 'Resting in the lantern' };
function hostHtml(h, freeing) {
  const order = (id) => `<button type="button" class="pet-order" data-host-order="${id}" aria-pressed="${h.order === id}" title="${esc(HOST_ORDERS[id].text)}">${esc(HOST_ORDERS[id].name)}</button>`;
  const rows = h.souls.map((q) => `<li class="host-soul ${q.where}">
      <b>${esc(q.title)}</b> <small>Lv ${q.level}</small> <span class="sys-hint">${esc(HOST_WHERE[q.where])}${q.where === 'resting' ? ` · ${q.left} s` : ''}</span>
      ${bar('hp', q.hp, q.maxHp, `Health ${q.hp} / ${q.maxHp}`)}
      <span class="sys-hint">ATK ${q.atk} · DEF ${q.def} · ${q.kills} foes beaten (${KILLS_PER_LEVEL - (q.kills % KILLS_PER_LEVEL)} more for a level)</span>
      <span class="pet-actions">${q.out ? `<button type="button" class="link-button" data-host-in="${q.id}">Into the lantern</button>` : `<button type="button" class="link-button" data-host-out="${q.id}">Call out</button>`}
      ${freeing === `s${q.id}` ? `<button type="button" class="gold-button small" data-host-free-yes="${q.id}">Yes, set it free for good</button> <button type="button" class="link-button" data-pet-free="">Keep it</button>` : `<button type="button" class="link-button" data-pet-free="s${q.id}">Set free</button>`}</span>
    </li>`).join('');
  return `<section class="pet-card host-card">
      <header><span class="pet-icon" aria-hidden="true">🏮</span><div><h3>Your host <small>${h.souls.length} of ${h.cap} souls</small></h3>
        <p>${h.field} can stand beside you at once; the rest wait in your Soul Lantern. More of both as you level.</p></div></header>
      <p class="sys-hint">Beat a monster, then stand beside its body and press ${esc(keyName(codeFor('interact')))} within a few seconds to bind its soul (it costs SP, and stronger souls slip away more often). A beaten soldier is not lost: it rests ${REST_SECS / 60} minutes in the lantern.</p>
      <h4>Orders</h4>
      <div class="pet-orders">${Object.keys(HOST_ORDERS).map(order).join('')}</div>
      <div class="pet-actions"><button type="button" class="gold-button small" data-host-out="all">Call them all out</button> <button type="button" class="gold-button small" data-host-in="all">All into the lantern</button></div>
      ${rows ? `<ul class="host-souls">${rows}</ul>` : '<p class="sys-hint">No souls bound yet.</p>'}
    </section>`;
}

// `pets`: world.pets(); `places`: world.petPlaces(); `names`: what you named them; `freeing`: the pet you are about to set free
export function renderPets(el, game, { pets = [], places = [], names = {}, message = '', freeing = null, host = null } = {}) {
  const feathers = game.count(REVIVE_ITEM);
  const cards = pets.map(({ item, rec, st, where, left }) => {
    const it = ITEMS[item], m = MOUNTS[mountOf(item)], n = st.nature, beast = isBeastPet(item);
    const hp = rec.hp ?? st.maxHp, words = natureWords(n);
    const line = skillLine(item), next = line.find((s) => !rec.skills.includes(s));
    const toSkill = SKILL_EVERY - ((rec.ups || 0) % SKILL_EVERY);
    const pace = beast ? `flies ${(m.fly * st.speed).toFixed(1)} m/s` : `runs ${(m.run * st.speed).toFixed(1)} m/s`;
    const fallen = where === 'fallen';
    const order = (id) => `<button type="button" class="pet-order" data-pet-order="${item}:${id}" aria-pressed="${rec.order === id}" title="${esc(ORDERS[id].text)}">${esc(ORDERS[id].name)}</button>`;
    const send = places.length
      ? places.map((p, i) => `<button type="button" class="gold-button small" data-pet-send="${item}:${i}">Send to ${esc(p.label)} <small>(${p.d < 1000 ? `${Math.round(p.d)} m` : `${(p.d / 1000).toFixed(1)} km`})</small></button>`).join('')
      : '<span class="sys-hint">Buy a plot of land and it can wait there for you.</span>';
    return `<section class="pet-card${fallen ? ' fallen' : ''}">
      <header><span class="pet-icon" aria-hidden="true">${it.icon}</span>
        <div><h3>${esc(names[item] || it.name)} <small>Lv ${rec.level}</small></h3>
        <p>${names[item] ? `${esc(it.name)} · ` : ''}${esc(WHERE[where])}${words ? ` · <b>${esc(words)}</b>` : ''}</p></div></header>
      ${fallen ? `<p class="pet-fallen" role="alert">It has fallen. ${left} s left: use a Phoenix Feather beside it (${esc(keyName(codeFor('interact')))}), or it is lost for good.</p>` : ''}
      ${bar('hp', hp, st.maxHp, `Health ${Math.max(0, Math.round(hp))} / ${st.maxHp}`)}
      ${bar('xp', rec.exp, petExpToNext(rec.level), `EXP ${rec.exp} / ${petExpToNext(rec.level)}`)}
      <dl class="pet-stats">
        <div><dt>Strength</dt><dd>${st.atk} <small>${pct(n.str)}</small></dd></div>
        <div><dt>Defence</dt><dd>${st.def}</dd></div>
        <div><dt>Speed</dt><dd>${pace} <small>${pct(st.speed)}</small></dd></div>
        <div><dt>Health</dt><dd>${st.maxHp} <small>${pct(n.hp)}</small></dd></div>
        <div><dt>Size</dt><dd>${Math.round(n.size * 100)}% <small>of its kind</small></dd></div>
        <div><dt>Colour</dt><dd>${esc(coatWord(n))}</dd></div>
      </dl>
      <h4>Skills</h4>
      <ul class="pet-skills">${rec.skills.map((s) => `<li><b>${PET_SKILLS[s].icon} ${esc(PET_SKILLS[s].name)}</b> ${esc(PET_SKILLS[s].text)}</li>`).join('')}</ul>
      <p class="sys-hint">${next ? `Next: ${esc(PET_SKILLS[next].name)}, in ${toSkill} more level${toSkill === 1 ? '' : 's'}. It earns EXP from every kill it helps with.` : 'It has learned every skill of its kind.'}</p>
      ${fallen ? '' : `<h4>Orders</h4>
      <div class="pet-orders">${Object.keys(ORDERS).map(order).join('')}</div>
      <div class="pet-actions">
        <button type="button" class="gold-button small" data-mount="${item}">Call it to me</button>
        <button type="button" class="gold-button small" data-ride="${item}">Get on / off</button>
        <button type="button" class="gold-button small" data-pet-send="${item}:home">Send home</button>
        ${send}
      </div>
      ${freeing === item
    ? `<p class="pet-free" role="alert">Set your ${esc(it.name.toLowerCase())} free? It goes back to ${esc(habitatOf(item)?.name || 'the wilds')} and is no longer yours.
          <button type="button" class="gold-button small" data-pet-free-yes="${item}">Yes, set it free</button> <button type="button" class="link-button" data-pet-free="">Keep it</button></p>`
    : `<button type="button" class="link-button" data-pet-free="${item}">Set it free</button>`}`}
    </section>`;
  }).join('');
  el.innerHTML = `
    <div class="system-window quest-window pets-window" role="dialog" aria-label="Pets">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <h2 class="sys-title">Pets</h2>
      <p class="sys-hint">No two creatures are alike: each has its own size, colour, speed, strength and health. Phoenix Feathers in your bag: <b>${feathers}</b> (one brings a fallen pet, friend or creature back within ${REVIVE_SECS} seconds).</p>
      ${message ? `<p class="pet-msg" role="status">${esc(message)}</p>` : ''}
      ${host ? hostHtml(host, freeing) : ''}
      ${cards || '<p class="sys-hint">You have no pets yet. Buy a horse or a donkey at a Farm Stand, feed a wild horse or camel three times, or tame a wyvern or dragon: offer it raw meat again and again, or wear it down and use a Dragon Bridle.</p>'}
    </div>`;
}
