// Load test for the live world: starts the live server on its own (no database: every token signs
// in), then connects many fake players that walk about and swing, and reports how the server holds up.
//   node tools/loadtest.js [players=500] [seconds=20] [area=600]
// `area` is the width in metres they wander in: small packs them together (the worst case: a
// crowded town square, everyone seeing 40 others), large spreads them out like the real world.
const { fork } = require('node:child_process');
const http = require('node:http');

if (process.argv[2] === '--serve') {
  const { startLive } = require('../server/live/socket');
  const server = http.createServer();
  let n = 0;
  const live = startLive({ server, signIn: async () => ({ account: { id: ++n, username: `bot${n}` } }) });
  server.listen(0, () => process.send({ port: server.address().port }));
  const cpu0 = process.cpuUsage();
  let last = { t: Date.now(), cpu: cpu0, bytes: 0 };
  process.on('disconnect', () => process.exit(0));
  setInterval(() => {
    const s = live.hub.stats(), now = Date.now(), cpu = process.cpuUsage();
    const busy = (cpu.user + cpu.system - last.cpu.user - last.cpu.system) / 1000 / (now - last.t);
    process.send({ stats: { ...s, cpu: Math.round(busy * 100), outKBs: Math.round((s.sentBytes - last.bytes) / 1024 / ((now - last.t) / 1000)), memMB: Math.round(process.memoryUsage().rss / 1048576) } });
    last = { t: now, cpu, bytes: s.sentBytes };
  }, 2000);
  return;
}

const WebSocket = require('ws');
const N = require('../public/js/data/livenet.mjs');
const players = Number(process.argv[2]) || 500;
const seconds = Number(process.argv[3]) || 20;
const area = Number(process.argv[4]) || 600;
const BODY = { race: 'goblin', form: 'monster', stage: 0, look: {}, gear: {} };

// (every bot comes from this one machine: the limit on connections from one address is lifted)
const child = fork(__filename, ['--serve'], { env: { ...process.env, LIVE_MAX_PER_IP: '100000' } });
const reports = [];
child.on('message', async (m) => {
  if (m.stats) { reports.push(m.stats); console.log(`server: ${m.stats.players} players, tick ${m.stats.tickMs.toFixed(2)} ms (max ${m.stats.maxTickMs.toFixed(1)}), CPU ${m.stats.cpu}%, ${m.stats.outKBs} KB/s out, ${m.stats.memMB} MB, refused ${m.stats.refused}`); }
  if (!m.port) return;
  const url = `ws://127.0.0.1:${m.port}${N.PATH}`;
  const bots = [];
  const lag = []; // how long after a move was sent another game heard of it (ms)
  const sentAt = new Map(); // `${id},${x}` -> time sent
  for (let i = 0; i < players; i++) {
    const ws = new WebSocket(url);
    const b = { ws, x: Math.random() * area, z: Math.random() * area, h: Math.random() * 6.28, id: 0, inView: 0 };
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hi', token: 'x' })));
    ws.on('error', (e) => console.error('bot', i, e.message));
    ws.on('message', (d) => {
      const msg = JSON.parse(d);
      if (msg.t === 'hi') { b.id = msg.me; ws.send(JSON.stringify({ t: 'b', body: BODY })); }
      else if (msg.t === 'in') b.inView += msg.p.length;
      else if (msg.t === 'out') b.inView -= msg.ids.length;
      else if (msg.t === 's' && i % 10 === 0) for (const r of msg.m) { const at = sentAt.get(`${r[0]},${r[1]}`); if (at) lag.push(Date.now() - at); }
      else if (msg.t === 'fix') { b.x = msg.x; b.z = msg.z; }
    });
    bots.push(b);
    if (i % 50 === 49) await new Promise((r) => setTimeout(r, 20)); // (not all in one instant)
  }
  // every bot walks or runs (up to 8 m/s), turning now and then, sending 20 moves a second, and swings
  const walk = setInterval(() => {
    const now = Date.now();
    for (const b of bots) {
      if (!b.id || b.ws.readyState !== 1) continue;
      b.h += (Math.random() - 0.5) * 0.3;
      const v = 3 + Math.random() * 5;
      b.x = Math.max(0, Math.min(area, b.x + Math.sin(b.h) * v * 0.05));
      b.z = Math.max(0, Math.min(area, b.z + Math.cos(b.h) * v * 0.05));
      const x = Math.round(b.x * 100) / 100;
      sentAt.set(`${b.id},${x}`, now);
      b.ws.send(JSON.stringify({ t: 'm', x, y: 0, z: Math.round(b.z * 100) / 100, h: Math.round(b.h * 1000) / 1000, s: v, p: '', pl: 'out', pt: null }));
      if (Math.random() < 0.02) b.ws.send(JSON.stringify({ t: 'a', a: { k: 'swing', d: 0.4, armed: true } }));
    }
    if (sentAt.size > 200000) sentAt.clear();
  }, N.SEND_MS);
  setTimeout(() => {
    clearInterval(walk);
    lag.sort((a, b) => a - b);
    const pick = (q) => lag[Math.floor(lag.length * q)] ?? NaN;
    const views = bots.map((b) => b.inView);
    const last = reports.slice(-3);
    const avg = (k) => Math.round(last.reduce((s, r) => s + r[k], 0) / Math.max(1, last.length) * 100) / 100;
    console.log(`\n${players} players in ${area} x ${area} m for ${seconds} s`);
    console.log(`each sees ${Math.round(views.reduce((a, b) => a + b, 0) / views.length)} others on average (at most ${N.MAX_SEEN})`);
    console.log(`move seen by others after: median ${pick(0.5)} ms, 95% within ${pick(0.95)} ms, 99% within ${pick(0.99)} ms`);
    console.log(`server tick ${avg('tickMs')} ms of the ${1000 / N.TICK_HZ} ms it has, CPU ${avg('cpu')}% of one core, ${avg('outKBs')} KB/s out, ${avg('memMB')} MB`);
    for (const b of bots) b.ws.terminate();
    child.kill();
    process.exit(0);
  }, seconds * 1000);
});
