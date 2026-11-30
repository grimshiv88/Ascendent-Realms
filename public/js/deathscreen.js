// The screen after a death you rise from (see data/life.mjs).
// It turns grey at once with how you died. A moment later it goes dark and you are carried to the
// nearest shrine: the heavy work (building the shrine's town and land) happens behind the dark
// screen, so the moment of death never freezes the game. Then, if there is a wait (10 minutes,
// kept by the server), you wake in the Hall of Rest under the shrine: you can walk about and sit
// while a clock at the top of the screen counts down, and when it ends you step out at the shrine.
// Coming back to the game before the wait is over puts you in the Hall again.
const GREY_MS = 3000; // how long the grey screen shows before you are carried to the shrine
const LOAD_MS = 2500; // the most time spent building the shrine's land before you stand up

const clockText = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(r).padStart(2, '0')}`;
};

// world: riseAtShrine(), catchUpLand(n), stand(), lieDown(); onStood(): you are back on your feet
export function createDeathScreen({ world, onStood = () => {} }) {
  let el = null, timer = null;

  function build(what, note) {
    el?.remove();
    clearInterval(timer);
    el = document.createElement('div');
    el.id = 'death-screen';
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="death-box">
        <h2>You died</h2>
        <p>${what}</p>
        ${note ? `<p>${note}</p>` : ''}
        <p class="death-wait"></p>
      </div>`;
    document.body.append(el);
    document.body.classList.add('player-dead');
    return el;
  }
  // the clock at the top of the screen while you wait in the Hall of Rest
  let bar = null;
  function clock(until, now) {
    bar?.remove();
    bar = document.createElement('div');
    bar.id = 'rest-clock';
    bar.setAttribute('role', 'status');
    document.body.append(bar);
    const show = () => { bar.innerHTML = `Hall of Rest · you may leave in <b>${clockText(until - now())}</b>`; };
    show();
    return show;
  }
  // wait until `until` (a server time in ms; 0 or past: stand up now) in the Hall of Rest, then stand up
  function waitThenStand(box, until, now) {
    const left = () => until - now();
    let show = null;
    const done = () => {
      clearInterval(timer);
      bar?.remove(); bar = null;
      world()?.leaveRest();
      world()?.stand();
      document.body.classList.remove('player-dead');
      box.classList.add('gone');
      setTimeout(() => { box.remove(); if (el === box) el = null; }, 700);
      onStood();
    };
    if (left() <= 0) { done(); return; }
    // into the Hall: the dark screen lifts and you can move again
    world()?.restInHall();
    document.body.classList.remove('player-dead');
    box.classList.add('gone');
    show = clock(until, now);
    timer = setInterval(() => {
      if (el !== box) { clearInterval(timer); return; }
      if (left() <= 0) { done(); return; }
      show();
    }, 500);
  }
  // land under the shrine, a little each frame behind the dark screen, then the wait
  function carry(box, until, now) {
    const wait = box.querySelector('.death-wait');
    box.classList.add('dark');
    wait.textContent = 'Carried to the shrine…';
    setTimeout(() => requestAnimationFrame(() => {
      const where = world()?.riseAtShrine();
      wait.textContent = `Resting at the shrine of ${where || 'the nearest town'}…`;
      const s0 = performance.now();
      const step = () => {
        if (el !== box) return;
        const left = world()?.catchUpLand(24) || 0;
        if (left > 0 && performance.now() - s0 < LOAD_MS) { requestAnimationFrame(step); return; }
        waitThenStand(box, until, now);
      };
      requestAnimationFrame(step);
    }), 450);
  }

  return {
    // a death now: `what` says how, `note` what it costs; you rise at `until` (server time, ms)
    died(what, note, until, now) {
      const box = build(what, note);
      const wait = box.querySelector('.death-wait');
      const t0 = performance.now();
      const tick = () => { if (el === box && !box.classList.contains('dark')) wait.textContent = `Carried to the shrine in ${Math.max(1, Math.ceil((GREY_MS - (performance.now() - t0)) / 1000))}…`; };
      tick();
      timer = setInterval(tick, 250);
      setTimeout(() => { clearInterval(timer); if (el === box) carry(box, until, now); }, GREY_MS);
    },
    // back in the game before the wait is over: you are already at the shrine; into the Hall again
    resume(what, until, now) {
      const box = build(what, '');
      box.classList.add('dark');
      waitThenStand(box, until, now);
    },
    // the wait was ended early (by an admin)
    end() { if (el) { const box = el; waitThenStand(box, 0, () => 0); } },
    get showing() { return !!el; },
  };
}
