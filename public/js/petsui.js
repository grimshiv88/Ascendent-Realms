// The Pets, mounts & ships window: everything you own that is not a thing in the bag. Three tabs:
//   Pets & mounts: every creature you own (horses, donkeys, camels, wyverns, dragons, hatchlings), each
//     with its own numbers (no two are alike: see data/pets.mjs), its level and skills, and its orders:
//     fight beside you, just follow, stay, go home or to your land, or go free. Call, ride and feed it.
//   Farm animals: your cows, goats, sheep, chickens and turkeys, and letting one out on your Farm land.
//   Ships: every boat you own, where she lies, and putting her in the water when you stand at a harbour.
// (They are still kept in character.inventory, so trades and saves are as before: see OWNED_KINDS.)
import { ITEMS } from './data/items.mjs';
import { MOUNTS, kmh, FLY_CAP, RUN_CAP } from './data/mounts.mjs';
import { PET_SKILLS, ORDERS, SKILL_EVERY, REVIVE_ITEM, REVIVE_SECS, natureWords, coatWord, petExpToNext, skillLine, mountOf, isBeastPet, habitatOf, petPlace } from './data/pets.mjs';
import { keyName, keyOrName, codeFor } from './data/controls.mjs';
import { HOST_ORDERS, REST_SECS, KILLS_PER_LEVEL } from './data/host.mjs';
import { LIVESTOCK, PER_PLOT, MAX_STOCK, readyAt } from './data/livestock.mjs';
import { BOATS, BOAT_IDS, boatItem, harbourById } from './data/boats.mjs';
import { EGG_ITEMS } from './data/eggs.mjs';

import { esc } from './esc.mjs';
const pct = (v) => `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
const bar = (cls, now, max, label) => `<div class="pet-bar ${cls}" role="img" aria-label="${esc(label)}"><i style="width:${Math.max(0, Math.min(100, (now / max) * 100)).toFixed(1)}%"></i><span>${esc(label)}</span></div>`;
const DOING = { grazing: 'Recharging', hunting: 'Hunting for a gem', eating: 'Taking in a gem' };
const WHERE = { out: 'With you', along: 'With you as a companion', riding: 'You are riding it', land: 'Waiting on your land', home: 'Resting at home', away: 'Not called', fallen: 'Fallen' };

// A Soulbinder's host (world.hostList()): the orders for all of them, and each soul bound
const HOST_WHERE = { out: 'Beside you', waiting: 'Waiting: too many out at once', lantern: 'In your Gem Lantern', resting: 'Resting in the lantern' };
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
      <header><span class="pet-icon" aria-hidden="true">🏮</span><div><h3>Your host <small>${h.souls.length} of ${h.cap} gems</small></h3>
        <p>${h.field} can stand beside you at once; the rest wait in your Gem Lantern. More of both as you level.</p></div></header>
      <p class="sys-hint">Beat a monster, then stand beside its wreck and press ${esc(keyName(codeFor('interact')))} within a few seconds to bind its gem (it costs GP, and stronger gems slip away more often). A beaten soldier is not lost: it rests ${REST_SECS / 60} minutes in the lantern.</p>
      <h4>Orders</h4>
      <div class="pet-orders">${Object.keys(HOST_ORDERS).map(order).join('')}</div>
      <div class="pet-actions"><button type="button" class="gold-button small" data-host-out="all">Call them all out</button> <button type="button" class="gold-button small" data-host-in="all">All into the lantern</button></div>
      ${rows ? `<ul class="host-souls">${rows}</ul>` : '<p class="sys-hint">No gems bound yet.</p>'}
    </section>`;
}

const km = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
const mins = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

