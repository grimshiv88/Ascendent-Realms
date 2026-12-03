// The Land window: shows the plot you picked on the grid (press L), and lets you buy it,
// choose what it is for, and clear and level it.
import { PURPOSES, PURPOSE_FEE, prepareCost, clearCost, PLOT, REACH, plotSpread, STEEP } from './data/land.mjs';
import { THEMES, SIZES, cavePrice, caveOres, strongCave } from './data/depths.mjs';
import { ITEMS } from './data/items.mjs';
import { money } from './data/money.mjs';
import { MAX_RENT_WEEKS } from './data/land.mjs';
import { cityPlan, HOUSE_PRICE, ESTATE_ID } from './data/citylayout.mjs';
import { CITY_R } from './data/citylevels.mjs';
import { drawCityPlan, MINE_FILL } from './world/cityplan.js';
import { underColosseum } from './data/arena.mjs';
import { keyOrName } from './data/controls.mjs';
import { TIERS } from './data/citylevels.mjs';
import { socialClass, SOCIAL_NAME, UPKEEP, PERKS, PREPAY_WEEKS, WEEK_MS, KEEP_TO_RISE_MS } from './data/standing.mjs';

import { esc } from './esc.mjs';
import { COUNTRY_PLOTS } from './data/building.mjs';

