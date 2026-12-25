// The architecture of a classical picture gallery (the National Gallery's Barry Rooms and their neighbours), for
// plan-geometry.ts: a full entablature round the walls and over the columns that stand in its doorways, a barrel
// vault with coffered flanks and end walls, coves cut by lunettes, a glazed dome over eight arches, a lantern of
// windows over the skylight, a vault lit from its flanks. Each function adds its parts to the room's batches.

import * as THREE from "three";
import { GeoBatch, archSoffit, type CeilingSpec } from "./room-geometry";
import type { RoomStyle } from "./theme";
import {
  border,
  coffer,
  columnParts,
  coveCorner,
  domeMesh,
  domeParts,
  domeShape,
  entablatureSection,
  groin,
  leaf,
  lunetteBay,
  lunetteShape,
  patch,
  star,
  tube,
  type Add,
  type LunetteShape,
  type Surf,
} from "./plan-ornament";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** A straight run in the world: its foot at one end, the direction along it, the way it faces, its length. */
export interface RunFrame {
  o: THREE.Vector3;
  t: THREE.Vector3;
  n: THREE.Vector3;
  len: number;
}
/** What the builders need of a room: its measures, its style, its batches; `local` adds a part modelled in the
 *  room's own frame (x across, z along its long axis, about its middle). */
export interface RoomKit {
  H: number;
  /** Half the room across at the cornice, and its length. */
  hw: number;
  L: number;
  spec: CeilingSpec;
  room: RoomStyle;
  /** The full tier's finer parts (beads, leaves). */
  fine: boolean;
  batch: Record<"ceiling" | "trim" | "gilt" | "marble" | "paint" | "art" | "glass", GeoBatch>;
  local: (b: GeoBatch, g: THREE.BufferGeometry, m?: THREE.Matrix4, color?: THREE.Color) => void;
}

const col = (c: string) => new THREE.Color(c);

// ------------------------------------------------------------ the entablature

/** A moulding's profile [out, up from y0] along a run, from u0 to u1; m0, m1: 1 where the run turns an outer corner
 *  there (the profile is mitred), 0 where it stops against a wall. */
function moulding(f: RunFrame, profile: [number, number][], y0: number, u0: number, u1: number, m0: number, m1: number): THREE.BufferGeometry {
  const a = f.o.clone().addScaledVector(f.t, u0);
  const b = f.o.clone().addScaledVector(f.t, u1);
  const g = new GeoBatch().sweep(profile.map(([d, y]) => [d, y0 + y] as [number, number]), a, b, f.n).build(false);
  if (m0 || m1) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const out = p.clone().sub(a).dot(f.n);
      const first = p.clone().sub(a).dot(f.t) < (u1 - u0) / 2;
      p.addScaledVector(f.t, first ? -m0 * out : m1 * out);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
  }
  return g;
}

