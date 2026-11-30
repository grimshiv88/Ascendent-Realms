// The rest of the server talking to the live world (server/live/hub.js).
// In one process (npm start with no API_WORKERS, the tests) the calls go straight to the hub.
// With API_WORKERS set, the live world runs in the main process and the account API in worker
// processes (one per spare CPU core, see server/index.js): a worker's calls then travel to the main
// process as small messages. On Vercel there is no live world and every call does nothing.
//
//   link.on                  true while this server has a live world
//   link.count()             players connected right now
//   link.died(id, until), link.woke(id), link.setChampion(id), link.relocate(id, x, z),
//   link.tell(id, msg), link.tellAll(msg)       told to the hub, no answer
//   await link.standing(id)  -> { x, z, place } | null
const TOLD = ['died', 'woke', 'setChampion', 'relocate', 'tell', 'tellAll'];
const COUNT_MS = 3000;    // workers hear the player count this often
const ANSWER_MS = 2000;   // a question to the main process is given up on after this

let hub = null;       // this process holds the live world
let remote = false;   // this process is a worker: the live world is in the main process
let count = 0;
let asked = 0;
const waiting = new Map(); // question number -> its answer's resolve

const standingOf = (id) => { const p = hub.get(id); return p?.placed ? { x: p.x, z: p.z, place: p.place } : null; };

const link = {
  get on() { return !!hub || remote; },
  count: () => (hub ? hub.count() : count),
  standing(id) {
    if (hub) return Promise.resolve(standingOf(id));
    if (!remote) return Promise.resolve(null);
    return new Promise((resolve) => {
      const n = ++asked;
      const timer = setTimeout(() => { waiting.delete(n); resolve(null); }, ANSWER_MS);
      waiting.set(n, (v) => { clearTimeout(timer); resolve(v); });
      process.send({ live: 'standing', n, args: [id] });
    });
  },
  // the main process (or the only one): the hub is here
  attach(h) { hub = h; },
  // a worker: calls go to the main process, and its answers and the player count come back
  asWorker() {
    remote = true;
    process.on('message', (m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.liveCount === 'number') count = m.liveCount;
      else if (m.liveAnswer) { waiting.get(m.liveAnswer)?.(m.value ?? null); waiting.delete(m.liveAnswer); }
    });
  },
  // the main process: carries out what its workers ask (cluster is node:cluster)
  serveWorkers(cluster) {
    cluster.on('message', (worker, m) => {
      if (!hub || !m || typeof m.live !== 'string' || !Array.isArray(m.args)) return;
      if (m.live === 'standing') { if (worker.isConnected()) worker.send({ liveAnswer: m.n, value: standingOf(m.args[0]) }); return; }
      if (TOLD.includes(m.live)) hub[m.live](...m.args);
    });
    const tell = () => { for (const w of Object.values(cluster.workers)) if (w.isConnected()) w.send({ liveCount: hub ? hub.count() : 0 }); };
    cluster.on('online', tell);
    return setInterval(tell, COUNT_MS);
  },
};
for (const name of TOLD) {
  link[name] = (...args) => {
    if (hub) hub[name](...args);
    else if (remote) process.send({ live: name, args });
  };
}

module.exports = link;
