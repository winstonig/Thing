import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { WebSocketServer } from 'ws';
import { ARENAS, step, spawn, platsAt } from './sim.js';

const server = http.createServer(async (req, res) => {
  const file = { '/': 'index.html', '/client.js': 'client.js', '/editor.js': 'editor.js' }[req.url.split('?')[0]];
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': (file.endsWith('js') ? 'text/javascript' : 'text/html') + ';charset=utf-8' });
  res.end(await readFile(new URL('public/' + file, import.meta.url)));
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });
const clean = m => Array.isArray(m) && m.length <= 40 && m.every(q => Array.isArray(q) && q.length === 7 && q.every(Number.isFinite) && q[2] >= 10 && q[3] >= 10 && q[5] > 0) && m.some(q => !q[4] && !q[6]) ? m : null;
const rooms = new Map();
let nextId = 1;
const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const list = r => [...r.players.values()];

function newRound(r) {
  r.map = r.custom || ARENAS[r.round++ % ARENAS.length]; r.t = 0; r.phase = 'play'; r.msg = '';
  r.count = r.players.size; spawn(list(r), r.map);
}
function leave(ws) {
  const r = ws.room;
  if (!r) return;
  r.players.delete(ws); ws.room = null;
  if (!r.players.size) rooms.delete(r.code);
}
function join(ws, r, m) {
  leave(ws);
  const p = { id: nextId++, score: 0, alive: false, input: 0,
    name: String(m.name || '').trim().slice(0, 14) || 'Pebble',
    color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffb000' };
  r.players.set(ws, p); ws.room = r; ws.player = p;
  send(ws, { t: 'joined', id: p.id });
}

wss.on('connection', ws => {
  ws.on('error', () => {});
  ws.on('close', () => leave(ws));
  ws.on('message', data => {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m) return;
    const r = ws.room;
    if (m.t === 'create') {
      let code; do code = Math.random().toString(36).slice(2, 6).toUpperCase(); while (code.length < 4 || rooms.has(code));
      const custom = m.map ? clean(m.map) : null;
      if (m.map && !custom) return send(ws, { t: 'error', text: 'Your map needs at least one solid platform.' });
      const room = { code, open: !!m.open, players: new Map(), phase: 'lobby', custom, map: custom || ARENAS[0], t: 0, round: 0, msg: '', ev: [] };
      rooms.set(code, room); join(ws, room, m);
    } else if (m.t === 'join') {
      const room = rooms.get(String(m.code).toUpperCase());
      if (!room) send(ws, { t: 'error', text: 'No room has that code.' });
      else if (room.players.size >= 8) send(ws, { t: 'error', text: 'That room is full.' });
      else if (room !== r) join(ws, room, m);
    } else if (m.t === 'list') {
      send(ws, { t: 'rooms', rooms: [...rooms.values()].filter(x => x.open).map(x => [x.code, x.players.size]) });
    } else if (m.t === 'leave') leave(ws);
    else if (r && m.t === 'input') ws.player.input = m.i & 15;
    else if (r && m.t === 'start' && r.phase === 'lobby' && list(r)[0] === ws.player) {
      list(r).forEach(p => p.score = 0); r.round = 0; newRound(r);
    }
  });
});

const DT = 1/120;
let last = performance.now(), acc = 0, ticks = 0;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(acc + (now-last)/1000, .25); last = now;
  for (; acc >= DT; acc -= DT) {
    ticks++;
    for (const r of rooms.values()) {
      if (r.phase !== 'lobby') {
        const ps = list(r);
        r.t += DT; step(ps, r.map, r.t, DT, r.ev);
        const alive = ps.filter(p => p.alive);
        if (r.phase === 'play' && alive.length <= (r.count > 1 ? 1 : 0)) {
          r.phase = 'over'; r.wait = 2.5; r.ev.push('win');
          if (alive[0]) alive[0].score++;
          r.msg = alive[0] ? `${alive[0].name} takes the round${alive[0].score >= 5 ? ' and the match' : ''}` : 'Everyone fell';
        } else if (r.phase === 'over' && (r.wait -= DT) <= 0) {
          if (ps.length < 2 || ps.some(p => p.score >= 5)) r.phase = 'lobby'; else newRound(r);
        }
      }
      if (ticks % 4) continue;
      const msg = { t: 'state', code: r.code, phase: r.phase, host: list(r)[0].id, msg: r.msg, ev: r.ev.splice(0),
        plats: platsAt(r.map, r.t),
        ps: list(r).map(p => [p.id, p.name, p.color, p.x, p.y, p.alive, p.heavy, p.grit, p.score]) };
      for (const ws of r.players.keys()) send(ws, msg);
    }
  }
}, 8);
server.listen(process.env.PORT || 3000, () => console.log('Ledgefall on port ' + (process.env.PORT || 3000)));
