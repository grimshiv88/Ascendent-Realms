// The Job Office window (the clerk's counter in the Job Office of every great city): the jobs on
// offer, and for those who hold one, the day's work order, handing work in and being paid.
// The rules are in data/jobs.mjs.
import { JOBS, JOB_OFFICE_NAME, JOB_RANKS, jobRank, jobForClass, shiftTasks, shiftBonus, PAY_SHARE, SHIFT_EXP } from './data/jobs.mjs';
import { CLASSES } from './data/game-data.mjs';
import { ITEMS, SELL_SHARE } from './data/items.mjs';
import { qualityName } from './data/forging.mjs';
import { money } from './data/money.mjs';
import { DAY_TEXT } from './data/clock.mjs';
import { placesWithPositions } from './data/world-layout.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const classNames = (J) => J.classes.map((id) => CLASSES[id].name).join(', ');
export const cityName = (id) => placesWithPositions().find((p) => p.id === id)?.name || 'another city';
// "Smith's Hand (Journeyman) at the City Smithy, Central City", for the Status window
export const jobLine = (job) => `${JOBS[job.id].name} (${jobRank(job.shifts)[1]}) at ${JOBS[job.id].at}, ${cityName(job.city)}`;

// `city` is the great city whose office you are standing in
export function renderJobs(el, game, { city, message = '' } = {}) {
  const c = game.character;
  const job = game.job();
  let body;
  if (job) {
    const J = JOBS[job.id], here = job.city === city.id;
    const [, title] = jobRank(job.shifts), next = JOB_RANKS.find(([n]) => n > job.shifts);
    const rows = shiftTasks(job).map((t, i) => {
      const have = job.done[i], full = have >= t.need, r = game.jobReady(i);
      const pay = t.kills ? `${money(t.wage)} each` : t.forged ? `${Math.round(PAY_SHARE * 100)}% of its price, more for finer work` : `${money(t.wage)} each`;
      const act = t.kills ? '' : `<button type="button" class="sys-button" data-job-hand="${i}" ${here && r.n ? '' : 'disabled'}>${full ? 'Done' : r.n ? `Hand in ${r.n} · ${money(r.pay)}` : 'None in your bag'}</button>`;
      return `<div class="estate-row${full ? ' mine' : ''}"><span><b>${esc(t.name)}</b> <span>·</span> ${have} / ${t.need}<br><small>${pay}${r.pieces?.length ? ` <span>·</span> ready: ${esc(r.pieces.map((e) => qualityName(ITEMS[e.id].name, e.q)).join(', '))}` : ''}</small></span>${act}</div>`;
    }).join('');
    body = `<p class="sys-top">${J.icon} <b>${esc(J.name)}</b> <span>·</span> ${esc(title)} <span>·</span> ${esc(J.at)}, ${esc(cityName(job.city))}</p>
      <p class="sys-hint">${esc(J.text)}</p>
      <h3 class="sys-sub">Today's work order</h3>
      ${rows}
      <p class="sys-hint">${job.bonus ? 'Today\'s order is finished. Well done! A new one is posted tomorrow.' : `Finish the whole order for a bonus of <b>${money(shiftBonus(job))}</b> and EXP. A new order is posted every day of the realm (${DAY_TEXT}); what is left undone is simply dropped.`}
        ${next ? `Days of work finished: <b>${job.shifts}</b> (${esc(next[1])} at ${next[0]}, with better pay).` : `Days of work finished: <b>${job.shifts}</b>.`}</p>
      ${here ? '' : `<p class="sys-msg bad">Your job is in ${esc(cityName(job.city))}: hand in your work and collect your wages at the Job Office there.</p>`}
      <p class="sys-msg" role="status">${esc(message)}</p>
      <div class="land-actions"><button type="button" class="sys-button" data-job-collect ${here && job.owed ? '' : 'disabled'}>${job.owed ? `Collect your wages · ${money(job.owed)}` : 'No wages waiting'}</button>
        <button type="button" class="sys-button ghost" data-job-quit ${here ? '' : 'disabled'}>Leave this job</button></div>`;
  } else {
    const mine = jobForClass(c.cls);
    const rows = Object.entries(JOBS).map(([id, J]) => `<div class="estate-row${id === mine ? ' mine' : ''}"><span>${J.icon} <b>${esc(J.name)}</b> <span>·</span> ${esc(J.at)}<br><small>${esc(J.text)} For: ${esc(classNames(J))}.</small></span>
      ${id === mine && !c.child ? `<button type="button" class="sys-button" data-job-apply="${id}">Apply</button>` : ''}</div>`).join('');
    body = `<p class="sys-hint">Not everyone wants a shop of their own. Take a job that fits your class and be paid for your work: about ${Math.round(PAY_SHARE * 100)}% of the price for what you hand in (a shop pays ${Math.round(SELL_SHARE * 100)}%), a bonus and ${Math.round(SHIFT_EXP * 100)}% of a level in EXP for finishing the day's order, and promotion as you go. Wages are paid in full the moment the work is handed in. One job at a time; a job also lets you into the Common Quarter.</p>
      ${c.child ? '<p class="sys-msg bad">Children do not work. Come back after your Ceremony.</p>' : mine ? '' : '<p class="sys-msg bad">There is no job for your class here yet.</p>'}
      ${rows}
      <p class="sys-msg" role="status">${esc(message)}</p>`;
  }
  el.innerHTML = `
    <div class="system-window" role="dialog" aria-label="${JOB_OFFICE_NAME}">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>${JOB_OFFICE_NAME} · ${esc(city.name)}</h2></div>
      ${body}
    </div>`;
}
