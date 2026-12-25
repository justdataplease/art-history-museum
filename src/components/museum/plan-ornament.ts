// Ornament a real building's rooms share (plan-geometry.ts builds the rooms): coffers sunk between mouldings on a
// vault or an end wall, a classical entablature, columns, lunettes cut into the coves, a dome on pendentives. Each
// is modelled with its depth, not painted flat. Lengths in metres.
//
// A surface is given as a function of two of its own coordinates and a distance out from it (into the room), so the
// same coffer can be set in a barrel vault, a lunette or a cove.

import * as THREE from "three";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A point of a surface: its two coordinates, and how far out from it, into the room. */
export type Surf = (a: number, b: number, off: number) => THREE.Vector3;
export type Add = (g: THREE.BufferGeometry, color?: THREE.Color) => void;
/** A stretch of a surface: a from..to, b from..to. */
export type Rect = [number, number, number, number];

/** Rows of points as a mesh that faces the room (`out` a point a little further out than the first). */
function mesh(rows: THREE.Vector3[][], out: (i: number, j: number) => THREE.Vector3, uv?: (i: number, j: number) => [number, number]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  const nc = rows[0].length;
  rows.forEach((row, j) =>
    row.forEach((p, i) => {
      pos.push(p.x, p.y, p.z);
      const t = uv ? uv(i, j) : [0, 0];
      uvs.push(t[0], t[1]);
    })
  );
  // which way round its triangles face the room (from the middle cell, never a degenerate one)
  const j0 = Math.floor((rows.length - 1) / 2);
  const i0 = Math.floor((nc - 1) / 2);
  const n = new THREE.Vector3().crossVectors(rows[j0][i0 + 1].clone().sub(rows[j0][i0]), rows[j0 + 1][i0].clone().sub(rows[j0][i0]));
  const flip = n.dot(out(i0, j0).clone().sub(rows[j0][i0])) < 0;
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < nc - 1; i++) {
      const a = j * nc + i;
      const c = a + nc;
      if (flip) idx.push(a, c, a + 1, a + 1, c, c + 1);
      else idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A stretch of a surface, `off` out from it, in na × nb cells. */
export function patch(surf: Surf, [a0, a1, b0, b1]: Rect, off: number, na: number, nb: number, uv?: (u: number, v: number) => [number, number]): THREE.BufferGeometry {
  const at = (i: number, j: number, o: number) => surf(a0 + ((a1 - a0) * i) / na, b0 + ((b1 - b0) * j) / nb, o);
  const rows = Array.from({ length: nb + 1 }, (_, j) => Array.from({ length: na + 1 }, (_, i) => at(i, j, off)));
  return mesh(rows, (i, j) => at(i, j, off + 0.05), uv ? (i, j) => uv(i / na, j / nb) : undefined);
}

/** The band between two rectangles of a surface, each at its own distance out from it: a flat border, or the sloping
 *  sides of a coffer. */
export function border(surf: Surf, outer: Rect, offO: number, inner: Rect, offI: number, n: number, outward = false): THREE.BufferGeometry[] {
  const [a0, a1, b0, b1] = outer;
  const [c0, c1, d0, d1] = inner;
  const sides: [number, number, number, number, number, number, number, number][] = [
    [a0, b0, a1, b0, c0, d0, c1, d0],
    [a1, b0, a1, b1, c1, d0, c1, d1],
    [a1, b1, a0, b1, c1, d1, c0, d1],
    [a0, b1, a0, b0, c0, d1, c0, d0],
  ];
  // a side's face looks into the room; where it stands nearly square to the surface, toward the coffer's middle
  const ma = (c0 + c1) / 2;
  const mb = (d0 + d1) / 2;
  return sides.map(([p, q, r, s, t, u, v, w]) => {
    const row = (x0: number, y0: number, x1: number, y1: number, o: number) =>
      Array.from({ length: n + 1 }, (_, i) => surf(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, o));
    const rows = [row(p, q, r, s, offO), row(t, u, v, w, offI)];
    const mid = surf(ma, mb, Math.max(offO, offI) + 0.4);
    // (an outer rim, rising from the surface: away from the middle instead)
    return mesh(rows, outward ? (i, j) => rows[j][i].clone().multiplyScalar(2).sub(mid) : () => mid);
  });
}

/** A coffer: a stone frame standing `depth` out from the surface, a gilt slope and a stone step down into it, a panel
 *  at its foot. `k`: metres to one of the surface's coordinates (a, b); `n`: cells along each side (a curve). */
export function coffer(
  surf: Surf,
  [a0, a1, b0, b1]: Rect,
  o: { depth: number; k?: [number, number]; n?: number; frame?: number; stone: THREE.Color; panel: THREE.Color; shade?: THREE.Color },
  paint: Add,
  gilt: Add
): Rect {
  const [ka, kb] = o.k ?? [1, 1];
  const n = o.n ?? 3;
  const f = o.frame ?? 0.14;
  const ins = (m: number): Rect => [a0 + m / ka, a1 - m / ka, b0 + m / kb, b1 - m / kb];
  const steps: [number, number, number, number, Add, THREE.Color | undefined][] = [
    [0, 0.02, f * 0.25, o.depth, paint, o.stone],
    [f * 0.25, o.depth, f, o.depth, paint, o.stone],
    [f, o.depth, f * 1.6, o.depth * 0.6, gilt, undefined],
    [f * 1.6, o.depth * 0.6, f * 2.6, o.depth * 0.6, paint, o.stone],
    [f * 2.6, o.depth * 0.6, f * 3, 0.02, paint, o.shade ?? o.stone.clone().multiplyScalar(0.72)],
  ];
  steps.forEach(([m0, d0, m1, d1, add, color], i) => {
    for (const g of border(surf, ins(m0), d0, ins(m1), d1, n, i === 0)) add(g, color);
  });
  const inner = ins(f * 3);
  paint(patch(surf, inner, 0.02, n, n), o.panel);
  return inner;
}

/** A star of thin gilt rays in the middle of a panel, `size` across. */
export function star(surf: Surf, a: number, b: number, k: [number, number], size: number, gilt: Add): void {
  for (let i = 0; i < 4; i++) {
    const t = (Math.PI * i) / 4;
    const len = (i % 2 ? 0.7 : 1) * (size / 2);
    const w = 0.022;
    const p = (u: number, v: number, o: number) =>
      surf(a + (Math.cos(t) * u - Math.sin(t) * v) / k[0], b + (Math.sin(t) * u + Math.cos(t) * v) / k[1], o);
    gilt(patch((x, y, o) => p(x, y, o), [-len, len, -w, w], 0.05, 1, 1));
  }
}

/** A tube along the points (a gilt moulding, a rib). */
export const tube = (pts: THREE.Vector3[], r: number, sides = 6) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(2, pts.length * 2), r, sides, false);