/** A course of dentils along a run: small blocks, their backs left out. */
function dentils(f: RunFrame, u0: number, u1: number, y: number, h: number, out: number, every: number): THREE.BufferGeometry {
  const n = Math.max(1, Math.round((u1 - u0) / every));
  const step = (u1 - u0) / n;
  const w = step * 0.58;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const at = (u: number, yy: number, d: number) => f.o.clone().addScaledVector(f.t, u).addScaledVector(f.n, d).setY(yy);
  const face = (p: THREE.Vector3[], n_: THREE.Vector3) => {
    const o = pos.length / 3;
    for (const q of p) {
      pos.push(q.x, q.y, q.z);
      nor.push(n_.x, n_.y, n_.z);
    }
    const flip = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).dot(n_) < 0;
    if (flip) idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    else idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const back = f.t.clone().negate();
  const down = V(0, -1, 0);
  for (let i = 0; i < n; i++) {
    const a = u0 + step * (i + 0.5) - w / 2;
    const b = a + w;
    face([at(a, y, out), at(b, y, out), at(b, y + h, out), at(a, y + h, out)], f.n);
    face([at(a, y, 0.09), at(b, y, 0.09), at(b, y, out), at(a, y, out)], down);
    face([at(a, y, 0.09), at(a, y, out), at(a, y + h, out), at(a, y + h, 0.09)], back);
    face([at(b, y, 0.09), at(b, y, out), at(b, y + h, out), at(b, y + h, 0.09)], f.t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** The entablature along a run of wall (or round a block over columns), its top at the walls' height. */
export function entablature(k: RoomKit, f: RunFrame, u0: number, u1: number, m0 = 0, m1 = 0, friezeColor?: string): void {
  const e = k.room.entablature!;
  if (u1 - u0 < 0.02) return;
  const sec = entablatureSection(e.height);
  const y0 = k.H - e.height;
  const stone = col(e.color);
  const { paint, gilt, marble } = k.batch;
  paint.add(moulding(f, sec.architrave, y0, u0, u1, m0, m1), undefined, stone);
  paint.add(moulding(f, sec.cornice, y0, u0, u1, m0, m1), undefined, stone);
  marble.add(moulding(f, [[0.03, sec.frieze[0]], [0.03, sec.frieze[1]]], y0, u0, u1, m0, m1), undefined, col(friezeColor ?? e.frieze));
  if (u1 - u0 > 0.3) paint.add(dentils(f, u0 - m0 * sec.dentil.out, u1 + m1 * sec.dentil.out, y0 + sec.dentil.y, sec.dentil.h, sec.dentil.out, k.fine ? 0.17 : 0.34), undefined, stone);
  if (e.plain) return;
  for (const [d, y] of sec.gilt) gilt.add(moulding(f, [[d - 0.02, y - 0.02], [d + 0.012, y - 0.014], [d + 0.018, y], [d + 0.012, y + 0.014], [d - 0.02, y + 0.02]], y0, u0, u1, m0, m1));
}

/** Gilt foliage on a panel facing +z, about its middle: a flower, a leaf to each corner. */
function foliage(add: (g: THREE.BufferGeometry, m: THREE.Matrix4) => void, m: THREE.Matrix4, w: number, h: number): void {
  const one = leaf();
  const put = (x: number, y: number, rx: number, ry: number, turn: number) =>
    add(one.clone(), m.clone().multiply(T(x, y, 0.006)).multiply(new THREE.Matrix4().makeRotationZ(turn)).multiply(new THREE.Matrix4().makeScale(rx, ry, 0.035)));
  for (const t of [0.4, 1.97]) put(0, 0, h * 0.17, h * 0.1, t);
  for (const sx of [-1, 1]) {
    put(sx * w * 0.33, 0, w * 0.17, h * 0.13, 0);
    for (const sy of [-1, 1]) {
      put(sx * w * 0.2, sy * h * 0.24, w * 0.19, h * 0.13, sx * sy * 0.72);
      put(sx * w * 0.07, sy * h * 0.33, h * 0.14, h * 0.07, sx * sy * 1.2);
    }
  }
}

/** Roman capitals as strokes: each a run of points in a box 1 high, the letter's width first. */
const STROKES: Record<string, [number, number[][]]> = {
  A: [0.8, [[0, 0, 0.4, 1, 0.8, 0], [0.16, 0.38, 0.64, 0.38]]],
  C: [0.8, [[0.78, 0.84, 0.6, 0.97, 0.4, 1, 0.16, 0.86, 0.02, 0.5, 0.16, 0.14, 0.4, 0, 0.6, 0.03, 0.78, 0.16]]],
  D: [0.8, [[0.02, 0, 0.02, 1, 0.4, 1, 0.68, 0.84, 0.8, 0.5, 0.68, 0.16, 0.4, 0, 0.02, 0]]],
  E: [0.55, [[0.55, 1, 0, 1, 0, 0, 0.55, 0], [0, 0.52, 0.42, 0.52]]],
  G: [0.85, [[0.78, 0.84, 0.6, 0.97, 0.4, 1, 0.16, 0.86, 0.02, 0.5, 0.16, 0.14, 0.4, 0, 0.78, 0.1, 0.78, 0.46, 0.55, 0.46]]],
  H: [0.75, [[0, 0, 0, 1], [0.75, 0, 0.75, 1], [0, 0.52, 0.75, 0.52]]],
  I: [0.08, [[0.04, 0, 0.04, 1]]],
  L: [0.5, [[0, 1, 0, 0, 0.5, 0]]],
  M: [0.95, [[0, 0, 0.1, 1, 0.475, 0.12, 0.85, 1, 0.95, 0]]],
  N: [0.8, [[0, 0, 0, 1, 0.8, 0, 0.8, 1]]],
  O: [0.9, [[0.45, 1, 0.13, 0.85, 0, 0.5, 0.13, 0.15, 0.45, 0, 0.77, 0.15, 0.9, 0.5, 0.77, 0.85, 0.45, 1]]],
  P: [0.6, [[0, 0, 0, 1, 0.42, 1, 0.6, 0.76, 0.42, 0.5, 0, 0.5]]],
  R: [0.7, [[0, 0, 0, 1, 0.42, 1, 0.6, 0.76, 0.42, 0.52, 0, 0.52], [0.34, 0.52, 0.7, 0]]],
  S: [0.55, [[0.52, 0.86, 0.3, 1, 0.06, 0.8, 0.14, 0.58, 0.44, 0.42, 0.52, 0.2, 0.28, 0, 0.02, 0.14]]],
  T: [0.7, [[0, 1, 0.7, 1], [0.35, 1, 0.35, 0]]],
  V: [0.8, [[0, 1, 0.4, 0, 0.8, 1]]],
  X: [0.75, [[0, 0, 0.75, 1], [0, 1, 0.75, 0]]],
  ".": [0.1, [[0.02, 0.5, 0.1, 0.5]]],
};
/** A line of raised letters facing +z, centred, `h` high (no wider than `max`). */
function letters(text: string, h: number, max: number): THREE.BufferGeometry | null {
  const gap = 0.24;
  const width = [...text].reduce((s, ch) => s + (ch === " " ? 0.35 : (STROKES[ch]?.[0] ?? 0.5) + gap), -gap);
  const k = Math.min(h, max / width);
  const out = new GeoBatch();
  let x = -width / 2;
  for (const ch of text) {
    if (ch === " ") {
      x += 0.35;
      continue;
    }
    const [w, runs] = STROKES[ch] ?? [0.5, []];
    for (const r of runs)
      for (let i = 0; i + 3 < r.length; i += 2) {
        const [ax, ay, bx, by] = [r[i], r[i + 1], r[i + 2], r[i + 3]];
        const len = Math.hypot(bx - ax, by - ay);
        // (upright strokes broader than level ones, as cut letters are)
        const wide = 0.07 + 0.07 * Math.abs((by - ay) / (len || 1));
        out.add(new THREE.BoxGeometry(k * (len + 0.05), k * wide, 0.02), new THREE.Matrix4().makeRotationZ(Math.atan2(by - ay, bx - ax)).setPosition(k * (x + (ax + bx) / 2), k * ((ay + by) / 2 - 0.5), 0));
      }
    x += w + gap;
  }
  return out.empty ? null : out.build(false);
}

// ------------------------------------------------------------ columns in a doorway

/** Columns in an opening through a wall: pairs at the jambs (or four across it) on black pedestals, the entablature
 *  returned over them through the wall, and for an arch its coffered underside from room to room. `f`: the wall of
 *  the room the door is named in, `u` the opening's middle, `half` half its width, `D` the wall's depth; `first`,
 *  `second`: how far in from the jamb the columns stand. */
export function screenOfColumns(
  k: RoomKit,
  f: RunFrame,
  u: number,
  half: number,
  D: number,
  order: "arch" | "beam",
  c: { r: number; first: number; second: number; plinth: number },
  text?: string
): void {
  const { marble, gilt, paint } = k.batch;
  const e = k.room.entablature;
  const eh = e?.height ?? 1.1;
  const shaft = col(k.room.marble ?? "#23282a");
  const black = col("#181716");
  const m = new THREE.Matrix4().makeBasis(f.t, UP, f.n).setPosition(f.o.clone().addScaledVector(f.t, u));
  const place = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z).applyMatrix4(m);
  const capTop = k.H - eh;
  const ph = 0.55;
  // one row in a thin wall, two rows one behind the other in a deep pier
  const rows = D > 0.9 ? [-D / 2 + 0.4, -D / 2 - 0.4] : [-D / 2];
  const across = order === "beam" ? [c.first, c.second + c.first] : [c.first];
  for (const s of [-1, 1]) {
    const x0 = s * (half - 0.02);
    const x1 = s * (half - across[across.length - 1] - c.plinth);
    const deep = (rows[0] - rows[rows.length - 1]) + 2 * c.plinth;
    marble.add(place(new THREE.BoxGeometry(Math.abs(x1 - x0), ph - 0.06, deep), (x0 + x1) / 2, (ph - 0.06) / 2, -D / 2), undefined, black);
    marble.add(place(new THREE.BoxGeometry(Math.abs(x1 - x0) + 0.08, 0.07, deep + 0.08), (x0 + x1) / 2, ph - 0.035, -D / 2), undefined, black);
    marble.add(place(new THREE.BoxGeometry(Math.abs(x1 - x0) + 0.06, 0.1, deep + 0.06), (x0 + x1) / 2, 0.05, -D / 2), undefined, black);
    for (const a of across)
      for (const z of rows)
        columnParts(c.r, ph, capTop, (g) => marble.add(g, undefined, shaft), (g) => gilt.add(g), (g, x, y, zz) => place(g, s * (half - a) + x, y, z + zz), undefined, !k.fine);
  }
  // the floor between them: a panel of white marble, a chain of red lozenges down it
  const lie = (x0: number, x1: number, z0: number, z1: number, y: number, c_: THREE.Color) => marble.add(place(new THREE.BoxGeometry(x1 - x0, 0.004, z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2), undefined, c_);
  if (order === "arch" && D > 0.9) {
    const pw = half - c.first - c.plinth - 0.12;
    const [z0, z1] = [-D + 0.16, -0.16];
    lie(-pw, pw, z0, z1, 0.01, col("#aaa69e"));
    lie(-pw + 0.09, pw - 0.09, z0 + 0.09, z1 - 0.09, 0.0115, col("#7d4a41"));
    lie(-pw + 0.16, pw - 0.16, z0 + 0.16, z1 - 0.16, 0.013, col("#aaa69e"));
    const n = 7;
    const w = (2 * (pw - 0.16)) / n;
    const l = z1 - z0 - 0.32;
    for (let i = 0; i < n; i++) {
      const g = new THREE.CircleGeometry(0.5, 4);
      g.rotateX(-Math.PI / 2);
      g.scale(w, 1, l);
      marble.add(place(g, -pw + 0.16 + w * (i + 0.5), 0.0165, (z0 + z1) / 2), undefined, col("#7d4a41"));
    }
  }
  if (!e) return;
  // the entablature over them: a block of its own, a little proud of the wall on both faces
  const proud = 0.17;
  const inner = half - across[0] - c.r - 0.06;
  const block = (xa: number, xb: number) => {
    const p = (x: number, z: number) => f.o.clone().addScaledVector(f.t, u + x).addScaledVector(f.n, z);
    const zf = proud;
    const zb = -D - proud;
    const len = xb - xa;
    const deep = zf - zb;
    const back = f.n.clone().negate();
    const left = f.t.clone().negate();
    const frieze = order === "beam" ? e.color : undefined;
    entablature(k, { o: p(xa, zf), t: f.t, n: f.n, len }, 0, len, 1, 1, frieze);
    entablature(k, { o: p(xb, zb), t: left, n: back, len }, 0, len, 1, 1, frieze);
    entablature(k, { o: p(xb, zf), t: back, n: f.t, len: deep }, 0, deep, 1, 1, frieze);
    entablature(k, { o: p(xa, zb), t: f.n, n: left, len: deep }, 0, deep, 1, 1, frieze);
    paint.add(place(new THREE.BoxGeometry(len, 0.03, deep), (xa + xb) / 2, capTop + 0.012, -D / 2), undefined, col(e.color).multiplyScalar(0.86));
    // gilt leaves on the frieze over each column, front and back
    if (e.plain) return;
    const fy = capTop + eh * 0.42;
    for (const s of xa < 0 && xb > 0 ? [-1, 1] : [Math.sign(xa + xb)])
      for (const a of across)
        for (const back_ of [false, true]) {
          const fm = m.clone().multiply(T(s * (half - a), fy, back_ ? zb - 0.045 : zf + 0.045));
          if (back_) fm.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
          foliage((g, mm) => gilt.add(g, mm), fm, 0.42, eh * 0.3);
        }
  };
  if (order === "beam") {
    block(-half - 0.12, half + 0.12);
    for (const back of [false, true]) {
      const g = text && letters(text, eh * 0.24, 2 * (half - across[across.length - 1]) - 0.8);
      if (g) gilt.add(g, m.clone().multiply(T(0, capTop + eh * 0.42, back ? -D - proud - 0.045 : proud + 0.045)).multiply(new THREE.Matrix4().makeRotationY(back ? Math.PI : 0)));
    }
    return;
  }
  block(inner, half + 0.12);
  block(-half - 0.12, -inner);
  // the arch from room to room: a band of coffers with a gilt flower in each
  const { half: ah, rise } = screenArch(half);
  const red = col(k.room.coffers?.ground ?? "#6d2f2a");
  marble.add(archSoffit(ah, k.H, rise, -D - 0.02, 0.16).applyMatrix4(m), undefined, red);
  const surf: Surf = (a, b, off) => V(-(ah - off) * Math.cos(a), k.H + (rise - off) * Math.sin(a), b).applyMatrix4(m);
  const n = 11;
  const w = Math.PI / n;
  const stone = col(e.color);
  for (let i = 0; i < n; i++) {
    const rect: [number, number, number, number] = [w * i + 0.05, w * (i + 1) - 0.05, -D * 0.5 - 0.3, -D * 0.5 + 0.3];
    coffer(surf, rect, { depth: 0.05, k: [ah, 1], n: 2, frame: 0.045, stone, panel: red }, (g, cc) => paint.add(g, undefined, cc), (g) => gilt.add(g));
    const at = surf(w * (i + 0.5), -D / 2, 0.05);
    gilt.add(new THREE.SphereGeometry(0.085, 7, 5), T(at.x, at.y, at.z));
  }
  for (const z of [-D + 0.06, 0.06]) {
    const pts = Array.from({ length: 25 }, (_, i) => surf((Math.PI * i) / 24, z, 0.02));
    gilt.add(tube(pts, 0.035, 5));
  }
}
/** The arch over a doorway's columns: half its clear width, and how far it rises. */
export const screenArch = (half: number) => ({ half: half - 0.83, rise: half - 0.73 });

// ------------------------------------------------------------ a barrel vault, coffered

/** One end of a barrel vault above the cornice: an arch open to the next room, or closed with a relief. */
export interface VaultEnd {
  arch: { half: number; rise: number } | null;
  /** The real wall, photographed, lies over the middle of it, out to this share of the vault's half width. */
  skin?: number;
  /** A wall stands under it, with works (no screen of columns): the lamps' tracks are joined before it. */
  wall?: boolean;
}

/** The coffered flanks of a barrel vault, from its cornice to the glass (its edge `tg` radians up), and its two end
 *  walls: a ring of coffers, small ones of gilt leaves between square ones with a star, an archivolt, and inside
 *  it an arch or a tympanum with figures. `figure` models one. */
export function cofferedVault(k: RoomKit, tg: number, ends: [VaultEnd, VaultEnd], figure: (m: THREE.Matrix4, size: number, arms?: boolean) => void): void {
  const { hw, L, H, spec } = k;
  const { paint, gilt, marble } = k.batch;
  const rise = spec.yCeil - spec.coveBase;
  const c = k.room.coffers!;
  const ground = col(c.ground);
  const stone = col(c.stone);
  const panel = col(c.panel);
  const dusk = col("#23221d");
  const onPaint: Add = (g, cc) => k.local(paint, g, undefined, cc);
  const onGilt: Add = (g) => k.local(gilt, g);
  const n = Math.max(1, Math.round(L / 2.25));
  const w = L / n;
  const t0 = 0.05;
  for (const s of [-1, 1]) {
    // a: along the room; b: radians up the vault
    const surf: Surf = (a, b, off) => V(s * (hw - off) * Math.cos(b), H + (rise - off) * Math.sin(b), a);
    k.local(marble, patch(surf, [-L / 2, L / 2, 0, tg], 0, 1, 12), undefined, ground);
    const top = tg - 0.05;
    for (let i = 0; i < n; i++) {
      const inner = coffer(surf, [-L / 2 + w * i + 0.1, -L / 2 + w * (i + 1) - 0.1, t0, top], { depth: 0.26, k: [1, hw], n: 4, frame: 0.185, stone, panel: dusk, shade: stone.clone().multiplyScalar(0.8) }, onPaint, onGilt);
      // the panel within: a dark band, a field
      const ins = (m: number): [number, number, number, number] => [inner[0] + m, inner[1] - m, inner[2] + m / hw, inner[3] - m / hw];
      onPaint(patch(surf, ins(0.19), 0.045, 3, 3), panel);
    }
    // the gilt moulding the glass stands on
    const curb: Surf = (a, b, off) => surf(a, b, off);
    for (const [b0, b1, off] of [[tg - 0.05, tg + 0.012, 0.1], [tg - 0.036, tg - 0.006, 0.15]] as const) {
      onGilt(patch(curb, [-L / 2, L / 2, b0, b1], off, 1, 3));
      for (const g of border(curb, [-L / 2, L / 2, b0, b1], off, [-L / 2, L / 2, b0, b1], 0.02, 1, true)) onGilt(g);
    }
    if (k.fine) {
      // its beads
      const beads = Math.round(L / 0.22);
      const at = (i: number) => surf(-L / 2 + (L * (i + 0.5)) / beads, tg - 0.021, 0.16);
      for (let i = 0; i < beads; i++) {
        const p = at(i);
        k.local(gilt, new THREE.SphereGeometry(0.045, 5, 4), T(p.x, p.y, p.z));
      }
    }
  }
  // the lamps' two tracks, hung under the glass
  const dark = col("#1d1c1b");
  const { x: tx, y: ty } = vaultTrack(hw, H, rise);
  for (const s of [-1, 1]) {
    k.local(paint, new THREE.BoxGeometry(0.035, 0.035, L - 0.5), T(s * tx, ty + 0.03, 0), dark);
    const roof = H + rise * Math.sqrt(1 - (tx / hw) ** 2);
    for (let i = 0; i <= n; i++) k.local(paint, new THREE.BoxGeometry(0.012, roof - ty, 0.012), T(s * tx, (roof + ty) / 2, (L / 2 - 0.4) * ((2 * i) / n - 1)), dark);
  }
  ends.forEach((end, i) => {
    const z = i ? L / 2 : -L / 2;
    const dir = i ? -1 : 1;
    // (as far from the end wall as the two tracks are from theirs: its works' lamps hang there)
    if (end.wall) k.local(paint, new THREE.BoxGeometry(2 * tx, 0.035, 0.035), T(0, ty + 0.03, z + dir * (hw - tx)), dark);
    // a: radians over the arch, b: metres from its middle (across; its height follows the vault's own rise)
    const ky = rise / hw;
    const surf: Surf = (a, b, off) => V(-dir * b * Math.cos(a), H + b * ky * Math.sin(a), z + dir * off);
    const ring = (r0: number, r1: number, off: number) => patch(surf, [0, Math.PI, r0, r1], off, 36, 1);
    const arch = end.arch;
    // the ground, down to the arch's edge
    if (arch) {
      const shape = new THREE.Shape();
      shape.moveTo(-hw, H);
      for (let j = 1; j <= 40; j++) shape.lineTo(-hw * Math.cos((Math.PI * j) / 40), H + rise * Math.sin((Math.PI * j) / 40));
      shape.lineTo(arch.half, H);
      for (let j = 1; j <= 32; j++) shape.lineTo(arch.half * Math.cos((Math.PI * j) / 32), H + arch.rise * Math.sin((Math.PI * j) / 32));
      shape.closePath();
      k.local(marble, new THREE.ShapeGeometry(shape, 1), i ? new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, z) : T(0, 0, z), ground);
    } else k.local(marble, ring(0.01, hw, 0), undefined, ground);
    // the vault's own gilt arch against the wall
    k.local(gilt, ring(hw - 0.24, hw - 0.02, 0.1));
    k.local(gilt, tube(Array.from({ length: 33 }, (_, j) => surf((Math.PI * j) / 32, hw - 0.25, 0.08)), 0.05, 5));
    // eleven coffers, narrow ones of leaves and square ones with a star
    const r0 = hw * 0.69;
    const r1 = hw * 0.925;
    const wide = 1;
    const slim = 0.62;
    const total = 6 * slim + 5 * wide + 12 * 0.14;
    let a = (Math.PI * 0.14) / total;
    for (let j = 0; j < 11; j++) {
      const share = j % 2 ? wide : slim;
      const a1 = a + (Math.PI * share) / total;
      const mid = (a + a1) / 2;
      const rm = (r0 + r1) / 2;
      coffer(surf, [a, a1, r0, r1], { depth: 0.1, k: [rm, 1], n: 3, frame: 0.055, stone, panel: panel.clone().lerp(stone, 0.4) }, onPaint, onGilt);
      if (j % 2) star(surf, mid, rm, [rm, 1], 0.5, onGilt);
      else {
        const p = surf(mid, rm, 0.03);
        const turn = dir > 0 ? Math.PI / 2 - mid : mid - Math.PI / 2;
        foliage((g, m) => k.local(gilt, g, m), new THREE.Matrix4().makeRotationY(i ? Math.PI : 0).multiply(new THREE.Matrix4().makeRotationZ(dir > 0 ? turn : -turn)).setPosition(p), 0.34, 0.7);
      }
      a = a1 + (Math.PI * 0.14) / total;
    }
    if (end.skin) return;
    // the archivolt: bands of stone, a rope of gilt
    const inner = arch ? arch.half + 0.02 : hw * 0.6;
    const outer = hw * 0.665;
    const step = (outer - inner) / 3;
    k.local(paint, ring(inner, outer, 0.05), undefined, stone);
    k.local(paint, ring(outer - step, outer, 0.1), undefined, stone);
    const ropes: [number, number, number][] = [[outer - step * 0.4, 0.1, 0.05], [outer - step * 1.1, 0.08, 0.07], [inner + step * 0.55, 0.06, 0.055]];
    for (const [r, off, rad] of ropes) k.local(gilt, tube(Array.from({ length: 33 }, (_, j) => surf((Math.PI * j) / 32, r, off)), rad, 5));
    if (arch) return;
    // a ring of rosettes, a gilt arch, the relief
    k.local(paint, ring(hw * 0.41, hw * 0.6, 0.03), undefined, stone);
    for (let j = 0; j < 11; j++) {
      const am = (Math.PI * (j + 0.5)) / 11;
      const rm = hw * 0.505;
      if (j % 2) k.local(marble, patch(surf, [am - 0.1, am + 0.1, rm - 0.13, rm + 0.13], 0.04, 2, 1), undefined, ground.clone().lerp(stone, 0.35));
      const p = surf(am, rm, 0.05);
      k.local(paint, new THREE.SphereGeometry(1, 8, 5), new THREE.Matrix4().makeScale(0.1, 0.1, 0.035).setPosition(p), stone);
    }
    const rt = hw * 0.36;
    k.local(gilt, ring(rt, hw * 0.41, 0.07));
    k.local(paint, ring(0.01, rt, 0.02), undefined, col("#e2d6b8"));
    for (const [x, y, size] of [[-0.42, 0.3, 0.78], [0.42, 0.3, 0.78], [0, 0.34, 0.9], [-0.95, 0.24, 0.55], [0.95, 0.24, 0.55]] as const) {
      figure(new THREE.Matrix4().makeRotationY(i ? Math.PI : 0).multiply(T(x * (rt / 1.55), 0, 0)).setPosition(dir * x * (rt / 1.55), H + 0.08 + y * rt * 0.75, z + dir * 0.06), size * rt * 0.55);
    }
  });
}

/** Lamps' rails hung over a room on wires: a rectangle `inset` from its walls, `y` over the cornice. */
export function hungTrack(k: RoomKit, inset: number, y: number): void {
  const { hw, L, H, spec } = k;
  const dark = col("#232221");
  const x = hw - inset;
  const z = L / 2 - inset;
  const h = H + y + 0.03;
  const bar = (w: number, d: number, bx: number, bz: number) => k.local(k.batch.paint, new THREE.BoxGeometry(w, 0.045, d), T(bx, h, bz), dark);
  for (const s of [-1, 1]) {
    bar(0.045, 2 * z, s * x, 0);
    bar(2 * x, 0.045, 0, s * z);
  }
  const top = spec.yCeil - 0.02;
  const n = Math.max(1, Math.round((2 * z) / 4));
  if (top > h + 0.2) for (const s of [-1, 1]) for (let i = 0; i <= n; i++) k.local(k.batch.paint, new THREE.BoxGeometry(0.008, top - h, 0.008), T(s * x * 0.94, (top + h) / 2, z * 0.94 * ((2 * i) / n - 1)), dark);
}

/** Where the lamps' tracks hang under a coffered vault's glass: how far either side of its middle, how high. */
export const vaultTrack = (hw: number, H: number, rise: number) => ({ x: hw * 0.34, y: H + rise * Math.sqrt(1 - 0.34 ** 2) - 0.42 });

// ------------------------------------------------------------ coves

/** A cove's run in the room's own frame: from a to b along the foot of the wall, n into the room. */
export interface CoveRunLike {
  a: THREE.Vector3;
  b: THREE.Vector3;
  n: THREE.Vector3;
}

/** Coves cut by lunettes, on all four sides: each bay's own geometry in the painted batch, a gilt rib between bays
 *  and along each groin. */
export function lunetteCoves(k: RoomKit, runs: CoveRunLike[], every: number): LunetteShape {
  const { spec } = k;
  const { art, gilt } = k.batch;
  const r = spec.coveR;
  const rise = spec.yCeil - spec.coveBase;
  let shape = lunetteShape(r, rise, every);
  for (const q of runs) {
    const len = q.a.distanceTo(q.b);
    const dir = q.b.clone().sub(q.a).normalize();
    const n = Math.max(1, Math.round((len - 2 * r) / every));
    const w = (len - 2 * r) / n;
    const c = lunetteShape(r, rise, w);
    shape = c;
    const at = (s0: number, sgn = 1) => (s: number, d: number, y: number) => q.a.clone().addScaledVector(dir, s0 + sgn * s).addScaledVector(q.n, d).setY(spec.coveBase + y);
    for (let i = 0; i < n; i++) {
      const p = at(r + w * (i + 0.5));
      for (const g of lunetteBay(c, p)) k.local(art, g);
      if (!k.fine) continue;
      // the groin's gilt rib, and the arch round the lunette
      const N = 22;
      const pts: THREE.Vector3[] = [];
      const front: THREE.Vector3[] = [];
      for (let j = 0; j <= N; j++) {
        const s = -c.rho * Math.cos((Math.PI * j) / N);
        const d = groin(c, s);
        const y = rise * Math.sqrt(Math.max(0, 1 - (1 - d / r) ** 2));
        pts.push(p(s, d + 0.03, y - 0.03));
        front.push(p(s * 0.86, 0.05, c.hl * 0.86 * Math.sin((Math.PI * j) / N)));
      }
      k.local(gilt, tube(pts, 0.05, 5));
      k.local(gilt, tube(front, 0.04, 5));
    }
    for (const [s0, sgn] of [[0, 1], [len, -1]] as const) k.local(art, coveCorner(r, rise, at(s0, sgn)));
    // the ribs between the bays, standing out from the cove
    for (let i = 0; i <= n; i++) {
      const s = r + w * i;
      const surf: Surf = (a, b, off) => {
        const th = b * (Math.PI / 2);
        return at(s)(a, r - (r - off) * Math.cos(th), (rise - off) * Math.sin(th));
      };
      k.local(gilt, patch(surf, [-0.15, 0.15, 0.16, 1], 0.05, 1, 10));
      for (const x of [-0.15, 0.15]) k.local(gilt, patch((a, b, off) => surf(x + Math.sign(x) * off, a, b), [0.16, 1, 0, 0.05], 0, 10, 1));
      if (!k.fine) continue;
      for (let j = 0; j < 13; j++) {
        const p = surf(0, 0.2 + (0.76 * j) / 12, 0.06);
        k.local(gilt, new THREE.SphereGeometry(0.065, 6, 4), T(p.x, p.y, p.z));
      }
    }
  }
  return shape;
}

/** Coves between plain ribs: a deep panel in every bay, framed in lines (the National Gallery's Central Hall). */
export function ribbedCoves(k: RoomKit, runs: CoveRunLike[], every: number, rib: THREE.Color, ground: THREE.Color): void {
  const { spec } = k;
  const { paint, gilt } = k.batch;
  const r = spec.coveR;
  const rise = spec.yCeil - spec.coveBase;
  const arc = (Math.PI / 2) * Math.hypot(r, rise) * 0.72;
  for (const q of runs) {
    const len = q.a.distanceTo(q.b);
    const dir = q.b.clone().sub(q.a).normalize();
    const surf: Surf = (a, b, off) => {
      const th = b * (Math.PI / 2);
      const nd = rise * Math.cos(th);
      const ny = -r * Math.sin(th);
      const l = Math.hypot(nd, ny) || 1;
      return q.a.clone().addScaledVector(dir, a).addScaledVector(q.n, r - r * Math.cos(th) + (off * nd) / l).setY(spec.coveBase + rise * Math.sin(th) + (off * ny) / l);
    };
    const n = Math.max(1, Math.round((len - 2 * r) / every));
    const w = (len - 2 * r) / n;
    k.local(paint, patch(surf, [r, len - r, 0, 1], -0.01, 1, 14), undefined, rib.clone().multiplyScalar(0.75));
    for (let i = 0; i < n; i++) {
      const s = r + w * i;
      const inner = coffer(surf, [s + 0.02, s + w - 0.02, 0.05, 0.97], { depth: 0.15, k: [1, arc], n: 8, frame: 0.09, stone: rib, panel: ground, shade: rib.clone().multiplyScalar(0.6) }, (g, c) => k.local(paint, g, undefined, c), (g) => k.local(paint, g, undefined, rib.clone().multiplyScalar(0.7)));
      const m = 0.12;
      const line = (a0: number, a1: number, b0: number, b1: number) => k.local(gilt, patch(surf, [a0, a1, b0, b1], 0.035, 1, 8));
      const [a0, a1, b0, b1] = [inner[0] + m, inner[1] - m, inner[2] + m / arc, inner[3] - m / arc];
      line(a0, a0 + 0.02, b0, b1);
      line(a1 - 0.02, a1, b0, b1);
      line(a0, a1, b0, b0 + 0.02 / arc);
      line(a0, a1, b1 - 0.02 / arc, b1);
    }
    // the corners: each half runs up to where the two coves meet, lines following its edge, a gilt rib along it
    for (const [s0, sgn] of [[0, 1], [len, -1]] as const) {
      const from = q.a.clone().addScaledVector(dir, s0);
      // a: 0 by the groin .. 1 by the first rib; b: radians up, as a share of the quarter turn
      const wedge: Surf = (a, b, off) => {
        const p = surf(0, b, off);
        const d = r - r * Math.cos(b * (Math.PI / 2));
        return p.sub(q.a).add(from).addScaledVector(dir, sgn * (d + (r - d) * a));
      };
      const lay = (a0: number, a1: number, b0: number, b1: number, off: number, batch: GeoBatch, c?: THREE.Color) => {
        const g = patch(wedge, [a0, a1, b0, b1], off, 1, 12);
        k.local(batch, g, undefined, c);
      };
      lay(0, 1, 0, 1, 0, paint, ground);
      lay(0.9, 1, 0.03, 0.97, 0.05, paint, rib);
      lay(0, 0.09, 0.03, 0.97, 0.05, paint, rib);
      lay(0.14, 0.17, 0.06, 0.93, 0.02, gilt);
      lay(0.8, 0.83, 0.06, 0.93, 0.02, gilt);
      lay(0.3, 0.32, 0.1, 0.88, 0.02, paint, rib);
      lay(0.64, 0.66, 0.1, 0.88, 0.02, paint, rib);
    }
  }
}

// ------------------------------------------------------------ a lantern over the skylight

/** The skylight raised on walls of windows, white arches across it every so often, a gabled roof of glass. */
export function lantern(k: RoomKit): void {
  const { spec } = k;
  const { glass, ceiling } = k.batch;
  const la = k.room.lantern!;
  const wx = spec.wellX;
  const [z0, z1] = [spec.wellZ0, spec.wellZ1];
  const zm = (z0 + z1) / 2;
  const len = z1 - z0;
  const y0 = spec.yCeil;
  const y1 = y0 + la.height;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => k.local(ceiling, new THREE.BoxGeometry(w, h, d), T(x, y, z));
  const pane = (o: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3) => k.local(glass, new GeoBatch().quad(o, u, v).build(false).setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)));
  const sill = 0.62;
  const head = 0.26;
  // the foot: a moulded kerb, standing out into the well
  for (const s of [-1, 1]) {
    box(0.34, 0.2, len + 0.46, s * (wx + 0.06), y0 - 0.06, zm);
    box(0.16, 0.12, len, s * (wx - 0.1), y0 + 0.1, zm);
    box(2 * wx, 0.2, 0.34, 0, y0 - 0.06, s < 0 ? z0 - 0.06 : z1 + 0.06);
    box(2 * wx, 0.12, 0.16, 0, y0 + 0.1, s < 0 ? z0 + 0.1 : z1 - 0.1);
  }
  // each wall: a band, windows between posts, a head
  const wall = (o: THREE.Vector3, t: THREE.Vector3, n: THREE.Vector3, l: number) => {
    const m = new THREE.Matrix4().makeBasis(t, UP, n).setPosition(o);
    const put = (w: number, h: number, d: number, x: number, y: number, z: number) => k.local(ceiling, new THREE.BoxGeometry(w, h, d), m.clone().multiply(T(x, y, z)));
    put(l, sill, 0.06, l / 2, sill / 2, -0.03);
    put(l, 0.07, 0.16, l / 2, sill, 0.03);
    put(l, head, 0.06, l / 2, la.height - head / 2, -0.03);
    put(l, 0.1, 0.2, l / 2, la.height - 0.05, 0.05);
    const count = Math.max(2, Math.round(l / 1.15));
    const w = l / count;
    const wh = la.height - sill - head;
    for (let i = 0; i <= count; i++) put(i % 3 ? 0.2 : 0.34, wh, i % 3 ? 0.08 : 0.14, Math.min(l - 0.08, Math.max(0.08, w * i)), sill + wh / 2, 0);
    for (let i = 0; i < count; i++) {
      put(0.035, wh, 0.05, w * (i + 0.5), sill + wh / 2, -0.03);
      const a = o.clone().addScaledVector(t, w * i).addScaledVector(n, -0.04).setY(o.y + sill);
      pane(a, t.clone().multiplyScalar(w), V(0, wh, 0));
    }
  };
  wall(V(-wx, y0, z1), V(0, 0, -1), V(1, 0, 0), len);
  wall(V(wx, y0, z0), V(0, 0, 1), V(-1, 0, 0), len);
  wall(V(-wx, y0, z0), V(1, 0, 0), V(0, 0, 1), 2 * wx);
  wall(V(wx, y0, z1), V(-1, 0, 0), V(0, 0, -1), 2 * wx);
  // the roof: two slopes to a ridge down the room (or flat), rafters across it
  const ridge = la.flat ? 0 : wx * 0.42;
  const bays = Math.max(1, Math.round(len / 1.5));
  const step = len / bays;
  for (let i = 0; i < bays; i++) {
    const za = z0 + step * i;
    pane(V(-wx, y1, za), V(wx, ridge, 0), V(0, 0, step));
    pane(V(0, y1 + ridge, za), V(wx, -ridge, 0), V(0, 0, step));
  }
  const slope = Math.atan2(ridge, wx);
  const run = Math.hypot(wx, ridge);
  for (let i = 0; i <= bays; i++)
    for (const s of [-1, 1]) k.local(ceiling, new THREE.BoxGeometry(run, 0.13, 0.09), new THREE.Matrix4().makeRotationZ(-s * slope).setPosition((s * wx) / 2, y1 + ridge / 2 - 0.05, z0 + step * i));
  for (const f of [0.5]) for (const s of [-1, 1]) box(0.07, 0.09, len, s * wx * f, y1 + ridge * (1 - f) - 0.05, zm);
  box(0.2, 0.18, len, 0, y1 + ridge - 0.08, zm);
  // the gables, a roundel in each
  if (ridge > 0)
    for (const s of [-1, 1]) {
      const g = new THREE.Shape([new THREE.Vector2(-wx, 0), new THREE.Vector2(wx, 0), new THREE.Vector2(0, ridge)]);
      k.local(ceiling, new THREE.ShapeGeometry(g), new THREE.Matrix4().makeRotationY(s < 0 ? 0 : Math.PI).setPosition(0, y1, s < 0 ? z0 : z1));
      k.local(ceiling, new THREE.TorusGeometry(ridge * 0.28, 0.05, 6, 24), T(0, y1 + ridge * 0.4, s < 0 ? z0 + 0.03 : z1 - 0.03));
    }
  // white arches across
  if (!la.arches) return;
  const m = Math.max(1, Math.round(len / la.arches));
  const ah = wx - 0.12;
  const spring = y0 + 0.35;
  const crown = y1 + ridge * 0.35 - spring;
  for (let i = 1; i < m; i++) {
    const z = z0 + (len * i) / m;
    const face = new THREE.Shape();
    face.moveTo(-wx, spring);
    face.lineTo(-wx, y1);
    face.lineTo(0, y1 + ridge);
    face.lineTo(wx, y1);
    face.lineTo(wx, spring);
    for (let j = 0; j <= 28; j++) face.lineTo(ah * Math.cos((Math.PI * j) / 28), spring + crown * Math.sin((Math.PI * j) / 28));
    face.closePath();
    const d = 0.24;
    k.local(ceiling, new THREE.ShapeGeometry(face, 1), T(0, 0, z + d));
    k.local(ceiling, new THREE.ShapeGeometry(face, 1), new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, z - d));
    k.local(ceiling, archSoffit(ah, spring, crown, z - d, z + d));
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 25 }, (_, j) => V((ah + 0.1) * Math.cos((Math.PI * j) / 24), spring + (crown + 0.1) * Math.sin((Math.PI * j) / 24), z + s * d));
      k.local(ceiling, tube(pts, 0.045, 5));
    }
  }
}

