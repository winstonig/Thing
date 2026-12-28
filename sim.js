export const W = 800, H = 500, R = 16;
// All physics tuning lives here. Units: pixels and seconds.
export const P = {
  gravity: 1100,   // px/s²
  maxFall: 900,    // px/s
  runAccel: 1500,  // px/s² on ground
  airAccel: 700,   // px/s² in air
  maxRun: 340,     // px/s from your own input (knockback can exceed it)
  groundDrag: 5,   // 1/s, when not steering or above maxRun
  airDrag: 0.6,    // 1/s
  jump: 470,       // px/s upward
  jumpCut: 0.5,    // share of rise speed kept on early release
  buffer: 0.1,     // s a jump press is remembered before landing
  coyote: 0.08,    // s you can still jump after leaving a ledge
  bounce: 0.85,    // player-to-player restitution
  heavyMass: 3,    // x normal mass
  heavyMove: 0.5,  // x acceleration while heavy
  heavyJump: 0.65, // x jump speed while heavy
  drain: 0.5, refill: 0.25, // heavy meter per second
};
// platform: [x, y, width, height, swing distance, swing seconds, deadly]
export const ARENAS = [
  [[150,360,500,24]],
  [[90,340,220,24],[490,340,220,24],[330,240,140,18]],
  [[60,380,160,24],[580,380,160,24],[330,330,140,18,150,4]],
];
export const platsAt = (map, t) => map.map(([x,y,w,h,s=0,T=1,kill=0]) => [x + s*Math.sin(t*2*Math.PI/T), y, w, h, kill]);

export function spawn(players, map) {
  const still = map.filter(q => !q[4] && !q[6]), per = Math.ceil(players.length / still.length);
  players.forEach((p, k) => {
    const q = still[k % still.length];
    Object.assign(p, { x: q[0] + q[2]*(Math.floor(k/still.length)+.5)/per, y: q[1]-R-2, vx: 0, vy: 0,
      alive: true, grit: 1, spent: false, heavy: false, ground: false, held: true, cut: true, air: 1, want: 0, input: 0 });
  });
}

export function step(players, map, t, dt, ev) {
  const now = platsAt(map, t), before = platsAt(map, t - dt);
  const live = players.filter(p => p.alive);
  for (const p of live) {
    const jump = !!(p.input & 4), dir = !!(p.input & 2) - !!(p.input & 1), brace = !!(p.input & 8);
    // an emptied meter stays off until the key is released
    if (!brace) p.spent = false; else if (p.grit <= 0) p.spent = true;
    p.heavy = brace && !p.spent;
    p.grit = Math.max(0, Math.min(1, p.grit + (p.heavy ? -P.drain : P.refill)*dt));
    const a = (p.ground ? P.runAccel : P.airAccel) * (p.heavy ? P.heavyMove : 1);
    if (dir && p.vx*dir < P.maxRun) p.vx = dir * Math.min(P.maxRun, p.vx*dir + a*dt);
    p.vx *= 1 - (p.ground ? (!dir || Math.abs(p.vx) > P.maxRun ? P.groundDrag : 0) : P.airDrag)*dt;
    p.air = p.ground ? 0 : p.air + dt;
    p.want = jump && !p.held ? P.buffer : p.want - dt;
    if (p.want > 0 && p.air <= P.coyote) {
      p.vy = -P.jump * (p.heavy ? P.heavyJump : 1); p.want = 0; p.air = 1; p.cut = false; ev.push('jump');
    }
    if (!jump && !p.cut && p.vy < 0) { p.vy *= P.jumpCut; p.cut = true; }
    p.held = jump;
    p.vy = Math.min(P.maxFall, p.vy + P.gravity*dt);
    p.x += p.vx*dt; p.y += p.vy*dt; p.ground = false;
    now.forEach(([x,y,w,h,kill], n) => {
      const dx = p.x - Math.max(x, Math.min(p.x, x+w)), dy = p.y - Math.max(y, Math.min(p.y, y+h));
      const d = Math.hypot(dx, dy);
      if (!p.alive || d >= R) return;
      if (kill) { p.alive = false; ev.push('out'); return; }
      const nx = d ? dx/d : 0, ny = d ? dy/d : -1, push = d ? R-d : p.y-y+R;
      p.x += nx*push; p.y += ny*push;
      const vn = p.vx*nx + p.vy*ny;
      if (vn < 0) { const b = vn < -200 ? 1.2 : 1; p.vx -= b*vn*nx; p.vy -= b*vn*ny; }
      if (ny < -.6) { p.ground = p.cut = true; p.x += x - before[n][0]; }
    });
  }
  const left = live.filter(p => p.alive);
  for (let k = 0; k < 3; k++) for (let i = 0; i < left.length; i++) for (let j = i+1; j < left.length; j++) {
    const p = left[i], q = left[j], dx = q.x-p.x, dy = q.y-p.y, d = Math.hypot(dx, dy);
    if (d >= 2*R) continue;
    const nx = d ? dx/d : 1, ny = d ? dy/d : 0, ip = p.heavy ? 1/P.heavyMass : 1, iq = q.heavy ? 1/P.heavyMass : 1;
    const fix = (2*R-d)/(ip+iq);
    p.x -= nx*fix*ip; p.y -= ny*fix*ip; q.x += nx*fix*iq; q.y += ny*fix*iq;
    const rel = (q.vx-p.vx)*nx + (q.vy-p.vy)*ny;
    if (rel >= 0) continue;
    const J = -(1+P.bounce)*rel/(ip+iq);
    p.vx -= J*ip*nx; p.vy -= J*ip*ny; q.vx += J*iq*nx; q.vy += J*iq*ny;
    if (rel < -150) ev.push('hit');
  }
  for (const p of left) if (p.y > H+40 || p.x < -40 || p.x > W+40) { p.alive = false; ev.push('out'); }
}