/** A classical entablature's section above its foot, `h` high: [out from the wall, up], the stone of its architrave
 *  and of its cornice; the frieze between them (its foot and top); the dentils' course (its foot, height, how far
 *  out); the gilt lines (each: out, up). */
export function entablatureSection(h: number) {
  const s = h / 1.1;
  const k = (p: [number, number][]) => p.map(([d, y]) => [d, y * s] as [number, number]);
  return {
    architrave: k([[0, 0], [0.05, 0], [0.05, 0.1], [0.08, 0.11], [0.08, 0.2], [0.12, 0.25], [0.12, 0.28], [0, 0.285]]),
    frieze: [0.28 * s, 0.64 * s] as [number, number],
    cornice: k([[0, 0.63], [0.04, 0.63], [0.07, 0.68], [0.1, 0.7], [0.1, 0.83], [0.24, 0.85], [0.36, 0.88], [0.36, 0.97], [0.42, 1.03], [0.44, 1.1], [0, 1.101]]),
    dentil: { y: 0.71 * s, h: 0.1 * s, out: 0.2 },
    gilt: k([[0.085, 0.225], [0.075, 0.665], [0.245, 0.865], [0.4, 1.0]]),
    /** How far the cornice stands out. */
    out: 0.44,
  };
}

/** An acanthus leaf standing on the plane z = 0 (z out from the bell it grows on), `h` high and `w` wide: it climbs
 *  along the bell, then its tip curls out and over. */