// ------------------------------------------------------------ a vault lit from its flanks

/** A shallow white vault lit from its flanks: panelled haunches, skylights either side of a solid crown with round
 *  grilles, a rib of garlands across it at each bay line. */
export function flankLitVault(k: RoomKit): void {
  const { hw, H, L, spec } = k;
  const { paint, glass, trim, ceiling } = k.batch;
  const rise = spec.yCeil - spec.coveBase;
  // (the plaster is the ceiling's own, which glows a little; only the grilles are painted)
  const white = col("#ffffff");
  const n = Math.max(1, Math.round(L / k.room.flankLights!.every));
  const w = L / n;
  // a: along the room, b: radians round the vault from its west springing (0..π)
  const surf: Surf = (a, b, off) => V(-(hw - off) * Math.cos(b), H + (rise - off) * Math.sin(b), a);
  const at = (x: number) => Math.acos(x / hw);
  const [g0, g1] = [at(hw * 0.66), at(hw * 0.2)];
  const add: Add = (g) => k.local(ceiling, g);
  const deep = 0.32;
  for (let i = 0; i < n; i++) {
    const za = -L / 2 + w * i;
    const zb = za + w;
    for (const s of [0, 1]) {
      const b = (t: number) => (s ? Math.PI - t : t);
      const side: Surf = (a, t, off) => surf(a, b(t), off);
      add(patch(side, [za, zb, 0, g0], 0, 1, 8), white);
      // the haunch: two panels, one above the other
      for (const [t0, t1] of [[0.1, g0 * 0.54], [g0 * 0.56, g0 - 0.03]]) coffer(side, [za + 0.32, zb - 0.32, t0, t1], { depth: 0.05, k: [1, hw], n: 3, frame: 0.1, stone: white, panel: white }, add, (g) => add(g));
      // the skylight, set up in its opening between deep sides
      const pane = (za + zb) / 2;
      const half = w / 2 - 0.34;
      k.local(glass, patch(side, [pane - half, pane + half, g0, g1], -deep, 1, 6, (u, v) => [u, v]));
      for (const g of border(side, [pane - half, pane + half, g0, g1], 0.03, [pane - half, pane + half, g0, g1], -deep, 6)) add(g, white);
      for (const g of border(side, [pane - half - 0.12, pane + half + 0.12, g0 - 0.02, g1 + 0.02], 0.05, [pane - half, pane + half, g0, g1], 0.05, 6)) add(g, white);
      for (const z of [za, zb]) add(patch(side, [Math.min(z, z === za ? za + 0.34 : zb - 0.34), Math.max(z, z === za ? za + 0.34 : zb - 0.34), g0, g1], 0, 1, 6), white);
    }
    // the crown between them, two round grilles in it
    add(patch(surf, [za, zb, g1, Math.PI - g1], 0, 1, 4), white);
    for (const z of [za + w * 0.32, za + w * 0.68]) {
      const p = surf(z, Math.PI / 2, 0.02);
      const lie = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(p);
      k.local(paint, new THREE.CircleGeometry(0.2, 20), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(p), col("#6a655f"));
      k.local(ceiling, new THREE.TorusGeometry(0.24, 0.04, 6, 24), lie);
    }
  }
  // the ribs: a flat band, a garland along it
  for (let i = 0; i <= n; i++) {
    const z = Math.min(L / 2 - 0.16, Math.max(-L / 2 + 0.16, -L / 2 + w * i));
    add(patch(surf, [z - 0.17, z + 0.17, 0, Math.PI], 0.09, 1, 28), white);
    for (const s of [-1, 1]) add(patch((a, b, off) => surf(z + s * (0.17 + off), a, b), [0, Math.PI, 0, 0.09], 0, 28, 1), white);
    if (!k.fine) continue;
    const arc = Math.PI * Math.hypot(hw, rise) * 0.72;
    // (leaves lying along it, turned to either side by turns)
    const count = Math.round(arc / 0.19);
    const one = leaf();
    for (let j = 1; j < count; j++) {
      const b = (Math.PI * j) / count;
      const p = surf(z, b, 0.09);
      const out = surf(z, b, 0.19).sub(p).normalize();
      const along = surf(z, b + 0.01, 0.09).sub(p).normalize();
      const side = new THREE.Vector3().crossVectors(out, along);
      for (const e of [-1, 1]) {
        const dir = along.clone().multiplyScalar(0.8).addScaledVector(side, e * 0.6);
        const m = new THREE.Matrix4().makeBasis(dir, new THREE.Vector3().crossVectors(out, dir), out).setPosition(p.clone().addScaledVector(side, e * 0.055));
        k.local(ceiling, one.clone(), m.multiply(new THREE.Matrix4().makeScale(0.125, 0.052, 0.06)));
      }
    }
  }
  // the end walls: a round-headed field with a line round it and a cartouche
  for (const s of [-1, 1]) {
    const z = (s * L) / 2;
    const end: Surf = (a, b, off) => V(s * b * hw * Math.cos(a), H + b * rise * Math.sin(a), z - s * off);
    add(patch(end, [0, Math.PI, 0.002, 1], 0, 32, 1), white);
    k.local(trim, tube(Array.from({ length: 33 }, (_, j) => end(0.12 + ((Math.PI - 0.24) * j) / 32, 0.84, 0.02)), 0.04, 5));
    k.local(ceiling, new THREE.TorusGeometry(0.34, 0.07, 6, 24), new THREE.Matrix4().makeScale(1, 1.2, 1).setPosition(0, H + rise * 0.48, z - s * 0.05));
    k.local(ceiling, new THREE.SphereGeometry(0.3, 12, 8), new THREE.Matrix4().makeScale(1, 1.2, 0.3).setPosition(0, H + rise * 0.48, z - s * 0.03));
    if (k.fine)
      for (const e of [-1, 1])
        for (let j = 0; j < 7; j++) {
          const t = j / 6;
          k.local(ceiling, new THREE.SphereGeometry(0.085 - 0.03 * t, 6, 4), T(e * (0.5 + 1.1 * t), H + rise * 0.48 + 0.3 - 0.75 * t * (1.3 - t), z - s * 0.05));
        }
  }
}

