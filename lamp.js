// Lamp geometry, in mm. z = 0 is the wall, +z points at the viewer; the LED sits on the axis at z = p.led, on a post from the wall mount.
// p.box, p.plate and p.spread are half widths of squares around that axis. Sides: 0 right, 1 top, 2 left, 3 bottom.
// Classic script (not a module) so index.html also works when opened straight from disk.
const Lamp = (() => {
  const CELL = 0.25;             // stencil grid
  const EDGE = 2;                // solid border along the upright edges of a panel
  const FLOOR = 4, LIP_TOP = 8;  // wall mount: base thickness (a cable fits in its slot), and height of the lips that hold the panels
  const LIP = 2, FIT = 0.15;     // lip thickness; gap on each side of a panel in its groove
  const POST = 7, BORE = 4.5;    // LED post: outer and inner radius
  const SPECK = 16;              // loose bits under about 1.5 mm are dropped, not bridged
  const BIG = 25 / CELL ** 2;    // loose parts over 25 mm2 get a second bridge

  const normal = side => [[1, 0], [0, 1], [-1, 0], [0, -1]][side];

  // Which side a wall position is lit through, its distance outwards, and where along that side it is (-1..1, counterclockwise).
  function locate(x, y) {
    if (Math.abs(x) >= Math.abs(y)) return { side: x > 0 ? 0 : 2, out: Math.abs(x), along: y / x };
    return { side: y > 0 ? 1 : 3, out: Math.abs(y), along: -x / y };
  }

  // Height range of the picture on a panel. The lowest ray must pass over the wall mount's outer lip.
  function band(p) {
    const clear = (p.box + p.wall + FIT + LIP) / (1 - LIP_TOP / p.led);
    const height = out => p.led * (1 - p.box / out);
    return { zLo: height(Math.max(p.plate, clear)), zHi: height(p.spread) };
  }

  // The LED must stand clear of its post by enough that the post's shadow stays hidden behind the front plate.
  const postTop = p => p.led - p.led * (POST + p.source / 2) / p.plate - 2;

  // light(x, y) -> true where the wall should be lit. p.line = thinnest plastic the printer can do well.
  function makePanel(p, side, light) {
    const { zLo, zHi } = band(p), [nx, ny] = normal(side);
    const nc = Math.round(2 * p.box / CELL), rows = Math.max(1, Math.round((zHi - zLo) / CELL));
    const w = Math.max(2, Math.round(p.line / CELL)), nr = rows + 2 * w; // w solid rows stand in for the rims
    const want = new Uint8Array(nc * nr).fill(1);
    for (let j = 0; j < rows; j++) {
      const z = zLo + (zHi - zLo) * (j + 0.5) / rows, grow = p.led / (p.led - z);
      for (let i = 0; i < nc; i++) {
        const u = -p.box + 2 * p.box * (i + 0.5) / nc;
        if (Math.abs(u) < p.box - EDGE && light((nx * p.box - ny * u) * grow, (ny * p.box + nx * u) * grow)) want[(j + w) * nc + i] = 0;
      }
    }

    const { solid, islands } = stencil(want, nc, nr, w);
    return { side, nc, rows, zLo, zHi, islands, solid: solid.subarray(w * nc, (w + rows) * nc) };
  }

  // Turns wanted plastic (with a solid rim of at least w cells) into a printable sheet in one piece.
  function stencil(want, nc, nr, w) {
    // Work with w x w squares of plastic, so everything kept, and every connection, is at least w cells wide.
    const square = new Uint8Array(nc * nr);
    for (let j = 0; j <= nr - w; j++) for (let i = 0; i <= nc - w; i++) {
      let ok = 1;
      for (let b = 0; b < w && ok; b++) for (let a = 0; a < w && ok; a++) ok = want[(j + b) * nc + i + a];
      square[j * nc + i] = ok;
    }
    const islands = bridge(square, nc, nr, w), solid = new Uint8Array(nc * nr);
    for (let n = 0; n < square.length; n++) if (square[n])
      for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) solid[n + b * nc + a] = 1;
    fixDiagonals(solid, nc, nr);
    return { solid, islands };
  }

  // Ties every loose part to the frame along the shortest way. Returns how many loose parts there were.
  function bridge(square, nc, nr, w) {
    const N = nc * nr, label = new Int32Array(N), groups = [null], parent = [0];
    const find = g => { while (parent[g] !== g) g = parent[g]; return g; };
    const near = (n, visit) => {
      const i = n % nc;
      if (i > 0) visit(n - 1);
      if (i < nc - w) visit(n + 1);
      if (n >= nc) visit(n - nc);
      if (n < (nr - w) * nc) visit(n + nc);
    };
    for (let n = 0; n < N; n++) {
      if (!square[n] || label[n]) continue;
      const g = groups.length, cells = [n];
      label[n] = g;
      for (let q = 0; q < cells.length; q++) near(cells[q], m => { if (square[m] && !label[m]) { label[m] = g; cells.push(m); } });
      if (g > 1 && cells.length < SPECK) { for (const c of cells) { square[c] = 0; label[c] = -1; } continue; }
      groups.push(cells); parent.push(g);
    }
    for (let n = 0; n < N; n++) if (label[n] < 0) label[n] = 0;

    const seen = new Int32Array(N), from = new Int32Array(N), queue = new Int32Array(N);
    let run = 0;
    // Breadth-first from some cells of group g to the nearest cell of any other group.
    function reach(sources, g) {
      let tail = 0, found = null;
      run++;
      for (const n of sources) { seen[n] = run; from[n] = -1; queue[tail++] = n; }
      for (let head = 0; head < tail && !found; head++) {
        const n = queue[head];
        near(n, m => {
          if (found || seen[m] === run) return;
          const other = label[m] && find(label[m]);
          if (other === g) return;
          if (other) { found = { n, other }; return; }
          seen[m] = run; from[m] = n; queue[tail++] = m;
        });
      }
      if (!found) return null;
      const path = [];
      let n = found.n;
      for (; from[n] !== -1; n = from[n]) path.push(n);
      return { path, start: n, other: found.other };
    }

    for (let g0 = 2; g0 < groups.length; g0++) for (let g; (g = find(g0)) !== find(1);) {
      const cells = groups[g], links = [reach(cells, g)];
      if (cells.length > BIG) { // second bridge from the opposite half, so big parts do not dangle
        let cx = 0, cy = 0;
        for (const n of cells) { cx += n % nc; cy += Math.floor(n / nc); }
        cx /= cells.length; cy /= cells.length;
        const s = links[0].start, dx = s % nc - cx, dy = Math.floor(s / nc) - cy;
        const second = reach(cells.filter(n => (n % nc - cx) * dx + (Math.floor(n / nc) - cy) * dy < 0), g);
        if (second) links.push(second);
      }
      for (const { path, other } of links) {
        const a = find(g), b = find(other);
        for (const n of path) { square[n] = 1; label[n] = b; groups[a].push(n); }
        if (a === b) continue;
        parent[a === find(1) ? b : a] = a === find(1) ? a : b;
        if (find(1) !== find(a)) for (const n of groups[a]) groups[b].push(n);
      }
    }
    return groups.length - 2;
  }

  // Two solid cells touching only at a corner give a non-manifold edge: fill until none are left.
  function fixDiagonals(s, nc, nr) {
    for (let changed = true; changed;) {
      changed = false;
      for (let j = 0; j < nr - 1; j++) for (let i = 0; i < nc - 1; i++) {
        const a = j * nc + i, b = a + 1, c = a + nc, d = c + 1;
        if (s[a] && s[d] && !s[b] && !s[c]) { s[b] = 1; changed = true; }
        else if (s[b] && s[c] && !s[a] && !s[d]) { s[a] = 1; changed = true; }
      }
    }
  }

  // Panel lying flat for printing, outer face on the bed: x = minus the position along the side, y = height off the wall.
  function panelMesh(p, { nc, rows, zLo, zHi, solid }) {
    const nr = rows + 2, pos = new Float32Array((nr + 1) * (nc + 1) * 6), idx = [];
    const k = 1 + p.wall / p.box; // hole walls and mitred edges follow the rays from the LED, so thickness clips nothing
    for (let j = 0, v = 0; j <= nr; j++) {
      const end = j === 0 || j === nr;
      const z = j === 0 ? FLOOR : j === nr ? p.depth : zLo + (zHi - zLo) * (j - 1) / rows;
      const zOut = end ? z : p.led - (p.led - z) * k;
      for (let i = 0; i <= nc; i++) {
        let u = -p.box + 2 * p.box * i / nc;
        if (i === 0 || i === nc) u -= Math.sign(u) * 0.1; // play between neighbouring panels
        pos[v++] = -u; pos[v++] = z; pos[v++] = p.wall;
        pos[v++] = -u * k; pos[v++] = zOut; pos[v++] = 0;
      }
    }
    const isSolid = (i, j) => i >= 0 && i < nc && j >= 0 && j < nr && (j === 0 || j === nr - 1 || solid[(j - 1) * nc + i]);
    const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
      if (!isSolid(i, j)) continue;
      const a = (j * (nc + 1) + i) * 2, b = a + 2, c = a + (nc + 1) * 2, d = c + 2; // inner corners; +1 = outer
      quad(a + 1, b + 1, d + 1, c + 1);
      quad(b, a, c, d);
      if (!isSolid(i, j - 1)) quad(a, b, b + 1, a + 1);
      if (!isSolid(i, j + 1)) quad(c, c + 1, d + 1, d);
      if (!isSolid(i - 1, j)) quad(a, a + 1, c + 1, c);
      if (!isSolid(i + 1, j)) quad(b, d, d + 1, b + 1);
    }
    return { pos, idx };
  }

  // Cutouts in the lid: a square area of the given size in the middle. cut(x, y) -> true where the lid should be open.
  function makeLid(p, size, cut) {
    const n = Math.round(size / CELL), w = Math.max(2, Math.round(p.line / CELL)), row = n + 2 * w, c = size / n;
    const want = new Uint8Array(row * row).fill(1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++)
      if (cut((i + 0.5) * c - size / 2, (j + 0.5) * c - size / 2)) want[(j + w) * row + i + w] = 0;
    const { solid, islands } = stencil(want, row, row, w);
    return { islands, solid, loops: outlines(solid, row, c) };
  }

  // Outlines of the openings in a square grid with a solid rim, centred on 0. Openings never contain loose plastic, so no nesting.
  function outlines(solid, row, c) {
    const next = new Map(), V = row + 1, mid = row / 2; // steps between grid corners, opening on the left; one step out of each corner
    for (let k = 0; k < solid.length; k++) {
      if (solid[k]) continue;
      const v = Math.floor(k / row) * V + k % row;
      if (solid[k - row]) next.set(v, v + 1);
      if (solid[k + 1]) next.set(v + 1, v + 1 + V);
      if (solid[k + row]) next.set(v + 1 + V, v + V);
      if (solid[k - 1]) next.set(v + V, v);
    }
    const loops = [];
    for (const first of next.keys()) {
      const points = [];
      for (let v = first; next.has(v);) {
        const to = next.get(v); next.delete(v);
        // Midpoints of the steps instead of the corners: cuts the staircase off diagonal lines.
        points.push([((v % V + to % V) / 2 - mid) * c, ((Math.floor(v / V) + Math.floor(to / V)) / 2 - mid) * c]);
        v = to;
      }
      const at = i => points[(i + points.length) % points.length];
      const kept = points.filter((b, i) => {
        const a = at(i - 1), d = at(i + 1);
        return Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) > 1e-9;
      });
      const area = kept.reduce((s, [x, y], i) => { const [X, Y] = kept[(i + 1) % kept.length]; return s + (x * Y - X * y) / 2; }, 0);
      if (area >= 0.5) loops.push(kept); // smaller holes would not print
    }
    return loops;
  }

  return { POST, BORE, postTop, makeLid, FLOOR, LIP_TOP, LIP, FIT, normal, locate, makePanel, panelMesh };
})();
if (typeof module !== 'undefined') module.exports = Lamp;