function acanthus(w: number, h: number, curl: number, coarse = false): THREE.BufferGeometry {
  // [how high, how far out, how wide] along its middle rib: its edge draws in between one lobe and the next
  const rib: [number, number, number][] = coarse ? [[0, 0.02, 0.9], [0.48, 0.07, 1], [0.76, 0.22, 0.88], [0.96, 0.62, 0.7], [0.9, 1, 0.14]] : [
    [0, 0.02, 0.8], [0.18, 0.02, 1], [0.3, 0.03, 0.78], [0.48, 0.07, 1.04], [0.6, 0.12, 0.74], [0.76, 0.22, 0.94], [0.87, 0.4, 0.62], [0.96, 0.62, 0.72], [1, 0.84, 0.42],
    [0.9, 1, 0.12],
  ];
  const across = coarse ? [-1, 0, 1] : [-1, -0.62, -0.16, 0.16, 0.62, 1];
  const pos: number[] = [];
  const idx: number[] = [];
  // (hollow either side of the rib, its edges turned out again)
  const hollow = coarse ? [0.08, 0.2, 0.08] : [0.16, 0.05, 0.2, 0.2, 0.05, 0.16];
  for (const [y, z, k] of rib) across.forEach((x, i) => pos.push(x * (w / 2) * k, y * h, z * curl + hollow[i] * w));
  const n = across.length;
  for (let j = 0; j < rib.length - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** A leaf lying on the plane z = 0, along x from -1 to 1 and a unit wide and high: pointed, lobed, a ridge down it. */
export function leaf(): THREE.BufferGeometry {
  const N = 9;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const x = (2 * i) / N - 1;
    const k = Math.pow(1 - x * x, 0.7) * (i % 2 ? 1 : 0.78);
    pos.push(x, k, 0, x, k * 0.45, 0.62 * k, x, 0, k + 0.05, x, -k * 0.45, 0.62 * k, x, -k, 0);
    if (i) for (let j = 0; j < 4; j++) idx.push((i - 1) * 5 + j, (i - 1) * 5 + j + 1, i * 5 + j, (i - 1) * 5 + j + 1, i * 5 + j + 1, i * 5 + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** A round column with a Corinthian capital, from y0 to y1 (its capital's top), on a square plinth (`base`: the plinth
 *  and its rings, where they are not of the shaft's marble). */
export function columnParts(r: number, y0: number, y1: number, shaft: Add, gilt: Add, at: (g: THREE.BufferGeometry, x: number, y: number, z: number) => THREE.BufferGeometry, base: Add = shaft, coarse = false): void {
  const capH = r * 2.55;
  const top = y1 - capH;
  base(at(new THREE.BoxGeometry(2.55 * r, 0.1, 2.55 * r), 0, y0 + 0.05, 0));
  for (const [k, w, y] of [[1.14, 0.17, 0.16], [1.05, 0.11, 0.25]] as const) {
    const g = new THREE.TorusGeometry(r * k, r * w, coarse ? 4 : 6, coarse ? 14 : 20);
    g.rotateX(Math.PI / 2);
    base(at(g, 0, y0 + y, 0));
  }
  shaft(at(new THREE.CylinderGeometry(r * 0.86, r, top - y0 - 0.28, coarse ? 16 : 22, 1, true), 0, (top + y0 + 0.28) / 2, 0));
  const neck = new THREE.TorusGeometry(r * 0.9, r * 0.09, coarse ? 3 : 5, coarse ? 14 : 20);
  neck.rotateX(Math.PI / 2);
  gilt(at(neck, 0, top + 0.02, 0));
  // the capital: a flaring bell, two rings of leaves curling out, a scroll at each corner, an abacus
  gilt(at(new THREE.CylinderGeometry(r * 1.3, r * 0.84, capH - 0.08, 16, 1, true), 0, top + (capH - 0.08) / 2, 0));
  for (const [half, h, out, curl] of [[0, 0.46, 0.88, 0.44], [0.5, 0.78, 0.92, 0.5]] as const) {
    for (let i = 0; i < 8; i++) {
      const g = acanthus(r * 0.74, capH * h, r * curl, coarse);
      g.translate(0, 0, r * out);
      g.rotateY(((i + half) / 8) * Math.PI * 2);
      gilt(at(g, 0, top + 0.03, 0));
    }
  }
  for (let i = 0; i < 4; i++) {
    // a scroll under each corner of the abacus
    const g = new THREE.TorusGeometry(r * 0.2, r * 0.085, coarse ? 3 : 5, coarse ? 7 : 12);
    g.translate(r * 1.42, 0, 0);
    g.rotateY((i + 0.5) * (Math.PI / 2));
    gilt(at(g, 0, y1 - 0.09 - r * 0.24, 0));
  }
  gilt(at(new THREE.BoxGeometry(2.75 * r, 0.08, 2.75 * r), 0, y1 - 0.04, 0));
}

/** A Corinthian capital on a pilaster, its back on the plane z = 0, its foot at y = 0: `w` wide at the shaft, `h` high.
 *  Two rows of leaves on a flat bell, a scroll at each corner, an abacus. */
export function pilasterCapital(w: number, h: number, add: Add): void {
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number) => add(g.translate(x, y, z));
  const d = w * 0.36;
  put(new THREE.BoxGeometry(w * 1.02, h * 0.05, d + 0.03), 0, h * 0.025, d / 2);
  const bell = new THREE.CylinderGeometry(w * 0.86, w * 0.68, h * 0.84, 4, 1, true);
  bell.rotateY(Math.PI / 4);
  bell.scale(1, 1, (d * 0.82) / (w * 0.5));
  put(bell, 0, h * 0.45, d * 0.1);
  for (const [n, hh, y, out] of [[3, 0.44, 0.03, 0.86], [2, 0.74, 0.03, 0.92]] as const)
    for (let i = 0; i < n; i++) put(acanthus(w * 0.42, h * hh, w * 0.2), (i / (n - 1) - 0.5) * w * (n === 3 ? 0.82 : 0.46), h * y, d * out);
  for (const s of [-1, 1]) {
    put(new THREE.TorusGeometry(w * 0.12, w * 0.05, 5, 10), s * w * 0.52, h * 0.78, d * 1.12);
    const side = acanthus(w * 0.32, h * 0.44, w * 0.16);
    side.rotateY(s * (Math.PI / 2));
    put(side, s * w * 0.5, h * 0.03, d * 0.45);
  }
  put(new THREE.BoxGeometry(w * 1.36, h * 0.09, d * 1.7), 0, h * 0.955, d * 0.8);
}

// ------------------------------------------------------------ lunettes cut into a cove

/** The shape of a cove cut by lunettes: `r` how far it reaches in, `rise` how high, `w` one bay's width. A lunette
 *  stands on the wall's cornice, `rho` half as wide and `hl` high; its own small vault climbs from it into the
 *  cove (`climb`: how fast) and meets it along the groins. */
export interface LunetteShape {
  r: number;
  rise: number;
  w: number;
  rho: number;
  hl: number;
  climb: number;
}
export const lunetteShape = (r: number, rise: number, w: number): LunetteShape => {
  const rho = 0.41 * w;
  const hl = Math.min(rise * 0.52, rho * 1.12);
  // its crown meets the cove about two thirds of the way in
  const d = 0.62 * r;
  return { r, rise, w, rho, hl, climb: (rise * Math.sqrt(1 - (1 - d / r) ** 2) - hl) / d };
};
const coveAt = (c: LunetteShape, d: number) => c.rise * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / c.r)) ** 2));
/** How far in from the wall the groin is, s metres along from the bay's middle (0: no lunette there). */
export function groin(c: LunetteShape, s: number): number {
  const q = 1 - (s / c.rho) ** 2;
  if (q <= 0) return 0;
  const front = c.hl * Math.sqrt(q);
  let lo = 0;
  let hi = c.r;
  for (let i = 0; i < 26; i++) {
    const d = (lo + hi) / 2;
    if (front + c.climb * d > coveAt(c, d)) lo = d;
    else hi = d;
  }
  return lo;
}
/** How far up the cove a place d metres in from the wall is, as a share of its quarter turn. */
export const coveShare = (r: number, d: number) => Math.acos(Math.min(1, Math.max(-1, 1 - d / r))) / (Math.PI / 2);