// ------------------------------------------------------------ the dome

/** A dome's painted under-layer (a photograph of the real one lies over it) and its gilt ribs. Returns its parts for
 *  the photograph to be laid on. */
export function dome(k: RoomKit, corner: number, halfWidth: number, fine: number) {
  const shape = domeShape(k.H, halfWidth, corner);
  const parts = domeParts(shape, fine);
  const { paint, glass, gilt } = k.batch;
  // (coarser than the photograph's own grid, and just behind it)
  for (const p of domeParts(shape, 0.45)) {
    if (p.glass) {
      const n = p.rows.length - 1;
      const m = p.rows[0].length - 1;
      k.local(glass, domeMesh(p, -0.06, (i, j) => [(i / m) * 4, j / n]));
    } else k.local(paint, domeMesh(p, -0.03), undefined, col(p.color));
  }
  const [rg, hg] = shape.rings[shape.rings.length - 1];
  const f = shape.crown - hg;
  const R = (rg * rg + f * f) / (2 * f);
  const up = (r: number) => shape.crown - R + Math.sqrt(Math.max(0, R * R - r * r));
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    const pts = Array.from({ length: 13 }, (_, j) => {
      const r = rg - 0.06 - ((rg - 0.95) * j) / 12;
      return V(r * Math.sin(a), up(r) - 0.07, -r * Math.cos(a));
    });
    k.local(gilt, tube(pts, 0.085, 6));
  }
  k.local(gilt, new THREE.TorusGeometry(0.9, 0.1, 6, 32), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, up(0.9) - 0.06, 0));
  k.local(gilt, new THREE.TorusGeometry(rg - 0.02, 0.07, 6, 72), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, hg + 0.04, 0));
  return parts;
}

