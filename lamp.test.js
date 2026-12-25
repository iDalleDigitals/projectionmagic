// node lamp.test.js
const assert = require('assert');
const Lamp = require('./lamp.js');
const base = { plate: 105, box: 80, depth: 160, led: 130, spread: 260, wall: 1.2, line: 0.8 };
const lamps = [base, { ...base, line: 0.4 }, { ...base, plate: 50, box: 30, led: 140, depth: 150, wall: 3, spread: 200 }];

const images = {
  black: () => false,
  white: () => true,
  noise: (x, y) => Math.sin(x * 0.7) * Math.sin(y * 0.9) + Math.sin(x * 0.13 + y * 0.21) > 0.2,
  rings: (x, y) => Math.hypot(x - 170, y) % 40 > 12, // nested loose rings
  topOnly: (x, y) => y > 0,
};

for (const p of lamps) for (const [name, img] of Object.entries(images)) for (const side of [0, 1]) {
  const m = Lamp.makePanel(p, side, img), { nc, rows, solid } = m, { pos, idx } = Lamp.panelMesh(p, m);

  // Watertight and right side out: every directed edge occurs once and has its opposite.
  const nv = pos.length / 3, edges = new Set();
  let volume = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      if (edges.has(u * nv + v)) assert.fail(`${name}: duplicate edge`);
      edges.add(u * nv + v);
    }
    const [A, B, C] = [a, b, c].map(i => pos.subarray(i * 3, i * 3 + 3));
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
  }
  for (const e of edges) if (!edges.has((e % nv) * nv + Math.floor(e / nv))) assert.fail(`${name}: open edge`);
  assert(volume > 0, `${name}: inside out`);

  // In one piece: everything solid is reachable from the rims.
  const seen = new Uint8Array(solid.length), stack = [];
  const visit = n => { if (n >= 0 && n < solid.length && solid[n] && !seen[n]) { seen[n] = 1; stack.push(n); } };
  for (let i = 0; i < nc; i++) { visit(i); visit((rows - 1) * nc + i); }
  while (stack.length) { const n = stack.pop(), i = n % nc; if (i) visit(n - 1); if (i < nc - 1) visit(n + 1); visit(n - nc); visit(n + nc); }
  assert.deepEqual(seen, new Uint8Array(solid), `${name}: loose part`);

  const open = solid.filter(v => !v).length / solid.length;
  if (name === 'black') assert.equal(open, 0);
  if (name === 'white') assert(open > 0.9);
  if (name === 'rings' && side === 0) assert(m.islands > 0 && open > 0.4);
  if (name === 'topOnly' && side === 0) for (let n = 0; n < solid.length; n++) if (!solid[n]) assert(n % nc >= nc / 2 - 1, 'hole on the dark half');
}
for (let side = 0; side < 4; side++) { // locate() agrees with the panel directions
  const [nx, ny] = Lamp.normal(side), l = Lamp.locate(nx * 200 - ny * 50, ny * 200 + nx * 50);
  assert.deepEqual(l, { side, out: 200, along: 0.25 });
}
{ // lid cutouts: a dot inside a ring-shaped opening must stay attached
  const area = l => l.reduce((s, [x, y], i) => { const [X, Y] = l[(i + 1) % l.length]; return s + (x * Y - X * y) / 2; }, 0);
  const lid = cut => Lamp.makeLid(base, 100, cut), total = l => l.loops.reduce((s, loop) => s + area(loop), 0);
  assert.equal(lid(() => false).loops.length, 0);
  assert(Math.abs(total(lid(() => true)) - 1e4) < 1);
  const ring = lid((x, y) => { const r = Math.hypot(x, y); return r > 20 && r < 40; });
  assert.equal(ring.islands, 1);
  assert.equal(ring.loops.length, 2, 'two bridges split the ring in two openings');
  const missing = Math.PI * (40 ** 2 - 20 ** 2) - total(ring);
  assert(missing > 20 && missing < 60, 'only the bridges are filled in');
  for (const loop of lid(images.noise).loops) assert(area(loop) > 0, 'loose plastic in an opening');
}
console.log('ok');