/** Where the parts are painted on their texture (textures.ts lunetteTexture): one bay of the cove; the lunette's own
 *  wall; the triangle of cove by a corner. [u0, u1, v0, v1] */
export const LUNETTE_ATLAS = { bay: [0, 0.5, 0, 1] as Rect, wall: [0.502, 1, 0.502, 1] as Rect, corner: [0.502, 1, 0, 0.498] as Rect };

/** One bay of such a cove. `at(s, d, y)`: a point of the room s metres along from the bay's middle, d in from the
 *  wall, y above the cornice. */
export function lunetteBay(c: LunetteShape, at: (s: number, d: number, y: number) => THREE.Vector3): THREE.BufferGeometry[] {
  const N = 24;
  const ss = Array.from({ length: N + 1 }, (_, i) => c.w * (i / N - 0.5));
  // (columns set close where the groin turns sharply down to the pier)
  ss.push(-c.rho * 0.999, c.rho * 0.999, -c.rho * 0.985, c.rho * 0.985);
  ss.sort((p, q) => p - q);
  const dg = ss.map((s) => groin(c, s));
  const [u0, u1, v0, v1] = LUNETTE_ATLAS.bay;
  const uv = (s: number, d: number): [number, number] => [u0 + (u1 - u0) * (s / c.w + 0.5), v0 + (v1 - v0) * coveShare(c.r, d)];
  const lun = (s: number, d: number) => c.hl * Math.sqrt(Math.max(0, 1 - (s / c.rho) ** 2)) + c.climb * d;
  const out: THREE.BufferGeometry[] = [];
  const grid = (k: number, dOf: (i: number, t: number) => number, y: (s: number, d: number) => number) => {
    const ds = Array.from({ length: k + 1 }, (_, j) => ss.map((_, i) => dOf(i, j / k)));
    const rows = ds.map((row) => row.map((d, i) => at(ss[i], d, y(ss[i], d))));
    out.push(mesh(rows, (i, j) => rows[j][i].clone().add(at(0, 1, -1).sub(at(0, 0, 0)).multiplyScalar(0.1)), (i, j) => uv(ss[i], ds[j][i])));
  };
  grid(5, (i, t) => dg[i] * t, (s, d) => Math.max(lun(s, d), coveAt(c, d)));
  // (the cove above the groins, in even steps up its curve)
  grid(9, (i, t) => {
    const a = coveShare(c.r, dg[i]);
    return c.r * (1 - Math.cos((a + (1 - a) * t) * (Math.PI / 2)));
  }, (_, d) => coveAt(c, d));
  // the wall of the lunette
  const [p0, p1, q0, q1] = LUNETTE_ATLAS.wall;
  const K = 20;
  const rows = [0, 1].map((j) =>
    Array.from({ length: K + 1 }, (_, i) => {
      const s = -c.rho + (2 * c.rho * i) / K;
      return at(s, 0.015, j * c.hl * Math.sqrt(Math.max(0, 1 - (s / c.rho) ** 2)));
    })
  );
  out.push(
    mesh(rows, (i, j) => rows[j][i].clone().add(at(0, 0.1, 0).sub(at(0, 0, 0))), (i, j) => [
      p0 + ((p1 - p0) * i) / K,
      q0 + (q1 - q0) * (j ? Math.sqrt(Math.max(0, 1 - ((2 * i) / K - 1) ** 2)) : 0),
    ])
  );
  return out;
}