/** Iron gratings in the floor: a frame, a lattice of bars. */
export function grating(k: RoomKit, x: number, z: number, w: number, l: number): void {
  const { paint } = k.batch;
  const iron = col("#3a3b3c");
  const dark = col("#141414");
  const box = (bw: number, bd: number, bx: number, bz: number, y: number, c: THREE.Color) => k.local(paint, new THREE.BoxGeometry(bw, 0.006, bd), T(bx, y, bz), c);
  box(w, l, x, z, 0.002, dark);
  for (const s of [-1, 1]) {
    box(0.06, l, x + s * (w / 2 - 0.03), z, 0.005, iron);
    box(w, 0.06, x, z + s * (l / 2 - 0.03), 0.005, iron);
  }
  const nx = Math.round(w / 0.1);
  const nz = Math.round(l / 0.1);
  for (let i = 1; i < nx; i++) box(0.028, l, x - w / 2 + (w * i) / nx, z, 0.004, iron);
  for (let i = 1; i < nz; i++) box(w, 0.028, x, z - l / 2 + (l * i) / nz, 0.0045, iron);
}

// ------------------------------------------------------------ a screen of marble round a wall's doors

/** A screen of marble across a wall, round its doors (the National Gallery's Central Hall): a pilaster at each of
 *  `at` (metres along the wall), a pale arch between each two over what opens there, letters over all. `holes`: the
 *  doors' own openings [from, to, height]. */
