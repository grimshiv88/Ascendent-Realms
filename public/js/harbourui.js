// The two windows of a harbour: the Shipwright (buy a boat, have one built from your own timber,
// sell one back) and the Harbour Master (hire a boat by the hour, put your own in the water, have
// it brought round from where you left it). The rules are in data/boats.mjs.
import { BOATS, BOAT_IDS, boatItem, buildFee, fetchFee, berth, harbourById, harbourLand, SELL_SHARE } from './data/boats.mjs';
import { ITEMS } from './data/items.mjs';
import { money } from './data/money.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const mins = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const needsText = (id) => BOATS[id].build.needs.map(([it, n]) => `${n} ${ITEMS[it].name}`).join(', ');
const spec = (B) => `${B.len} m long · up to ${Math.round(B.full * 3.6)} km/h${B.shore ? ' · stays near the coast' : ' · crosses open sea'} · level ${B.level}`;
// how far the boat you left out lies from this harbour's berth for it, in kilometres
const away = (h, out) => { const b = berth(h, out.id); return Math.hypot(out.x - b.x, out.z - b.z) / 1000; };

// `d` is { harbour, who } from the world; `out` the boat you have in the water (world.boatOut())
export function renderHarbour(el, game, d, { out = null, message = '', bad = false } = {}) {
  const c = game.character, h = d.harbour, now = Date.now();
  const own = (id) => game.has(boatItem(id));
  let body;
  if (d.who === 'wright') {
    const job = c.boatBuild;
    const jobLine = !job ? ''
      : job.done <= now ? (job.at === h.id
        ? `<p class="sys-top">Your <b>${BOATS[job.id].name}</b> is finished.</p><div class="land-actions"><button type="button" class="sys-button" data-harbour="collect">Take her over</button></div>`
        : `<p class="sys-top">Your <b>${BOATS[job.id].name}</b> is finished, at ${esc(harbourById(job.at)?.name || 'another harbour')}. Collect her from the Shipwright there.</p>`)
        : `<p class="sys-top">Your <b>${BOATS[job.id].name}</b> is on the stocks${job.at === h.id ? '' : ` at ${esc(harbourById(job.at)?.name || 'another harbour')}`}: ready in ${mins(job.done - now)}.</p>`;
    body = `<p class="sys-hint">Buy a boat ready-made, or bring the timber and he builds it for a smaller fee. You have ${money(c.coins)}.</p>
      ${jobLine}
      ${BOAT_IDS.map((id) => {
    const B = BOATS[id], low = c.level < B.level, mine = own(id), afloat = out?.id === id && !out.hire;
    return `<div class="boat-row"><p class="sys-top">${B.icon} <b>${B.name}</b> <span>·</span> ${spec(B)}</p>
        <p class="sys-hint">${esc(B.text)}</p>
        <div class="land-actions">${mine
    ? `<button type="button" class="sys-button ghost" data-harbour="sell:${id}" ${afloat ? 'disabled' : ''}>Sell for ${money(Math.round(B.price * SELL_SHARE))}${afloat ? ' (take her out of the water first)' : ''}</button>`
    : `<button type="button" class="sys-button" data-harbour="buy:${id}" ${low ? 'disabled' : ''}>Buy · ${money(B.price)}</button>
          <button type="button" class="sys-button ghost" data-harbour="build:${id}" ${low || job ? 'disabled' : ''} title="Needs ${needsText(id)}">Build · ${money(buildFee(id, c.cls))} + ${needsText(id)} · ${mins(B.build.mins * 60000)}</button>`}</div></div>`;
  }).join('')}
      <div class="land-actions"><button type="button" class="sys-button ghost" data-harbour="cloth">Buy a bolt of Sailcloth · ${money(ITEMS.sailcloth.price)}</button></div>`;
  } else {
    const km = out ? away(h, out) : 0;
    const outLine = !out ? '<p class="sys-top">You have no boat in the water.</p>'
      : `<p class="sys-top">Your ${out.hire ? 'hired ' : ''}<b>${BOATS[out.id].name}</b> lies ${km < 0.15 ? 'here' : `${km.toFixed(1)} km away`}${out.hire ? ` <span>·</span> hire paid for ${mins(out.hire - now)} more` : ''}.</p>
        <div class="land-actions">${km >= 0.15 ? `<button type="button" class="sys-button" data-harbour="fetch">Have her brought here · ${money(fetchFee(out.id, km))}</button>` : ''}
          <button type="button" class="sys-button ghost" data-harbour="stow">${out.hire ? 'Hand her back' : 'Take her out of the water'}</button></div>`;
    const mineList = BOAT_IDS.filter((id) => own(id) && !(out?.id === id && !out.hire));
    body = `<p class="sys-hint">One boat of yours can be in the water at a time. She stays where you leave her. You have ${money(c.coins)}.</p>
      ${outLine}
      ${mineList.length ? `<p class="sys-top">Your boats ashore</p><div class="land-actions">${mineList.map((id) => `<button type="button" class="sys-button" data-harbour="launch:${id}">${BOATS[id].icon} Put the ${BOATS[id].name} in the water</button>`).join('')}</div>` : ''}
      <p class="sys-top">Hire a boat by the hour</p>
      ${BOAT_IDS.map((id) => {
    const B = BOATS[id];
    return `<div class="boat-row"><p class="sys-top">${B.icon} <b>${B.name}</b> <span>·</span> ${spec(B)}</p>
        <div class="land-actions"><button type="button" class="sys-button ghost" data-harbour="hire:${id}" ${c.level < B.level ? 'disabled' : ''}>Hire · ${money(B.hire)} an hour</button></div></div>`;
  }).join('')}
      <p class="sys-hint">A hire renews itself each hour while you are aboard and can pay. Step off after that and the harbour's crew takes her back.</p>`;
  }
  el.innerHTML = `
    <div class="system-window" role="dialog" aria-label="${d.who === 'wright' ? 'Shipwright' : 'Harbour Master'}">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>${d.who === 'wright' ? 'Shipwright' : 'Harbour Master'} · ${esc(h.name)}</h2></div>
      <p class="sys-top">${esc(harbourLand(h))}</p>
      <p class="sys-msg${bad ? ' bad' : ''}" role="status">${esc(message)}</p>
      ${body}
    </div>`;
}