/** The triangle of cove between a corner's groin and the first bay: s runs from the corner (0) to `r`. */
export function coveCorner(r: number, rise: number, at: (s: number, d: number, y: number) => THREE.Vector3): THREE.BufferGeometry {
  const N = 12;
  const [u0, u1, v0, v1] = LUNETTE_ATLAS.corner;
  const rows = Array.from({ length: N + 1 }, (_, j) =>
    Array.from({ length: N + 1 }, (_, i) => {
      // (columns run from the wall to the groin: the cove meets its neighbour where d = s)
      const s = r * (1 - Math.cos((i / N) * (Math.PI / 2)));
      const d = r * (1 - Math.cos((coveShare(r, s) * (j / N) * Math.PI) / 2));
      return { s, d, p: at(s, d, rise * Math.sqrt(Math.max(0, 1 - (1 - d / r) ** 2))) };
    })
  );
  const step = at(0, 1, -1).sub(at(0, 0, 0)).multiplyScalar(0.1);
  return mesh(rows.map((r_) => r_.map((c) => c.p)), (i, j) => rows[j][i].p.clone().add(step), (i, j) => [
    u0 + (u1 - u0) * (rows[j][i].s / r),
    v0 + (v1 - v0) * coveShare(r, rows[j][i].d),
  ]);
}

// ------------------------------------------------------------ a dome on eight arches

/** A dome over a room with cut corners (the National Gallery's Room 36), about the room's middle: `H` the walls'
 *  height, `a` how far from the middle its eight arches stand, `wall` how far the walls across the corners do;
 *  the arches' clear half width and rise; the dome's rings [radius, height] from the arches' crowns to the foot of
 *  the glass, and the glass's crown. */
