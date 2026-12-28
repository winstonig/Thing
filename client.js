import { customMap } from './editor.js';
const $ = id => document.getElementById(id), g = $('c').getContext('2d');
const ws = new WebSocket(location.origin.replace('http', 'ws'));
const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
let me, state, bits = 0, muted = false, audio;
const shown = new Map();
for (const k of ['name', 'color']) {
  try { $(k).value = localStorage.getItem(k) || $(k).value; } catch {}
  $(k).onchange = () => { try { localStorage.setItem(k, $(k).value); } catch {} };
}
function beep(kind) {
  if (muted || !audio) return;
  const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
  o.frequency.value = { jump: 420, hit: 140, out: 80, win: 660 }[kind];
  v.gain.setValueAtTime(.12, t); v.gain.exponentialRampToValueAtTime(.001, t + .2);
  o.connect(v).connect(audio.destination); o.start(); o.stop(t + .2);
}
const profile = () => { audio ||= new AudioContext(); $('error').textContent = ''; return { name: $('name').value, color: $('color').value }; };
$('create').onclick = () => send({ t: 'create', open: $('open').checked, map: customMap(), ...profile() });
const join = code => send({ t: 'join', code, ...profile() });
$('join').onclick = () => join($('code').value);
$('refresh').onclick = () => send({ t: 'list' });
$('start').onclick = () => send({ t: 'start' });
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'Unmute sound' : 'Mute sound'; };
const show = playing => { $('menu').hidden = playing; $('game').hidden = !playing; };
$('leave').onclick = () => { send({ t: 'leave' }); state = null; bits = 0; shown.clear(); show(false); };
ws.onclose = () => { show(false); $('error').textContent = 'Connection lost. Reload the page.'; };
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.t === 'joined') { me = m.id; state = null; shown.clear(); show(true); }
  if (m.t === 'error') $('error').textContent = m.text;
  if (m.t === 'rooms') {
    $('rooms').replaceChildren(...m.rooms.map(([code, n]) => Object.assign(document.createElement('button'), { textContent: `Join ${code} (${n}/8)`, onclick: () => join(code) })));
    if (!m.rooms.length) $('rooms').textContent = 'No public rooms yet. Create one.';
  }
  if (m.t === 'state' && !$('game').hidden) {
    state = m; new Set(m.ev).forEach(beep);
    $('start').hidden = !(m.phase === 'lobby' && m.host === me);
  }
};
const KEYS = { ArrowLeft: 1, KeyA: 1, ArrowRight: 2, KeyD: 2, ArrowUp: 4, KeyW: 4, Space: 8, KeyX: 8 };
function key(e, down) {
  const k = KEYS[e.code];
  if (!k || $('game').hidden) return;
  e.preventDefault();
  bits = down ? bits | k : bits & ~k;
  send({ t: 'input', i: bits });
}
onkeydown = e => key(e, true); onkeyup = e => key(e, false);
onblur = () => { bits = 0; send({ t: 'input', i: 0 }); };
function draw() {
  requestAnimationFrame(draw);
  if (!state) return;
  g.clearRect(0, 0, 800, 500);
  for (const [x,y,w,h,kill] of state.plats) { g.fillStyle = kill ? '#ff3b3b' : '#f2f7f5'; g.fillRect(x,y,w,h); }
  g.textAlign = 'center'; g.font = '14px Fredoka, sans-serif';
  state.ps.forEach(([id, name, color, x, y, alive, heavy, grit, score], n) => {
    g.textAlign = 'left'; g.fillStyle = color; g.fillText(`${name}: ${score}`, 12, 22 + n*18); g.textAlign = 'center';
    if (!alive) return shown.delete(id);
    const s = shown.get(id) || { x, y };
    s.x += (x - s.x)*.45; s.y += (y - s.y)*.45; shown.set(id, s);
    g.beginPath(); g.arc(s.x, s.y, 16, 0, 7); g.fill();
    if (heavy) { g.strokeStyle = '#ffb000'; g.lineWidth = 5; g.stroke(); }
    g.fillStyle = '#f2f7f5';
    g.fillText(id === me ? `${name} (you)` : name, s.x, s.y - 26);
    g.fillRect(s.x - 16, s.y + 21, 32*grit, 3);
  });
  g.fillStyle = '#f2f7f5'; g.textAlign = 'right'; g.fillText('Room ' + state.code, 788, 22);
  g.textAlign = 'center'; g.font = '600 28px Fredoka, sans-serif';
  g.fillText(state.msg || (state.phase === 'lobby' ? (state.ps.length < 2 ? 'Start solo to test, or share the room code' : 'Waiting for the host to start') : ''), 400, 90);
}
draw();