export function marbleScreen(k: RoomKit, f: RunFrame, at: number[], holes: [number, number, number][], o: { marble: string; pale: string; text?: string }): void {
  const { marble, paint, gilt } = k.batch;
  const m = new THREE.Matrix4().makeBasis(f.t, UP, f.n).setPosition(f.o);
  const put = (b: GeoBatch, g: THREE.BufferGeometry, x: number, y: number, z: number, c?: THREE.Color) => b.add(g.translate(x, y, z).applyMatrix4(m), undefined, c);
  const box = (b: GeoBatch, w: number, h: number, d: number, x: number, y: number, z: number, c?: THREE.Color) => put(b, new THREE.BoxGeometry(w, h, d), x, y, z, c);
  const red = col(o.marble);
  const pale = col(o.pale);
  const us = [...at].sort((a, b) => a - b);
  const [u0, u1] = [us[0], us[us.length - 1]];
  const mid = (u0 + u1) / 2;
  const top = k.H - (k.room.entablature?.height ?? 0.9);
  const capY = top - 1.05;
  // the pale ground, its doors cut out of it
  const ground = new THREE.Shape([new THREE.Vector2(u0, 0), new THREE.Vector2(u1, 0), new THREE.Vector2(u1, top), new THREE.Vector2(u0, top)]);
  for (const [a, b, h] of holes) {
    const hole = new THREE.Path([new THREE.Vector2(a, 0.001), new THREE.Vector2(a, h), new THREE.Vector2(b, h), new THREE.Vector2(b, 0.001)]);
    ground.holes.push(hole);
  }
  put(marble, new THREE.ShapeGeometry(ground, 1), 0, 0, 0.07, pale);
  for (const [a, b, h] of holes) {
    const c = (a + b) / 2;
    const r = (b - a) / 2 + 0.16;
    const spring = Math.max(h + 0.12, capY - r - 0.42);
    // over each: a round head with a gilt head in a roundel, its mouldings, a pier either side
    const head = new THREE.Shape();
    head.absarc(0, 0, r, 0, Math.PI, false);
    put(marble, new THREE.ShapeGeometry(head, 20), c, spring, 0.075, pale.clone().multiplyScalar(0.8));
    const arc = (rad: number, z: number) => Array.from({ length: 21 }, (_, i) => V(rad * Math.cos((Math.PI * i) / 20), rad * Math.sin((Math.PI * i) / 20), z));
    put(marble, tube(arc(r + 0.09, 0), 0.085, 6), c, spring, 0.09, pale);
    put(gilt, tube(arc(r - 0.03, 0), 0.022, 5), c, spring, 0.1);
    put(gilt, new THREE.TorusGeometry(0.27, 0.035, 6, 24), c, spring + r * 0.44, 0.09);
    // (a head in profile: skull, face, neck and shoulder)
    for (const [x, y, rx, ry, rz] of [[0.02, 0.06, 0.085, 0.1, 0.05], [-0.05, 0.02, 0.05, 0.075, 0.045], [0.01, -0.07, 0.05, 0.07, 0.035], [0.02, -0.15, 0.13, 0.06, 0.035]] as const) {
      const g = new THREE.SphereGeometry(1, 9, 6);
      g.scale(rx, ry, rz);
      put(gilt, g, c + x, spring + r * 0.44 + y, 0.08);
    }
    box(marble, b - a + 0.5, 0.14, 0.16, c, spring - 0.06, 0.1, pale);
    for (const s of [-1, 1]) box(marble, 0.2, spring - 0.12, 0.12, c + s * (r + 0.06), (spring - 0.12) / 2, 0.09, pale);
    // a gilt spray in each spandrel
    for (const s of [-1, 1]) foliage((g, mm) => gilt.add(g, mm), m.clone().multiply(T(c + s * (r + 0.06), spring + r * 0.95, 0.08)), 0.5, 0.42);
  }
  // the pilasters, their gilt capitals
  for (const u of us) {
    box(marble, 0.62, 0.52, 0.27, u, 0.26, 0.135, pale);
    box(marble, 0.42, capY - 0.6, 0.18, u, 0.56 + (capY - 0.6) / 2, 0.11, red);
    box(marble, 0.52, 0.12, 0.24, u, 0.58, 0.12, pale);
    const cap = new THREE.CylinderGeometry(0.34, 0.27, 0.5, 4, 1);
    cap.rotateY(Math.PI / 4);
    cap.scale(1, 1, 0.55);
    put(marble, cap, u, capY + 0.23, 0.13, pale);
    for (const s of [-1, 0, 1]) foliage((g, mm) => gilt.add(g, mm), m.clone().multiply(T(u + s * 0.15, capY + 0.2, 0.25)), 0.22, 0.5);
    box(marble, 0.6, 0.07, 0.34, u, capY + 0.5, 0.15, pale);
  }
  // a band of gilt scrolls between them, and the letters on red marble
  for (let i = 0; i + 1 < us.length; i++) {
    const w = us[i + 1] - us[i] - 0.7;
    const n = Math.max(1, Math.round(w / 0.55));
    for (let j = 0; j < n; j++) foliage((g, mm) => gilt.add(g, mm), m.clone().multiply(T(us[i] + 0.35 + (w * (j + 0.5)) / n, capY + 0.26, 0.08)), 0.5, 0.34);
  }
  box(marble, u1 - u0 + 0.7, 0.42, 0.26, mid, top - 0.27, 0.13, red);
  box(paint, u1 - u0 + 0.86, 0.09, 0.34, mid, top - 0.02, 0.17, pale);
  box(paint, u1 - u0 + 0.78, 0.05, 0.3, mid, top - 0.5, 0.15, pale);
  const g = o.text ? letters(o.text, 0.21, u1 - u0 + 0.3) : null;
  if (g) put(gilt, g, mid, top - 0.27, 0.268);
}