export interface DomeShape {
  H: number;
  a: number;
  wall: number;
  half: number;
  rise: number;
  rings: [number, number][];
  crown: number;
}
export function domeShape(H: number, halfWidth: number, corner: number): DomeShape {
  // (five photographs of Room 36 fitted together, scaled to the room: the arches' crowns 2.75 m above the
  // cornice, the panelled ring from 5.2 to 7.0 m, the glass rising another 3.2 m)
  const k = halfWidth / 6.15;
  const y = (v: number) => H + (v - 6.6) * k;
  return {
    H,
    a: halfWidth - 0.13,
    wall: (2 * halfWidth - corner) / Math.SQRT2,
    half: 2.12 * k,
    rise: 2.22 * k,
    rings: ([
      [6.12, 9.34], [5.8, 9.4], [5.76, 9.62], [5.62, 9.72], [5.36, 9.9], [5.28, 10.02], [5.24, 10.18], [5.36, 10.24],
      [5.66, 10.3], [5.66, 11.74], [5.58, 11.8], [5.64, 11.86], [5.54, 13.5], [5.46, 13.6], [5.5, 13.66],
    ] as [number, number][]).map(([r, h]) => [r * k, y(h)]),
    crown: y(16.85),
  };
}

export interface DomePart {
  /** Its points in the room's own frame, row by row, and the way out from each (into the room). */
  rows: THREE.Vector3[][];
  outs: THREE.Vector3[][];
  color: string;
  glass?: boolean;
  /** How far its ornament stands out (a laid-on photograph's relief). */
  relief?: number;
}

/** The dome's surfaces above the cornice: the eight arches' faces, the soffits and lunettes of the four closed ones,
 *  the spandrels between them (parts of one sphere), the rings, the glass. `open`: the sides whose arch is open. */