// `plot` is { ix, iz, owned, why, river } (the one last tapped); `choice` is the purpose picked on the
// cards; `basket` the plots chosen to buy together [{ix, iz, price}]
// Plots in the basket may carry `nation` (inside your own nation: free, and `zone` says how you
// marked it) or `offer` (another nation's Emperor sells or rents it out: { mode, price, by }).
// `lease`: the plot is one you rent ({ by, until, price }). `weeks`, `zoneMode`: what is picked.
const ZONE_WORDS = { closed: 'not for sale', sale: 'for sale', rent: 'for rent' };
// `prep`: what to do to land as soon as it is bought ('none', 'clear' or 'flatten'). `shaper`: this
// admin has the Shape the land power (clear and flatten anyone's plot, for free).
export function renderLand(el, plot, game, { choice = 'house', message = '', busy = false, basket = [], total: cost = null, mine: chosenMine = [], toward = null, lease = null, weeks = 1, zoneMode = 'sale', prep = 'none', shaper = false, why = null } = {}) {
  const c = game.character;
  const owned = plot.owned;
  const mine = owned?.mine;
  // an admin with Shape the land: clear or flatten this plot, whoever owns it, for nothing
  const shaperRow = (o, b) => (!shaper || Number.isFinite(o.flat) ? '' : `<h3 class="sys-sub">👑 Shape the land <small>admin, free</small></h3>
      <div class="land-actions">${o.cleared ? '' : `<button type="button" class="sys-button ghost" data-land-shape="clear" ${b ? 'disabled' : ''}>Clear it</button>`}<button type="button" class="sys-button ghost" data-land-shape="flatten" ${b ? 'disabled' : ''}>Flatten it</button></div>`);
  const purposeCards = (current) => `<div class="land-purposes">${Object.entries(PURPOSES).map(([id, p]) => `
      <button type="button" class="land-purpose" data-land-pick="${id}" aria-pressed="${choice === id}" style="--pc:${p.color}">
        <b>${p.name}${current === id ? ' <small>(now)</small>' : ''}</b><span>${esc(p.text)}</span></button>`).join('')}</div>`;
  let body;
  const total = cost ?? basket.reduce((a, p) => a + p.price, 0); // (land on your own island, inside your own nation, or from a founder's grant, is free)
  const freeKey = (p) => !p.nation && !p.offer && why?.free?.has(`${p.ix},${p.iz}`);
  const chip = (p) => (freeKey(p) ? 'free' : p.nation ? `your nation · ${ZONE_WORDS[p.zone?.mode || 'closed']}${p.zone?.price ? ` ${money(p.zone.price)}${p.zone.mode === 'rent' ? '/week' : ''}` : ''}`
    : p.offer ? `${money(p.offer.price)}${p.offer.mode === 'rent' ? ' a week' : ''} · ${esc(p.offer.by)}'s nation` : money(p.price));
  const weekPicker = (attr) => `<div class="land-actions">${Array.from({ length: MAX_RENT_WEEKS }, (_, i) => i + 1).map((w) => `<button type="button" class="sys-button${w === weeks ? '' : ' ghost'}" data-land-weeks="${w}" aria-pressed="${w === weeks}">${w} week${w === 1 ? '' : 's'}</button>`).join('')}</div>${attr}`;
  const renting = basket.length && basket.every((p) => p.offer?.mode === 'rent');
  if (!owned && renting) {
    const n = basket.length, rentTotal = basket.reduce((a, p) => a + p.offer.price, 0) * weeks;
    body = `<p class="sys-top">Chosen to rent: <b>${n} plot${n === 1 ? '' : 's'}</b> <span>·</span> ${money(rentTotal / weeks)} a week <span>·</span> You have <b>${money(c.coins)}</b></p>
      <div class="land-basket">${basket.map((p) => `<button type="button" class="land-chip" data-land-unpick="${p.ix},${p.iz}" title="Take it out">${p.ix}, ${p.iz} <small>${chip(p)}</small> ×</button>`).join('')}</div>
      <p class="sys-hint">This land belongs to its nation's Emperor, who rents it out. It is yours to use and build on while you pay. When your time runs out, the land goes back to the nation with whatever you built on it, so rent more weeks before then (up to ${MAX_RENT_WEEKS} weeks ahead).</p>
      <h3 class="sys-sub">For how long?</h3>${weekPicker('')}
      <h3 class="sys-sub">What will this land be for?</h3>${purposeCards(null)}
      <div class="land-actions"><button type="button" class="sys-button" data-land-rent ${busy ? 'disabled' : ''}>${c.coins < rentTotal ? 'Not enough coins' : `Rent ${n === 1 ? 'it' : `all ${n}`} for ${weeks} week${weeks === 1 ? '' : 's'}: ${money(rentTotal)}`}</button>
        <button type="button" class="sys-button ghost" data-land-clear ${busy ? 'disabled' : ''}>Clear</button></div>`;
  } else if (!owned && basket.length) {
    const n = basket.length;
    const someRent = basket.some((p) => p.offer?.mode === 'rent');
    const ours = basket.every((p) => p.nation);
    // clearing or flattening it straight after buying (workers do it at once; it is paid with the land)
    const prepCost = (how) => (how === 'clear' ? n * clearCost(c.cls) : how === 'flatten' ? basket.reduce((a, p) => a + prepareCost(p.ix, p.iz, c.cls), 0) : 0);
    const steep = basket.filter((p) => plotSpread(p.ix, p.iz) > STEEP).length;
    const pay = total + prepCost(prep);
    const prepWords = { none: 'Leave it as it is', clear: 'Clear it', flatten: 'Clear and flatten it' };
    // why it costs what it does: which plots are free for you, and which you pay for
    const paid = basket.filter((p) => !p.nation && !freeKey(p) && (p.price || p.offer));
    const left = Object.values(why?.grantLeft || {}).reduce((a, b) => a + b, 0), used = Object.values(why?.grants || {}).reduce((a, b) => a + b, 0);
    const isleFree = basket.filter(freeKey).length - used; // (free because the whole island is yours)
    const whyText = [
      used ? `<b>${used}</b> free from your founder's grant (you had <b>${left}</b> free plots left on this land; ${left > used ? `${left - used} after this` : 'this uses the last of them'})` : '',
      isleFree > 0 ? `<b>${isleFree}</b> free on ${left === Infinity ? 'the land you founded (all of it is free for you)' : 'your own island'}` : '',
      why?.home ? `<b>${why.home}</b> free inside your nation's borders` : '',
      paid.length ? `<b>${paid.length}</b> to pay for (${money(paid.reduce((a, p) => a + p.price, 0))}, shown first): ${used && left <= used ? `your free grant does not cover ${paid.length === 1 ? 'it' : 'them'}` : `${paid.length === 1 ? 'it is' : 'they are'} outside the land that is free for you`}` : '',
    ].filter(Boolean);
    body = `<p class="sys-top">Chosen: <b>${n} plot${n === 1 ? '' : 's'}</b> <span>·</span> Total <b>${money(total)}</b> <span>·</span> You have <b>${money(c.coins)}</b></p>
      <div class="land-basket">${[...paid, ...basket.filter((p) => !paid.includes(p))].map((p) => `<button type="button" class="land-chip${paid.includes(p) && why?.free?.size ? ' paid' : ''}" data-land-unpick="${p.ix},${p.iz}" title="Take it out">${p.ix}, ${p.iz} <small>${chip(p)}${plotSpread(p.ix, p.iz) > STEEP ? ' · steep' : ''}</small> ×</button>`).join('')}</div>
      ${whyText.length > 1 || paid.length ? `<p class="sys-hint land-why">Of these: ${whyText.join('; ')}.${paid.length ? ' Paid plots are marked with their price; free ones say free. Once you own ' + COUNTRY_PLOTS + ' plots joined together you rule a nation, and empty land inside its borders is free for you.' : ''}</p>` : ''}
      <p class="sys-hint">Tap more squares on the grid, or on the Map (${esc(keyOrName('map'))}), to add them; tap one again to take it out. On the Map you can also hold still for a moment, then drag to choose a whole box of squares. Blue river squares can be bought beside your land, or beside land you choose with them. You can buy up to ${REACH} m from where you stand.</p>
      <h3 class="sys-sub">What will this land be for?</h3>${purposeCards(null)}
      <h3 class="sys-sub">Clear and flatten it too?</h3>
      <p class="sys-hint"><b>Clear</b> takes away the trees, rocks and grass; the ground keeps its shape. <b>Flatten</b> clears it and makes each plot one level, ready to build on${steep ? ` (${steep === n ? (n === 1 ? 'this plot is' : 'they are all') : `${steep} of them are`} steep: you must flatten steep land before you build on it)` : ''}. Workers do it as soon as the land is yours, paid with it. You can also do it later: tap your own land on the grid and the Clear and Flatten buttons are in this window.${c.cls === 'builder' ? ' Builders pay half.' : ''}</p>
      <div class="land-actions land-prep" role="radiogroup" aria-label="Clear and flatten it too?">${Object.entries(prepWords).map(([how, w]) => `<button type="button" role="radio" class="sys-button${prep === how ? '' : ' ghost'}" data-land-prep="${how}" aria-checked="${prep === how}">${w}${how === 'none' ? '' : ` · +${money(prepCost(how))}`}</button>`).join('')}</div>
      ${someRent ? '<p class="sys-msg bad">Some of these plots are only for rent. Take them out to buy the rest, or choose only them to rent.</p>' : ''}
      <div class="land-actions"><button type="button" class="sys-button" data-land-buy ${busy || someRent ? 'disabled' : ''}>${c.coins < pay ? `Not enough coins (needs ${money(pay)})` : `${total ? 'Buy' : 'Take'} ${n === 1 ? 'it' : `all ${n}`} as ${PURPOSES[choice].name}${prep === 'none' ? '' : prep === 'clear' ? ', cleared,' : ', cleared and flattened,'} ${pay ? `for ${money(pay)}` : ': free for you here'}`}</button>
        <button type="button" class="sys-button ghost" data-land-clear ${busy ? 'disabled' : ''}>Clear</button></div>
      ${ours ? `<h3 class="sys-sub">Your nation's land</h3>
        <p class="sys-hint">As its Emperor, this land is yours. Nobody else can take any of it until you put it up for sale or for rent, at your own price. The coins come to you.</p>
        <div class="land-actions">${Object.entries(ZONE_WORDS).map(([m, w]) => `<button type="button" class="sys-button${zoneMode === m ? '' : ' ghost'}" data-zone-mode="${m}" aria-pressed="${zoneMode === m}">${w[0].toUpperCase() + w.slice(1)}</button>`).join('')}</div>
        ${zoneMode === 'closed' ? '' : `<label class="land-price">${zoneMode === 'rent' ? 'Rent for one plot, a week' : 'Price for one plot'} (Silver) <input type="number" min="0.01" step="1" value="${zoneMode === 'rent' ? 5 : 50}" data-zone-price></label>`}
        <div class="land-actions"><button type="button" class="sys-button" data-land-zone ${busy ? 'disabled' : ''}>Mark ${n === 1 ? 'it' : `all ${n}`} ${ZONE_WORDS[zoneMode]}</button></div>` : ''}`;
  } else if (!owned && plot.why) {
    body = `<p class="sys-msg bad">${esc(plot.why)}</p><p class="sys-hint">Green squares on the grid can be bought. Grey ones can't; red ones belong to someone else; gold ones are yours.</p>`;
  } else if (!owned) {
    body = `<p class="sys-hint">Tap squares on the grid, or on the Map (${esc(keyOrName('map'))}), to choose land to buy. You can buy up to ${REACH} m from where you stand. Land can be cleared and flattened once it is yours (or straight away, as you buy it).</p>`;
  } else if (!mine) {
    body = `<p class="sys-top">Owned by <b>${esc(owned.owner)}</b> <span>·</span> ${PURPOSES[owned.purpose]?.name || 'Land'}</p>${shaperRow(owned, busy)}`;
  } else if (chosenMine.length > 1) {
    // several of your own plots chosen (tap more, or hold and sweep over them): clear or flatten them all
    const n = chosenMine.length;
    const toClear = chosenMine.filter((p) => !p.cleared && !Number.isFinite(p.flat)), toFlat = chosenMine.filter((p) => !Number.isFinite(p.flat));
    const clearAll = toClear.length * clearCost(c.cls), flatAll = toFlat.reduce((a, p) => a + prepareCost(p.ix, p.iz, c.cls), 0);
    const btn = (how, price, label) => `<button type="button" class="sys-button${how === 'clear' ? ' ghost' : ''}" data-land-prepare-all="${how}" ${busy ? 'disabled' : ''}>${c.coins < price ? `Needs ${money(price)}` : `${label} for ${money(price)}`}</button>`;
    body = `<p class="sys-top">Your land <span>·</span> <b>${n} plots chosen</b></p>
      <div class="land-basket">${chosenMine.map((p) => `<button type="button" class="land-chip" data-land-unpick-mine="${p.ix},${p.iz}" title="Take it out">${p.ix}, ${p.iz} <small>${Number.isFinite(p.flat) ? 'flat' : p.cleared ? 'cleared' : ''}</small> ×</button>`).join('')}</div>
      <p class="sys-hint">Tap more of your squares on the grid to add them, or hold the mouse (or your finger) still for a moment and then sweep it over them. On the Map (${esc(keyOrName('map'))}), hold still and drag to choose a whole box of them. Side by side, flattened plots take the same level.${c.cls === 'builder' ? ' Builders pay half.' : ''}</p>
      <h3 class="sys-sub">Clear and flatten</h3>
      ${toFlat.length ? `<div class="land-actions">${toClear.length ? btn('clear', clearAll, `Clear ${toClear.length}`) : ''}${btn('flatten', flatAll, `Flatten ${toFlat.length}`)}</div>${shaper ? `<div class="land-actions"><button type="button" class="sys-button ghost" data-land-shape-all="flatten" ${busy ? 'disabled' : ''}>👑 Flatten all ${toFlat.length} free (admin)</button></div>` : ''}` : '<p class="sys-hint">✓ All of them are cleared and flattened.</p>'}
      <div class="land-actions"><button type="button" class="sys-button ghost" data-land-mine-none>Choose just one</button></div>`;
  } else {
    const cost = prepareCost(plot.ix, plot.iz, c.cls), clear = clearCost(c.cls);
    const level = Number.isFinite(owned.flat), cleared = level || owned.cleared;
    const btn = (how, price, label) => `<button type="button" class="sys-button${how === 'clear' ? ' ghost' : ''}" data-land-prepare="${how}" ${busy ? 'disabled' : ''}>${c.coins < price ? `Needs ${money(price)}` : `${label} for ${money(price)}`}</button>`;
    body = `<p class="sys-top">Your land <span>·</span> <b>${PURPOSES[owned.purpose]?.name}</b></p>
      ${lease ? `<h3 class="sys-sub">Rented from ${esc(lease.by)}</h3>
        <p class="sys-hint">Yours until <b>${new Date(lease.until).toLocaleString()}</b>, at ${money(lease.price)} a week. When the time runs out the land goes back to the nation, with whatever stands on it.</p>
        ${weekPicker(`<div class="land-actions"><button type="button" class="sys-button" data-land-rent-more ${busy ? 'disabled' : ''}>Rent ${weeks} more week${weeks === 1 ? '' : 's'}: ${money(lease.price * weeks)}</button></div>`)}` : ''}
      <h3 class="sys-sub">Clear and flatten</h3>
      ${level ? '<p class="sys-hint">✓ Cleared and flattened, ready to build on. Its edges slope gently down (or up) to the land around it.</p>'
        : `<p class="sys-hint">${cleared ? '✓ Cleared of trees, rocks and grass. The ground keeps its shape.' : '<b>Clear</b> takes away the trees, rocks and grass; the ground keeps its shape.'}
           <b>Flatten</b> also makes the whole plot one level, with a gentle slope at its edges (beside land you've already flattened, it takes the same level). You need flat land to build. Workers do it at once; you pay them in coins.${c.cls === 'builder' ? ' Builders pay half.' : ''} To do several plots together, tap more of your squares on the grid.</p>
           <div class="land-actions">${cleared ? '' : btn('clear', clear, 'Clear')}${btn('flatten', cost, 'Flatten')}</div>${shaperRow(owned, busy)}`}
      <h3 class="sys-sub">Change what it is for <small>${money(PURPOSE_FEE)}</small></h3>${purposeCards(owned.purpose)}
      <div class="land-actions"><button type="button" class="sys-button ghost" data-land-change ${busy || choice === owned.purpose ? 'disabled' : ''}>Change to ${PURPOSES[choice].name}</button></div>`;
  }
  if (mine && basket.length) body += `<p class="sys-hint">${basket.length} plot${basket.length === 1 ? '' : 's'} chosen to buy (${money(total)}). <button type="button" class="sys-button ghost" data-land-open-basket>Show them</button></p>`;
  el.innerHTML = `
    <div class="system-window land-window" role="dialog" aria-label="Land">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>Land</h2></div>
      <p class="sys-top">Plot ${plot.ix}, ${plot.iz} <span>·</span> ${PLOT} × ${PLOT} m</p>
      ${toward ? `<p class="sys-hint">Toward a nation of your own: <b>${toward.have} of ${toward.need}</b> plots joined up${toward.have ? '' : ' (or claim an uncharted island you find at sea)'}. <span class="nation-meter"><i style="width:${Math.min(100, (toward.have / toward.need) * 100)}%"></i></span></p>` : ''}
      <p class="sys-msg${/need|not|already|can't|cannot|only|too/i.test(message) ? ' bad' : ''}" role="status">${esc(message)}</p>
      ${body}
    </div>`;
}

// The Cave window: the cave you're standing in, what's down there, and buying it once its boss is beaten
export function renderCave(el, cave, game, { owner = null, mine = false, message = '', busy = false } = {}) {
  const c = game.character;
  const t = THEMES[cave.theme];
  const price = cavePrice(cave);
  const beaten = game.caveCleared(cave.id);
  let action;
  if (mine) action = '<p class="sys-top">✓ <b>This cave is yours.</b> It shows in gold on your map.</p>';
  else if (owner) action = `<p class="sys-top">Owned by <b>${esc(owner)}</b></p>`;
  else if (!beaten) action = '<p class="sys-hint">Beat the boss in its deepest chamber, and this cave can be yours.</p>';
  else action = `<p class="sys-top">You beat its boss. For sale: <b>${money(price)}</b> <span>·</span> You have <b>${money(c.coins)}</b></p>
    <div class="land-actions"><button type="button" class="sys-button" data-cave-buy="${cave.id}" ${busy ? 'disabled' : ''}>${c.coins < price ? 'Not enough coins' : `Buy this cave for ${money(price)}`}</button></div>`;
  el.innerHTML = `
    <div class="system-window" role="dialog" aria-label="Cave">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>${esc(cave.name)}</h2></div>
      <p class="sys-top">${SIZES[cave.size].name} ${cave.dungeon ? 'dungeon' : 'cave'} <span>·</span> ${SIZES[cave.size].chambers} chambers deep <span>·</span> Boss: <b>${game.bossHome(cave.id) ? 'waiting below' : 'beaten (back within a day)'}</b></p>
      <p class="sys-hint">Walk into the dark shaft at the back to go down. It's pitch black below: light a torch in your hand with T. Swing at ore veins to mine them, break nests before they fill the cave with monsters, and the boss's chest holds treasure chosen for your class.</p>
      <h3 class="sys-sub">Found down here</h3>
      <p class="sys-hint">${caveOres(cave, 1).map(([id]) => `${ITEMS[id].icon} ${esc(ITEMS[id].name)}`).join(' · ')}${strongCave(cave) ? ` · ${ITEMS.orichalcum.icon} ${esc(ITEMS.orichalcum.name)}` : ''}</p>
      <p class="sys-hint">${cave.size === 'great' ? 'A Great Cavern: rare, far bigger and deeper than other caves, with twice the ore in every chamber, rare ores and gems in its lower half, and a much stronger boss.' : strongCave(cave) ? `A strong dungeon (level ${cave.level} wilds): its boss is at least level ${cave.level}, and rare ores and gems lie in its deepest chambers.` : 'No rare ores or gems here: those lie only in the deepest chambers of high-level Dungeons (in wilds of level 60 and up), guarded by strong bosses.'}</p>
      <p class="sys-msg${/need|first|owns/i.test(message) ? ' bad' : ''}" role="status">${esc(message)}</p>
      ${action}
    </div>`;
}

// Your social class and how to rise (data/standing.mjs)
const day = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
function socialHtml(c, mine) {
  const s = socialClass(c, mine);
  const perk = (t) => (PERKS[t].shop ? `${PERKS[t].shop}% off in shops, ${PERKS[t].exp}% more EXP${t === 'noble' ? ', and the Nobles\' own skill' : ''}` : 'no perks');
  return `<p class="sys-hint">Your social class: <b>${esc(s.name)}</b> (${esc(s.why.toLowerCase())}: ${perk(s.tier)}).
    ${s.rising ? `Keep paying the upkeep and you become <b>${SOCIAL_NAME[s.rising.tier]}</b> on ${day(s.rising.at)}.` : s.tier !== 'noble' ? `Buy a house on a higher ring and keep its upkeep paid for ${Math.round(KEEP_TO_RISE_MS / 86400000)} days in a row to rise.` : ''}
    Upkeep is paid here, a week at a time: ${Object.entries(UPKEEP).map(([t, n]) => `${esc(TIERS.find((x) => x.id === t)?.name || t)} ${money(n)}`).join(', ')}. If it lapses, the house stays yours but stops counting.</p>`;
}
// your own house's row: its upkeep, and paying another week
function upkeepHtml(h, own, busy) {
  const now = Date.now(), paid = Number(own.paidUntil) || 0;
  const room = paid < now || paid + WEEK_MS <= now + PREPAY_WEEKS * WEEK_MS + 60000;
  return `<b>✓ Yours</b> <small>${paid >= now ? `upkeep paid to ${day(paid)}` : '<b class="bad">upkeep unpaid</b>'}</small>
    ${room ? `<button type="button" class="sys-button" data-home-upkeep="${h.id}" ${busy ? 'disabled' : ''}>Pay a week · ${money(UPKEEP[h.tier])}</button>` : ''}`;
}

// The Real Estate office: the houses for sale in this city, ring by ring, with their price and
// whose they are once bought. `homes` is everyone's bought houses [{city, house, owner, mine}].
const SIDES = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
const side = (a) => SIDES[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
const KIND = { shack: 'Shack', house: 'Town house', manor: 'Manor with a garden' };
export function renderEstate(el, game, { city, homes = [], ring = 'common', pick = null, message = '', busy = false, max = 3, onPick = null } = {}) {
  const c = game.character;
  const here = new Map(homes.filter((h) => h.city === city.id).map((h) => [h.house, h]));
  const mineCount = homes.filter((h) => h.mine).length;
  const all = cityPlan().sale.filter((h) => !underColosseum(city.id, h.x, h.z, Math.max(h.w, h.d) / 2 + 2));
  const list = all.filter((h) => h.tier === ring);
  const what = (h) => `${KIND[h.style]}, ${h.floors} floor${h.floors > 1 ? 's' : ''}, ${Math.round(h.w)} m wide <span>·</span> ${side(h.a)} side`;
  const act = (h) => {
    const own = here.get(h.id);
    return own ? (own.mine ? upkeepHtml(h, own, busy) : `Owned by <b>${esc(own.owner)}</b>`)
      : mineCount >= max ? `<button type="button" class="sys-button" disabled>You own ${max} already</button>`
      : c.coins < h.price ? `<button type="button" class="sys-button" disabled>Needs ${money(h.price)}</button>`
      : `<button type="button" class="sys-button" data-home-buy="${h.id}" ${busy ? 'disabled' : ''}>Buy for ${money(h.price)}</button>`;
  };
  const rows = list.map((h) => `<div class="estate-row${here.get(h.id)?.mine ? ' mine' : ''}${h.id === pick ? ' on' : ''}" data-home-pick="${h.id}"><span>No. ${h.i + 1} <span>·</span> ${what(h)}</span><span>${act(h)}</span></div>`).join('');
  const tabs = TIERS.filter((t) => HOUSE_PRICE[t.id]).reverse().map((t) => `<button type="button" class="sys-tab${t.id === ring ? ' on' : ''}" data-estate-ring="${t.id}">${esc(t.name)} · ${money(HOUSE_PRICE[t.id])}</button>`).join('');
  const free = list.filter((h) => !here.has(h.id)).length;
  const picked = all.find((h) => h.id === pick);
  const card = picked ? `<div class="estate-card"><b>No. ${picked.i + 1}</b> <span>·</span> ${esc(TIERS.find((t) => t.id === picked.tier)?.name || '')}<br>${what(picked)}<div>${act(picked)}</div></div>`
    : '<div class="estate-card"><small>Tap a house on the map (pinch, scroll or + to look closer), or a row in the list, to see it here.</small></div>';
  el.innerHTML = `
    <div class="system-window estate-window" role="dialog" aria-label="Real Estate Office">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>Real Estate Office · ${esc(city.name)}</h2></div>
      <p class="sys-hint">Houses for sale on every ring of the city. Shacks in the Dump by the walls are cheap; town houses in the Common Quarter cost more; manors with gardens in the Noble Quarter, below Castle Hill, cost the most. A house for sale has a sign by its door, and once you buy it the sign shows your name. You can own up to ${max} houses.</p>
      <p class="sys-top">You have <b>${money(c.coins)}</b> <span>·</span> Your houses: <b>${mineCount}</b> of ${max}</p>
      ${socialHtml(c, homes.filter((h) => h.mine))}
      <div class="sys-tabs">${tabs}</div>
      <p class="sys-msg${/need|owns|most|not/i.test(message) ? ' bad' : ''}" role="status">${esc(message)}</p>
      <div class="estate-split">
        <div class="estate-mapbox">
          <canvas class="estate-map" aria-label="Map of ${esc(city.name)} with the houses for sale"></canvas>
          <div class="estate-zoom"><button type="button" data-ez="1" aria-label="Zoom in">+</button><button type="button" data-ez="-1" aria-label="Zoom out">−</button><button type="button" data-ez="0" aria-label="Whole city">◎</button></div>
          <p class="estate-key"><i class="k-sale"></i>For sale <i class="k-sold"></i>Sold <i class="k-mine"></i>Yours <i class="k-here"></i>You are here</p>
          ${card}
        </div>
        <div>
          <p class="sys-hint">${free} of ${list.length} still for sale on this ring.</p>
          <div class="estate-list">${rows}</div>
        </div>
      </div>
    </div>`;
  el.querySelector('.estate-row.on')?.scrollIntoView({ block: 'nearest' });
  estateMap(el, city, all, here, ring, picked, onPick);
}

// The map in the Real Estate window: the whole city as on the world map (drawn once per view into
// a picture kept aside), and over it a mark on every house that was for sale. Tap a mark to choose
// that house; scroll, pinch or drag to look closer. The view is kept while the window is open.
const VIEW = { zoom: 1, x: 0, z: 0, city: null };
const SPAN = CITY_R * 2 + 16;
function estateMap(el, city, all, here, ring, picked, onPick) {
  const cv = el.querySelector('.estate-map');
  if (!cv) return;
  if (VIEW.city !== city.id) Object.assign(VIEW, { zoom: 1, x: 0, z: 0, city: city.id });
  if (picked && VIEW.zoom > 1.2 && Math.hypot(picked.x - VIEW.x, picked.z - VIEW.z) > SPAN / VIEW.zoom / 2.6) Object.assign(VIEW, { x: picked.x, z: picked.z });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const S = Math.max(200, Math.round(cv.clientWidth || 320));
  cv.width = cv.height = Math.round(S * dpr);
  const ctx = cv.getContext('2d');
  const base = document.createElement('canvas');
  base.width = base.height = cv.width;
  const bctx = base.getContext('2d');
  let hover = picked?.id || null;
  const office = cityPlan().shops.find((p) => p.id === ESTATE_ID);
  const kOf = () => (S / SPAN) * VIEW.zoom;
  const at = (x, z) => { const k = kOf(); return [S / 2 + (x - VIEW.x) * k, S / 2 + (z - VIEW.z) * k]; };
  const clampView = () => {
    VIEW.zoom = Math.min(8, Math.max(1, VIEW.zoom));
    const lim = Math.max(0, SPAN / 2 - SPAN / VIEW.zoom / 2);
    VIEW.x = Math.min(lim, Math.max(-lim, VIEW.x)); VIEW.z = Math.min(lim, Math.max(-lim, VIEW.z));
  };
  const drawBase = () => {
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.fillStyle = '#1d2a1c'; bctx.fillRect(0, 0, S, S);
    drawCityPlan(bctx, { ...city, x: 0, z: 0 }, at, kOf(), 1, true);
  };
  // a house's mark: its outline in the right colour, and a dot that never gets too small to tap
  const mark = (h) => {
    const own = here.get(h.id);
    const colour = own ? (own.mine ? MINE_FILL : '#d06a5a') : '#5aff7a';
    const k = kOf(), [x, y] = at(h.x, h.z), on = h.id === hover || h.id === picked?.id;
    const dim = h.tier !== ring && !on && !own?.mine;
    ctx.save();
    ctx.globalAlpha = dim ? 0.45 : 1;
    ctx.translate(x, y); ctx.rotate(-h.rot);
    ctx.strokeStyle = colour; ctx.lineWidth = on ? 3 : 1.5;
    ctx.strokeRect((-h.w / 2) * k, (-h.d / 2) * k, h.w * k, h.d * k);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = dim ? 0.45 : 1;
    const r = on ? 7 : Math.max(3, Math.min(6, h.w * k * 0.3));
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
    ctx.lineWidth = on ? 2.5 : 1; ctx.strokeStyle = on ? '#ffffff' : 'rgba(0, 0, 0, 0.7)'; ctx.stroke();
    if (on) {
      ctx.font = '700 13px Oswald, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)'; ctx.strokeText(`No. ${h.i + 1}`, x, y - 9);
      ctx.fillStyle = '#ffffff'; ctx.fillText(`No. ${h.i + 1}`, x, y - 9);
    }
    ctx.restore();
  };
  const draw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const h of all) if (h.id !== hover && h.id !== picked?.id) mark(h);
    for (const h of all) if (h.id === hover || h.id === picked?.id) mark(h);
    if (office) { // the office you are standing in
      const [x, y] = at(office.x, office.z);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fillStyle = '#3d9bff'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
  };
  const redraw = () => { clampView(); drawBase(); draw(); };
  redraw();
  // the house under a spot on the map (the nearest mark within a finger's reach)
  const under = (px, py, reach) => {
    let best = null, bd = reach;
    for (const h of all) { const [x, y] = at(h.x, h.z), d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = h; } }
    return best;
  };
  const local = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left - cv.clientLeft) * (S / cv.clientWidth), (e.clientY - b.top - cv.clientTop) * (S / cv.clientHeight)]; };
  const zoomAt = (f, px = S / 2, py = S / 2) => {
    const k0 = kOf(), wx = VIEW.x + (px - S / 2) / k0, wz = VIEW.z + (py - S / 2) / k0;
    VIEW.zoom *= f; clampView();
    const k1 = kOf(); VIEW.x = wx - (px - S / 2) / k1; VIEW.z = wz - (py - S / 2) / k1;
    redraw();
  };
  const setHover = (id) => {
    if (id === hover) return;
    hover = id; draw();
    for (const r of el.querySelectorAll('.estate-row.hl')) r.classList.remove('hl');
    if (id) el.querySelector(`.estate-row[data-home-pick="${id}"]`)?.classList.add('hl');
  };
  // pointers: one drags the map (or taps a house), two pinch to zoom
  const down = new Map();
  let moved = 0, pinch = 0;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); down.set(e.pointerId, local(e)); moved = 0; });
  cv.addEventListener('pointermove', (e) => {
    const p = local(e), was = down.get(e.pointerId);
    if (!was) { const h = under(p[0], p[1], 12); cv.style.cursor = h ? 'pointer' : 'grab'; setHover(h?.id || picked?.id || null); return; }
    down.set(e.pointerId, p);
    if (down.size === 2) {
      const [a, b] = [...down.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = d; moved = 99; return;
    }
    moved += Math.hypot(p[0] - was[0], p[1] - was[1]);
    if (moved > 6 && VIEW.zoom > 1) { const k = kOf(); VIEW.x -= (p[0] - was[0]) / k; VIEW.z -= (p[1] - was[1]) / k; redraw(); }
  });
  const up = (e) => {
    const p = down.get(e.pointerId);
    down.delete(e.pointerId);
    if (down.size < 2) pinch = 0;
    if (e.type === 'pointerup' && p && moved <= 6 && !down.size) {
      const h = under(p[0], p[1], e.pointerType === 'touch' ? 22 : 12);
      if (h) onPick?.(h.id);
    }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!down.size) setHover(picked?.id || null); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, ...local(e)); }, { passive: false });
  el.querySelector('.estate-zoom')?.addEventListener('click', (e) => {
    const z = e.target.closest('[data-ez]')?.dataset.ez;
    if (z == null) return;
    e.stopPropagation();
    if (z === '0') { Object.assign(VIEW, { zoom: 1, x: 0, z: 0 }); redraw(); } else zoomAt(z === '1' ? 1.6 : 1 / 1.6);
  });
  // the list: pointing at a row lights its house on the map
  const listEl = el.querySelector('.estate-list');
  listEl?.addEventListener('pointerover', (e) => setHover(e.target.closest('[data-home-pick]')?.dataset.homePick || picked?.id || null));
  listEl?.addEventListener('pointerleave', () => setHover(picked?.id || null));
}