// Farm animals: how many of each kind you own, how many are out on your land, and how many are ready
function farmHtml(game, herd) {
  const kinds = Object.entries(LIVESTOCK).filter(([, k]) => game.count(k.item) > 0);
  if (!kinds.length) return '<p class="sys-hint">You keep no farm creatures yet. Bloomhorns, Springhorns, Coilfleece, Sparkplumes and Fanplumes are sold at any Farm Stand. Buy a plot of land (L), set it to Farm, and let them out there.</p>';
  const now = Date.now(), total = herd.length;
  return `<p class="sys-hint">Stand on your own land set to Farm to let one out (${PER_PLOT} to a plot, ${MAX_STOCK} in all). Out on your land: <b>${total}</b>. Walk up to one and press ${esc(keyName(codeFor('interact')))} when it is ready.</p>
    ${kinds.map(([id, k]) => {
    const it = ITEMS[k.item], have = game.count(k.item), mine = herd.filter((e) => e.kind === id), ready = mine.filter((e) => now >= readyAt(e)).length;
    return `<section class="pet-card owned-card"><header><span class="pet-icon" aria-hidden="true">${it.icon}</span>
        <div><h3>${esc(it.name)} <small>${have > 1 ? `${have} of them` : 'one'}</small></h3>
        <p>${mine.length} out on your land${mine.length ? ` · ${ready} ready to ${esc(k.verb.toLowerCase().replace(/ from$/, ''))}` : ''}</p></div></header>
      <p class="sys-hint">${esc(it.text)}</p>
      <div class="pet-actions">${mine.length < have ? `<button type="button" class="gold-button small" data-let-out="${k.item}">Let one out here</button>` : '<span class="sys-hint">All of them are out on your land.</span>'}</div>
    </section>`;
  }).join('')}`;
}

// Ships: every boat you own, the one in the water, one being built, and launching at a harbour
function shipsHtml(game, { out = null, harbour = null, dist = null } = {}) {
  const c = game.character, now = Date.now();
  const mine = BOAT_IDS.filter((id) => game.has(boatItem(id)));
  const job = c.boatBuild;
  const jobLine = !job ? '' : `<p class="sys-hint">${BOATS[job.id].icon} Your <b>${esc(BOATS[job.id].name)}</b> ${job.done <= now ? 'is finished' : `is on the stocks, ready in ${mins(job.done - now)}`}, at ${esc(harbourById(job.at)?.name || 'a harbour')}. ${job.done <= now ? 'Collect her from the Shipwright there.' : ''}</p>`;
  const hired = out?.hire ? `<p class="sys-hint">${BOATS[out.id].icon} A hired <b>${esc(BOATS[out.id].name)}</b> is in the water${dist ? `, ${km(dist(out.x, out.z))} away` : ''} · paid for ${mins(out.hire - now)} more.</p>` : '';
  const at = harbour ? `<p class="sys-hint">⚓ You are at <b>${esc(harbour.name)}</b>: you can put a boat in the water here.</p>`
    : '<p class="sys-hint">To put a boat in the water, stand at any harbour (⚓ on the map). One of your boats can be in the water at a time, and she stays where you leave her.</p>';
  const cards = mine.map((id) => {
    const B = BOATS[id], afloat = out && !out.hire && out.id === id, far = afloat && dist ? dist(out.x, out.z) : 0;
    const acts = harbour
      ? (afloat ? `<button type="button" class="gold-button small" data-ship="stow:${id}">Take her out of the water</button>` : `<button type="button" class="gold-button small" data-ship="launch:${id}">Put her in the water here</button>`)
      : '';
    return `<section class="pet-card owned-card"><header><span class="pet-icon" aria-hidden="true">${B.icon}</span>
        <div><h3>${esc(B.name)} <small>${B.len} m</small></h3>
        <p>${afloat ? `In the water, ${far < 150 ? 'right here' : `${km(far)} away`}` : 'Kept ashore'} · up to ${Math.round(B.sea * 3.6)} km/h at sea${B.shore ? ' · stays near the coast' : ' · crosses open sea'}</p></div></header>
      ${afloat && far >= 150 ? '<p class="sys-hint">Any Harbour Master can have her brought round to his harbour, for a fee.</p>' : ''}
      ${acts ? `<div class="pet-actions">${acts}</div>` : ''}
    </section>`;
  }).join('');
  return `${at}${jobLine}${hired}${cards || '<p class="sys-hint">You own no boats yet. Buy one from a Shipwright at any harbour, or bring him the timber to build one. A Harbour Master hires them out by the hour.</p>'}`;
}

