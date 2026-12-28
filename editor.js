const $ = id => document.getElementById(id), g = $('ed').getContext('2d');
let map = [], history = [], drag = null;
try { map = JSON.parse(localStorage.getItem('map')) || []; } catch {}
export const customMap = () => $('usemap').checked && map.length ? map : null;
const snap = v => Math.round(v/10)*10;
const at = e => { const r = $('ed').getBoundingClientRect(); return [snap((e.clientX-r.left)*800/r.width), snap((e.clientY-r.top)*500/r.height)]; };
function draw(extra) {
  g.clearRect(0, 0, 800, 500);
  for (const [x,y,w,h,,,kill] of extra ? [...map, extra] : map) { g.fillStyle = kill ? '#ff3b3b' : '#f2f7f5'; g.fillRect(x,y,w,h); }
}
const save = () => { try { localStorage.setItem('map', JSON.stringify(map)); } catch {} draw(); };
const remember = () => history.push(JSON.stringify(map));
const box = ([x,y]) => [Math.min(x,drag.x), Math.min(y,drag.y), Math.max(10,Math.abs(x-drag.x)), Math.max(10,Math.abs(y-drag.y)), 0, 1, drag.kill];
$('ed').onpointerdown = e => {
  const [x,y] = at(e), tool = $('tool').value;
  const i = map.findLastIndex(q => x >= q[0] && x <= q[0]+q[2] && y >= q[1] && y <= q[1]+q[3]);
  if ((tool === 'erase' || tool === 'move') && i < 0) return;
  remember();
  if (tool === 'erase') { map.splice(i, 1); return save(); }
  $('ed').setPointerCapture(e.pointerId);
  drag = tool === 'move' ? { i, dx: x-map[i][0], dy: y-map[i][1] } : { x, y, kill: tool === 'hazard' ? 1 : 0 };
};
$('ed').onpointermove = e => {
  if (!drag) return;
  const [x,y] = at(e);
  if ('i' in drag) { map[drag.i][0] = x-drag.dx; map[drag.i][1] = y-drag.dy; draw(); } else draw(box([x,y]));
};
$('ed').onpointerup = e => {
  if (!drag) return;
  if (!('i' in drag) && map.length < 40) map.push(box(at(e)));
  drag = null; save();
};
$('ed').onpointercancel = () => { drag = null; save(); };
$('undo').onclick = () => { if (history.length) { map = JSON.parse(history.pop()); save(); } };
$('clear').onclick = () => { remember(); map = []; save(); };
draw();