const WHY = { level: 'Your level is too low for her', have: 'You already own one', coins: 'You can\'t afford that', full: 'Your bag is full', busy: 'He is already building a boat for you', needs: 'You don\'t have the materials', wait: 'She isn\'t ready yet', locked: 'He won\'t sell you that' };

// A button of either window was pressed (`v` is its data-harbour value): does it, and gives
// { message, bad } to show. `world` puts boats in the water and takes them out.
export function harbourAct(v, game, world, d) {
  const [act, id] = v.split(':'), B = BOATS[id], h = d.harbour, out = world.boatOut();
  const no = (why) => ({ message: WHY[why] || 'That can\'t be done', bad: true });
  const ok = (message) => ({ message, bad: false });
  if (act === 'buy') { const r = game.boatBuy(id); return r === 'ok' ? ok(`The ${B.name} is yours. Ask the Harbour Master to put her in the water`) : no(r); }
  if (act === 'build') { const r = game.boatBuild(id, h.id); return r === 'ok' ? ok(`He lays her keel today. Come back in ${mins(B.build.mins * 60000)}`) : no(r); }
  if (act === 'collect') { const r = game.boatCollect(h.id); return r === 'ok' ? ok('She is yours. Ask the Harbour Master to put her in the water') : no(r); }
  if (act === 'sell') {
    if (out?.id === id && !out.hire) return no();
    const got = game.boatSell(id);
    return got ? ok(`Sold for ${money(got)}`) : no();
  }
  if (act === 'cloth') { const r = game.boatCloth(); return r === 'ok' ? ok('A bolt of Sailcloth is in your bag') : no(r); }
  if (act === 'launch') {
    if (!game.has(boatItem(id))) return no();
    world.launchBoat(id, h, 0);
    return ok(`Your ${B.name} is at the ${B.len > 10 ? 'pier' : 'jetty'}. Press Open beside her to step aboard`);
  }
  if (act === 'hire') {
    const until = game.boatHire(id);
    if (typeof until !== 'number') return no(until);
    world.launchBoat(id, h, until);
    return ok(`The ${B.name} is yours for an hour, at the ${B.len > 10 ? 'pier' : 'jetty'}. Press Open beside her to step aboard`);
  }
  if (act === 'stow' && out) { world.stowBoat(); return ok(out.hire ? 'Handed back' : `Your ${BOATS[out.id].name} is out of the water, kept for you`); }
  if (act === 'fetch' && out) {
    if (!game.pay(fetchFee(out.id, away(h, out)))) return no('coins');
    world.launchBoat(out.id, h, out.hire || 0);
    return ok(`The crew has brought your ${BOATS[out.id].name} round`);
  }
  return no();
}