// Hatchlings: baby dragons and wyverns that follow you
function hatchlingsHtml(game) {
  return Object.keys(EGG_ITEMS).filter((id) => EGG_ITEMS[id].kind === 'pet' && game.has(id)).map((id) => {
    const it = ITEMS[id];
    return `<section class="pet-card owned-card"><header><span class="pet-icon" aria-hidden="true">${it.icon}</span>
        <div><h3>${esc(it.name)}</h3><p>Follows you everywhere</p></div></header>
      <p class="sys-hint">${esc(it.text)}</p></section>`;
  }).join('');
}

export const PET_TABS = [['pets', 'Pets & mounts'], ['farm', 'Farm creatures'], ['ships', 'Ships']];

// `pets`: world.pets(); `places`: world.petPlaces(); `names`: what you named them; `freeing`: the pet you are about to set free;
// `tab`: which part is open; `herd`: world.herd(); `ships`: { out: world.boatOut(), harbour: world.harbourHere(), dist: world.distTo }
export function renderPets(el, game, { pets = [], places = [], names = {}, message = '', freeing = null, host = null, tab = 'pets', herd = [], ships = {}, chosen = null } = {}) {
  const mountKey = esc(keyOrName('mount'));
  const feathers = game.count(REVIVE_ITEM);
  const cards = pets.map(({ item, rec, st, where, left, doing }) => {
    const it = ITEMS[item], m = MOUNTS[mountOf(item)], n = st.nature, beast = isBeastPet(item);
    const hp = rec.hp ?? st.maxHp, words = natureWords(n);
    const line = skillLine(item), next = line.find((s) => !rec.skills.includes(s));
    const toSkill = SKILL_EVERY - ((rec.ups || 0) % SKILL_EVERY);
    const pace = beast ? `flies ${kmh(Math.min(FLY_CAP, m.fly * st.speed))} km/h` : `runs ${kmh(Math.min(RUN_CAP, m.run * st.speed))} km/h`;
    const fallen = where === 'fallen';
    // (every mount gets hungry as you ride it; left to itself it grazes, or a dragon or wyvern hunts)
    const fed = game.mountFed?.(item) ?? null;
    const near = where === 'out' || where === 'riding';
    const order = (id) => `<button type="button" class="pet-order" data-pet-order="${item}:${id}" aria-pressed="${rec.order === id}" title="${esc(ORDERS[id].text)}">${esc(ORDERS[id].name)}</button>`;
    const send = places.length
      ? places.map((p, i) => `<button type="button" class="gold-button small" data-pet-send="${item}:${i}">Send to ${esc(petPlace(p, item).label)} <small>(${p.d < 1000 ? `${Math.round(p.d)} m` : `${(p.d / 1000).toFixed(1)} km`})</small></button>`).join('')
      : '<span class="sys-hint">Buy a plot of land and it can wait there for you.</span>';
    return `<section class="pet-card${fallen ? ' fallen' : ''}">
      <header><span class="pet-icon" aria-hidden="true">${it.icon}</span>
        <div><h3>${esc(names[item] || it.name)} <small>Lv ${rec.level}</small></h3>
        <p>${names[item] ? `${esc(it.name)} · ` : ''}${esc(WHERE[where])}${doing ? ` · ${esc(DOING[doing])}` : ''}${words ? ` · <b>${esc(words)}</b>` : ''}</p></div></header>
      ${fallen ? `<p class="pet-fallen" role="alert">It has fallen. ${left} s left: use a Emberwing Feather beside it (${esc(keyName(codeFor('interact')))}), or it is lost for good.</p>` : ''}
      ${bar('hp', hp, st.maxHp, `Health ${Math.max(0, Math.round(hp))} / ${st.maxHp}`)}
      ${bar('xp', rec.exp, petExpToNext(rec.level), `EXP ${rec.exp} / ${petExpToNext(rec.level)}`)}
      ${fed != null ? bar('fed', fed, 100, `Charge ${Math.round(fed)}%${fed < 15 ? (beast ? ' · too low to fly fast' : ' · too low to gallop') : ''}`) : ''}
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
      ${chosen === item
    ? `<p class="pet-chosen">★ Your chosen mount: <b>${mountKey}</b> calls it, gets you on beside it, and off again.</p>`
    : fallen ? '' : `<button type="button" class="gold-button small pet-choose" data-mount-pick="${item}">★ Choose this one for ${mountKey}</button>`}
      ${fallen ? '' : `<h4>Orders</h4>
      <div class="pet-orders">${Object.keys(ORDERS).map(order).join('')}</div>
      <div class="pet-actions">
        <button type="button" class="gold-button small" data-mount="${item}">${chosen === item ? 'Call it to me' : 'Call it to ride'}</button>
        ${chosen !== item && !['along', 'out', 'riding'].includes(where) ? `<button type="button" class="gold-button small" data-pet-along="${item}">Bring along as a companion</button>` : ''}
        <button type="button" class="gold-button small" data-ride="${item}">Get on / off</button>
        ${fed != null && near ? `<button type="button" class="gold-button small" data-feed-mount>Charge it</button>` : ''}
        <button type="button" class="gold-button small" data-pet-send="${item}:home">Send home</button>
        ${send}
      </div>
      ${freeing === item
    ? `<p class="pet-free" role="alert">Set your ${esc(it.name.toLowerCase())} free? It goes back to ${esc(habitatOf(item)?.name || 'the wilds')} and is no longer yours.
          <button type="button" class="gold-button small" data-pet-free-yes="${item}">Yes, set it free</button> <button type="button" class="link-button" data-pet-free="">Keep it</button></p>`
    : `<button type="button" class="link-button" data-pet-free="${item}">Set it free</button>`}`}
    </section>`;
  }).join('');
  const babies = hatchlingsHtml(game);
  const petsPart = `<p class="sys-hint">No two creatures are alike: each has its own size, colour, speed, strength and health. Emberwing Feathers in your bag: <b>${feathers}</b> (one brings a fallen pet, friend or creature back within ${REVIVE_SECS} seconds). Hold a mount cell, hay or carrots in your hand (from the bag) and a run-down Galemane takes them first. Left standing on open ground, a Galemane, Packling or Dunestrider recharges by itself; a dragon or wyvern told to stay (or waiting on your land) hunts weaker wild creatures nearby for their cores when it runs low. One key works for every mount (${mountKey}, change it in Controls): press it and your chosen mount comes, press it beside it to get on, and again to get off.</p>
      ${host ? hostHtml(host, freeing) : ''}
      ${cards}${babies}
      ${cards || babies ? '' : '<p class="sys-hint">You have no pets yet. Buy a Galemane, a Packling or a Dunestrider at a Farm Stand, give a wild Galemane or Dunestrider a cell three times, or tame a wyvern or dragon: offer it drained cells again and again, or wear it down and use a Dragon Bridle.</p>'}`;
  const part = tab === 'farm' ? farmHtml(game, herd) : tab === 'ships' ? shipsHtml(game, ships) : petsPart;
  el.innerHTML = `
    <div class="system-window quest-window pets-window" role="dialog" aria-label="Pets, mounts and ships">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <h2 class="sys-title">Pets, mounts &amp; ships</h2>
      <div class="sw-tabs" role="tablist">${PET_TABS.map(([id, label]) => `<button type="button" class="sw-tab" role="tab" data-pets-tab="${id}" aria-pressed="${tab === id}" aria-selected="${tab === id}">${label}</button>`).join('')}</div>
      ${message ? `<p class="pet-msg" role="status">${esc(message)}</p>` : ''}
      ${part}
    </div>`;
}