export function domeParts(s: DomeShape, fine: number): DomePart[] {
  const out: DomePart[] = [];
  const dir = (ang: number): [THREE.Vector3, THREE.Vector3] => [V(Math.sin(ang), 0, -Math.cos(ang)), V(Math.cos(ang), 0, Math.sin(ang))];
  const R8 = s.a / Math.cos(Math.PI / 8);
  const ext = s.a * Math.tan(Math.PI / 8);
  const y0 = s.rings[0][1] - ext; // where the extrados (a half circle) springs
  const nArc = Math.max(12, Math.round((Math.PI * s.half) / fine));
  for (let k = 0; k < 8; k++) {
    const ang = (k * Math.PI) / 4;
    const [n, t] = dir(ang);
    const p = (x: number, y: number, d = s.a) => n.clone().multiplyScalar(d).addScaledVector(t, x).setY(y);
    const inn = n.clone().negate();
    const arc = (i: number) => Math.PI - (Math.PI * i) / nArc;
    // the arch's face: from its clear edge to the extrados
    const face = [0, 0.5, 1].map((f) =>
      Array.from({ length: nArc + 1 }, (_, i) => {
        const th = arc(i);
        const x0 = s.half * Math.cos(th);
        const yy = s.H + s.rise * Math.sin(th);
        return p(x0 + (ext * Math.cos(th) - x0) * f, yy + (y0 + ext * Math.sin(th) - yy) * f);
      })
    );
    out.push({ rows: face, outs: face.map((r) => r.map(() => inn)), color: "#b9a870", relief: 0.05 });
    // the foot of the face, below where the extrados springs
    for (const sx of [-1, 1]) {
      const foot = [0, 1].map((j) => [0, 1].map((i) => p(sx * (s.half + (ext - s.half) * i), s.H + (y0 - s.H) * j)));
      out.push({ rows: foot, outs: foot.map((r) => r.map(() => inn)), color: "#cfc6ae" });
    }
    if (k % 2 === 0) continue;
    // a closed arch: its underside back to the wall across the corner, the lunette on that wall
    const deep = s.wall - 0.03;
    const nd = Math.max(2, Math.round((deep - s.a) / fine));
    const soffit = Array.from({ length: nd + 1 }, (_, j) =>
      Array.from({ length: nArc + 1 }, (_, i) => p(s.half * Math.cos(arc(i)), s.H + s.rise * Math.sin(arc(i)), s.a + ((deep - s.a) * j) / nd))
    );
    const down = Array.from({ length: nArc + 1 }, (_, i) => t.clone().multiplyScalar(-Math.cos(arc(i))).add(V(0, -Math.sin(arc(i)), 0)));
    out.push({ rows: soffit, outs: soffit.map(() => down), color: "#7a4a35" });
    const nr = Math.max(4, Math.round(s.half / fine));
    const wall = Array.from({ length: nr + 1 }, (_, j) =>
      Array.from({ length: nArc + 1 }, (_, i) => p((s.half * Math.cos(arc(i)) * j) / nr, s.H + (s.rise * Math.sin(arc(i)) * j) / nr, deep))
    );
    out.push({ rows: wall, outs: wall.map((r) => r.map(() => inn)), color: "#5e3a34", relief: 0.14 });
  }
  // the spandrels: one sphere cut by the eight planes, up to the ring
  const top = s.rings[0][1];
  const nh = Math.max(6, Math.round(ext / fine));
  for (let k = 0; k < 8; k++) {
    const mid = ((k + 0.5) * Math.PI) / 4;
    const na = Math.max(6, Math.round((s.a * Math.PI) / 4 / fine));
    const rows: THREE.Vector3[][] = [];
    const outs: THREE.Vector3[][] = [];
    for (let j = 0; j <= nh; j++) {
      const y = y0 + (top - y0) * (1 - (1 - j / nh) ** 1.4);
      const rho = Math.sqrt(Math.max(s.a * s.a, R8 * R8 - (y - y0) ** 2));
      const half = Math.max(0.001, Math.PI / 8 - Math.acos(Math.min(1, s.a / rho)));
      const row: THREE.Vector3[] = [];
      const o: THREE.Vector3[] = [];
      for (let i = 0; i <= na; i++) {
        const an = mid + half * ((2 * i) / na - 1);
        row.push(V(rho * Math.sin(an), y, -rho * Math.cos(an)));
        o.push(V(-rho * Math.sin(an), -(y - y0), rho * Math.cos(an)).normalize());
      }
      rows.push(row);
      outs.push(o);
    }
    out.push({ rows, outs, color: "#d6ccae", relief: 0.12 });
  }
  // the rings, turned about the middle
  const nt = Math.max(64, Math.round((2 * Math.PI * s.a) / fine / 1.4));
  const turned = (profile: [number, number][], color: string, more?: Partial<DomePart>) => {
    const rows = profile.map(([r, y]) => Array.from({ length: nt + 1 }, (_, i) => V(r * Math.sin((2 * Math.PI * i) / nt), y, -r * Math.cos((2 * Math.PI * i) / nt))));
    const outs = profile.map((_, j) => {
      const [r0, h0] = profile[Math.max(0, j - 1)];
      const [r1, h1] = profile[Math.min(profile.length - 1, j + 1)];
      const l = Math.hypot(r1 - r0, h1 - h0) || 1;
      // out from the ring: toward the middle where it climbs, down where it closes in
      const inwards = (h1 - h0) / l;
      const up = (r1 - r0) / l;
      return Array.from({ length: nt + 1 }, (_, i) => V(-inwards * Math.sin((2 * Math.PI * i) / nt), up, inwards * Math.cos((2 * Math.PI * i) / nt)));
    });
    out.push({ rows, outs, color, ...more });
  };
  turned(s.rings.slice(0, 9), "#a8905c");
  turned(s.rings.slice(8, 11), "#ded5bd");
  turned(s.rings.slice(10, 15), "#8c4a45");
  // the glass: a cap of a sphere
  const [rg, hg] = s.rings[s.rings.length - 1];
  const f = s.crown - hg;
  const Rs = (rg * rg + f * f) / (2 * f);
  const n = 14;
  const cap: [number, number][] = Array.from({ length: n + 1 }, (_, j) => {
    const r = rg * Math.cos((j / n) * (Math.PI / 2));
    return [Math.max(0.02, r), s.crown - Rs + Math.sqrt(Rs * Rs - r * r)];
  });
  turned(cap, "#ffffff", { glass: true });
  return out;
}

/** A dome part as a mesh, `off` out from its surface. */
export const domeMesh = (part: DomePart, off: number, uv?: (i: number, j: number) => [number, number]) =>
  mesh(
    part.rows.map((r, j) => r.map((p, i) => p.clone().addScaledVector(part.outs[j][i], off))),
    (i, j) => part.rows[j][i].clone().addScaledVector(part.outs[j][i], off + 0.1),
    uv
  );
