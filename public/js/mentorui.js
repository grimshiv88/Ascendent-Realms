// The knights who teach secret techniques, on screen (rules in data/mentors.mjs):
//   - talking to one: a soldier on duty who gives nothing away, until their secret quest is yours;
//     then the tasks they set, the technique they teach, and whether they will spar
//   - the sparring bout: your bout HP and theirs across the top, the time left, and Give up
//   - the end: their technique is yours (won), or they send you off to train (lost)
import { MENTOR, BOUT, BOUT_MS, BOUT_REACH, KNIGHT_QUESTS, boutLevel, mentorAnswer, knightTitle, masterTitle, questTrials } from './data/mentors.mjs';
import { SKILLS } from './data/skills.mjs';
import { fitsElement } from './data/elements.mjs';
import { what, rankTag } from './skillsui.js';
import { crestHtml, skillCrestUrl } from './crests.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function createMentors({ root, overlay, world, game, say, showArea, openPanel, closePanel, drawPanel }) {
  let talk = null; // the master you are talking to: their town npc
  let bout = null; // { npc, m, hp, max, handle, ends }
  const answer = (m) => {
    const c = game.character;
    return mentorAnswer(m, c, { known: c.mastered || [], lost: c.mentorLost, el: SKILLS[m.teaches].el, fits: (el) => fitsElement(c, el) });
  };

  // ---------- the bout's bars ----------
  const hud = document.createElement('div');
  hud.className = 'arena-hud hidden';
  root.append(hud);
  const bar = (name, hp, max, side) => `<div class="arena-side ${side}"><b>${esc(name)}</b><span class="arena-bar"><i style="width:${Math.max(0, Math.min(100, (100 * hp) / Math.max(1, max)))}%"></i></span><small>${Math.max(0, Math.round(hp))} / ${Math.round(max)}</small></div>`;
  function tick() {
    if (!bout) return;
    if (bout.handle.dist() > BOUT_REACH) { end(null, `You walked away from the bout. ${bout.m.name} calls it off.`); return; }
    if (Date.now() > bout.ends) { end(false, `Time is up. ${bout.m.name}: "Not bad, but not enough. Train, then come back."`); return; }
    const g = bout.handle.hp();
    const html = `${bar('You', bout.hp, bout.max, 'me')}<div class="arena-mid"><b>Sparring</b><small>${mmss(bout.ends - Date.now())}</small><button type="button" class="link-button" data-mentor-quit>Give up</button></div>${bar(bout.m.name, g.hp, g.max, 'foe')}`;
    if (hud.innerHTML !== html) hud.innerHTML = html;
  }
  setInterval(tick, 250);

  // ---------- the bout ----------
  function spar() {
    const npc = talk, m = npc && MENTOR[npc.mentor];
    if (!m || bout || !answer(m).ok) return;
    const max = game.stats().hp;
    const b = { npc, m, hp: max, max, ends: Date.now() + BOUT_MS };
    b.handle = world()?.spar(npc, boutLevel(m, game.character.level), {
      hp: BOUT.hp, hit: BOUT.hit, race: m.race,
      onStrike(dmg) { b.hp -= dmg; if (b.hp <= 0) end(false, `${m.name} knocks you flat. "Get up. You have heart, but not the skill yet. Train, then come back."`); },
      onYield() { end(true); },
    });
    if (!b.handle) return;
    bout = b;
    closePanel();
    hud.classList.remove('hidden');
    tick();
    say(`${m.name} takes you to ${b.handle.where}: the bout begins!`, 'note');
  }
  // won: true, lost: false, called off: null
  function end(won, text) {
    if (!bout) return;
    const { m, handle } = bout;
    bout = null;
    handle.stop();
    hud.classList.add('hidden');
    if (won) {
      const sk = SKILLS[m.teaches];
      game.learnSecret(m.teaches);
      text = `${m.name} yields and bows. "You have earned it." You learned the secret technique ${sk.name}! Open Skills ({key:skills}) to make it ready on a key.`;
      say(`Secret technique learned: ${sk.name}`, 'exp');
    } else if (won === false) game.lostToMentor(m.id);
    if (text) showArea(text);
  }

  // ---------- the window ----------
  function render(el) {
    const m = talk && MENTOR[talk.mentor];
    if (!m) { el.innerHTML = ''; return; }
    const sk = SKILLS[m.teaches], a = answer(m), c = game.character;
    // (until their quest is yours they are only a soldier on duty: nothing of the technique shows)
    const quest = a.secret ? '' : `
        ${a.done ? '' : `<h3 class="bag-sub">Secret quest: ${esc(KNIGHT_QUESTS[m.teaches].name)}</h3>
        <ul class="knight-tasks">${questTrials(c, m.teaches).map((t) => `<li class="${t.done ? 'done' : ''}">${t.done ? '✓' : '○'} ${esc(t.text)} <b>${t.have} / ${t.need}</b></li>`).join('')}</ul>`}
        <h3 class="bag-sub">The secret technique</h3>
        <div class="sk-row"><span class="sk-icon">${crestHtml(skillCrestUrl(sk, sk.id), sk.icon)}</span><span class="sk-name"><b>${esc(sk.name)} <em class="forged-tag sk-secret">🥋 secret</em>${rankTag(sk.rank)}</b><small>${what(sk, c)}</small></span></div>
        ${a.done ? '' : `<p class="bag-hint">The bout: ${esc(m.name)} fights at level ${boutLevel(m, c.level)}, far tougher than a monster of that level. Their blows only come off your bout HP, never your own HP. No weapon is drawn inside the city, so they take you to the Colosseum (in a Monster City, the field outside the gate) and bring you back after. Beat them within ${BOUT_MS / 60000} minutes and stay within ${BOUT_REACH} m.</p>`}
        ${a.ok ? '<button type="button" class="gold-button" data-mentor-spar>Ask for a sparring bout</button>' : ''}`;
    el.innerHTML = `
      <div class="status-window mentor-window" role="dialog" aria-label="${esc(m.name)}">
        <button type="button" class="sw-close" data-close aria-label="Close">×</button>
        <h2>${esc(m.name)}</h2>
        <p class="bag-hint">${esc(knightTitle(m))}${a.secret ? '' : ` · ${esc(masterTitle(m))}`}</p>
        <p class="mentor-line">"${esc(a.line)}"</p>${quest}
      </div>`;
  }
  const onClick = (e) => {
    if (e.target.closest('[data-mentor-spar]')) spar();
    else if (e.target.closest('[data-mentor-quit]')) end(null, `You bow out of the bout. ${bout?.m.name || 'The master'} nods and goes back to their post.`);
  };
  overlay.addEventListener('click', onClick);
  hud.addEventListener('click', onClick);

  return {
    render,
    // a townsperson was spoken to: true when it was a master (and it is dealt with here)
    onTalk(npc) {
      if (npc?.kind !== 'mentor') return false;
      if (bout) return true;
      talk = npc;
      openPanel('mentor');
      return true;
    },
  };
}
