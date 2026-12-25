// Procedural CanvasTextures — plaster, damask, wood grain, concrete, laylight
// glass and museum placards. Generated at runtime so the gallery needs no
// texture assets. Every surface texture tiles seamlessly in both directions
// (all noise is periodic, every shape is drawn with wrap copies).
//
// The drawing is deferred. A texture wraps its full-size canvas at once,
// filled flat with the map's mean colour, so materials and programs are final
// from the first frame; the per-pixel loops (~30 ms per map) then run in idle
// time, in slices of a few ms, and the textures re-upload in place. The first
// gallery mount therefore never waits on them: neither its first frame nor
// the painting fetches its effects start.

import * as THREE from "three";
import { coveShare, groin, type LunetteShape } from "./plan-ornament";

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d", { willReadFrequently: true })! };
}

// Deterministic PRNG so textures are stable between mounts.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/** Periodic 2D value noise: a lattice of `cells` × `cells` that wraps. */
function periodicNoise(seed: number, cellsX: number, cellsY = cellsX) {
  const r = rng(seed);
  const lat = new Float32Array(cellsX * cellsY);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  return (u: number, v: number) => {
    // u, v in [0, 1) — wraps
    const x = u * cellsX;
    const y = v * cellsY;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    let fx = x - x0;
    let fy = y - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % cellsX) + cellsX) % cellsX;
    const ya = ((y0 % cellsY) + cellsY) % cellsY;
    const xb = (xa + 1) % cellsX;
    const yb = (ya + 1) % cellsY;
    const a = lat[ya * cellsX + xa];
    const b = lat[ya * cellsX + xb];
    const c = lat[yb * cellsX + xa];
    const d = lat[yb * cellsX + xb];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/** Fractal sum of periodic noise octaves, normalised to ~[0, 1]. */
function periodicFbm(seed: number, baseCells: number, octaves: number, gain = 0.5) {
  const layers = Array.from({ length: octaves }, (_, i) =>
    periodicNoise(seed + i * 101, baseCells << i)
  );
  let norm = 0;
  for (let i = 0; i < octaves; i++) norm += Math.pow(gain, i);
  return (u: number, v: number) => {
    let s = 0;
    for (let i = 0; i < octaves; i++) s += layers[i](u, v) * Math.pow(gain, i);
    return s / norm;
  };
}

/** Tabulate a smooth periodic function on a small grid; sample it bilinearly. */
function tabulate(fn: (u: number, v: number) => number, gw: number, gh: number) {
  const t = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) t[y * gw + x] = fn(x / gw, y / gh);
  return (u: number, v: number) => {
    const x = u * gw;
    const y = v * gh;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const xa = ((x0 % gw) + gw) % gw;
    const ya = ((y0 % gh) + gh) % gh;
    const xb = (xa + 1) % gw;
    const yb = (ya + 1) % gh;
    const a = t[ya * gw + xa];
    const b = t[ya * gw + xb];
    const c = t[yb * gw + xa];
    const d = t[yb * gw + xb];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

// The source canvases are cached (they are pure functions of their seed), but
// every caller gets its OWN texture object so it can set repeat and dispose it
// independently of other rooms.
interface CachedCanvas {
  canvas: HTMLCanvasElement;
  drawn: boolean;
  /** Textures made before the drawing landed: re-uploaded when it does. */
  waiting: THREE.Texture[];
}
/** Draws into the canvas (lazily: a generator); every `yield` may end a slice. */
type Draw = (ctx: CanvasRenderingContext2D) => Generator<void, void, void>;

const canvasCache = new Map<string, CachedCanvas>();
const queue: { entry: CachedCanvas; steps: Generator<void, void, void> }[] = [];
const listeners = new Set<() => void>();

function cachedCanvas(key: string, w: number, h: number, mean: string, draw: Draw): CachedCanvas {
  let entry = canvasCache.get(key);
  if (!entry) {
    const { c, ctx } = makeCanvas(w, h);
    ctx.fillStyle = mean;
    ctx.fillRect(0, 0, w, h);
    const e: CachedCanvas = { canvas: c, drawn: false, waiting: [] };
    // FIFO: a canvas that draws another (the damask mask) is queued before it
    queue.push({ entry: e, steps: draw(ctx) });
    canvasCache.set(key, e);
    schedule();
    entry = e;
  }
  return entry;
}

let scheduled = false;
function schedule() {
  if (scheduled || queue.length === 0) return;
  scheduled = true;
  if (typeof requestIdleCallback === "function") requestIdleCallback(pump, { timeout: 150 });
  else setTimeout(pump, 16);
}

function pump(deadline?: IdleDeadline) {
  scheduled = false;
  const t0 = performance.now();
  // a real idle period may be used up to about a frame; a timed-out or
  // setTimeout call gets a short slice
  const budget = deadline && !deadline.didTimeout ? Math.min(Math.max(deadline.timeRemaining(), 4), 16) : 6;
  let landed = false;
  while (queue.length > 0 && performance.now() - t0 < budget) {
    const job = queue[0];
    let done = true;
    try {
      done = !!job.steps.next().done;
    } catch (err) {
      // keep the flat placeholder rather than stall the queue
      console.error("procedural texture failed", err);
    }
    if (!done) continue;
    queue.shift();
    job.entry.drawn = true;
    job.entry.waiting.forEach((t) => (t.needsUpdate = true));
    job.entry.waiting.length = 0;
    landed = true;
  }
  schedule();
  if (landed) listeners.forEach((l) => l());
}

/** Called whenever deferred textures have been drawn (the scene needs a frame). */
export function subscribeProceduralTextures(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** True while any procedural canvas is still waiting to be drawn. */
export function proceduralTexturesPending(): boolean {
  return queue.length > 0;
}

function finishTexture(
  entry: CachedCanvas,
  { srgb, anisotropy = 8 }: { srgb: boolean; anisotropy?: number }
): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(entry.canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = anisotropy;
  if (!entry.drawn) entry.waiting.push(t);
  return t;
}

// ------------------------------------------------------------------ plaster

/**
 * Lime-plaster / painted-wall albedo (near-white, multiplied by the wall
 * colour) and a matching height map for the bump. Very low contrast: the
 * eye should read "paint on a real wall", not "texture". Painted walls use
 * only the height map.
 */
export function plasterAlbedoTexture(): THREE.CanvasTexture {
  const S = 512;
  const albedo = cachedCanvas("plaster-albedo", S, S, "rgb(243,242,239)", function* (ctx) {
    const img = ctx.createImageData(S, S);
    const broad = periodicFbm(11, 4, 4, 0.55);
    const fine = periodicNoise(12, 128);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const v = y / S;
        const l = 0.955 + (broad(u, v) - 0.5) * 0.05 + (fine(u, v) - 0.5) * 0.018;
        const i = (y * S + x) * 4;
        img.data[i] = Math.round(255 * Math.min(1, l * 1.0));
        img.data[i + 1] = Math.round(255 * Math.min(1, l * 0.995));
        img.data[i + 2] = Math.round(255 * Math.min(1, l * 0.985));
        img.data[i + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    ctx.putImageData(img, 0, 0);
  });
  return finishTexture(albedo, { srgb: true });
}

/** Height map for the plaster / paint bump (see plasterAlbedoTexture). */
export function plasterBumpTexture(): THREE.CanvasTexture {
  const S = 512;
  const height = cachedCanvas("plaster-height", S, S, "rgb(120,120,120)", function* (ctx) {
    const img = ctx.createImageData(S, S);
    const trowel = periodicFbm(21, 6, 3, 0.5);
    const grain = periodicFbm(22, 64, 2, 0.6);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const v = y / S;
        const h = 0.62 * trowel(u, v) + 0.38 * grain(u, v);
        const i = (y * S + x) * 4;
        const g = Math.round(255 * h);
        img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
        img.data[i + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    ctx.putImageData(img, 0, 0);
  });
  return finishTexture(height, { srgb: false, anisotropy: 4 });
}

// ------------------------------------------------------------------- damask

/**
 * Silk damask wall covering: a tone-on-tone ogee-and-palmette repeat. The
 * satin figure is a touch lighter AND glossier than the matte ground, which
 * is how real damask reads — mostly through sheen as the light rakes it.
 * Returns albedo (near-white, multiplied by the wall colour) and a roughness
 * map (G channel: figure 0.62, ground 1.0 — multiplied by material.roughness).
 */
export function damaskTextures(): { map: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const TW = 512;
  const TH = 768;
  // only drawn into the other two (queued first, so drawn before them)
  const mask = cachedCanvas("damask-mask", TW, TH, "#000", function* (ctx) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, TW, TH);
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#fff";

    // One mirrored palmette motif centred on (0, 0), ~380 px tall.
    const palmette = () => {
      for (const side of [1, -1]) {
        ctx.save();
        ctx.scale(side, 1);
        // outer ogee leaf
        ctx.beginPath();
        ctx.moveTo(0, -200);
        ctx.bezierCurveTo(40, -150, 120, -120, 118, -40);
        ctx.bezierCurveTo(116, 30, 60, 70, 70, 130);
        ctx.bezierCurveTo(76, 165, 40, 185, 0, 190);
        ctx.lineTo(0, 160);
        ctx.bezierCurveTo(28, 150, 40, 130, 34, 110);
        ctx.bezierCurveTo(20, 60, 86, 20, 84, -40);
        ctx.bezierCurveTo(82, -100, 30, -130, 0, -160);
        ctx.closePath();
        ctx.fill();
        // inner pomegranate
        ctx.beginPath();
        ctx.moveTo(0, -110);
        ctx.bezierCurveTo(30, -90, 58, -50, 52, 0);
        ctx.bezierCurveTo(48, 40, 22, 70, 0, 78);
        ctx.closePath();
        ctx.fill();
        // curling side fronds
        ctx.lineWidth = 9;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(110, -60);
        ctx.bezierCurveTo(170, -110, 220, -60, 196, -10);
        ctx.bezierCurveTo(182, 18, 150, 10, 160, -16);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(74, 120);
        ctx.bezierCurveTo(140, 110, 200, 160, 176, 220);
        ctx.stroke();
        // small leaves along the stem
        for (const [x, y, rot] of [
          [132, -140, -0.7],
          [150, 60, 0.5],
          [100, 210, 0.9],
        ] as const) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
      // stem
      ctx.fillRect(-5, 186, 10, 50);
    };
    // Small half-drop fleuron between the palmettes.
    const fleuron = () => {
      for (const side of [1, -1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.beginPath();
        ctx.moveTo(0, -70);
        ctx.bezierCurveTo(30, -40, 46, -6, 20, 26);
        ctx.bezierCurveTo(10, 38, 0, 40, 0, 52);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(44, 18, 22, 8, 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };
    // Draw with wrap copies so the tile is seamless.
    for (const dx of [-TW, 0, TW]) {
      for (const dy of [-TH, 0, TH]) {
        ctx.save();
        ctx.translate(TW / 2 + dx, TH / 2 + dy - 20);
        palmette();
        ctx.restore();
        ctx.save();
        ctx.translate(dx, dy);
        palmette();
        ctx.restore();
        ctx.save();
        ctx.translate(TW / 2 + dx, dy + 10);
        fleuron();
        ctx.restore();
        ctx.save();
        ctx.translate(dx, TH / 2 + dy);
        fleuron();
        ctx.restore();
      }
      yield;
    }
  });

  const albedo = cachedCanvas("damask-albedo", TW, TH, "rgb(234,229,227)", function* (ctx) {
    ctx.fillStyle = "rgb(226,226,226)";
    ctx.fillRect(0, 0, TW, TH);
    ctx.filter = "blur(1.2px)";
    ctx.globalAlpha = 0.055;
    ctx.globalCompositeOperation = "lighter";
    // wrap copies so the blur is periodic too (no seam at the tile edge)
    for (const dx of [-TW, 0, TW]) {
      for (const dy of [-TH, 0, TH]) ctx.drawImage(mask.canvas, dx, dy);
      yield;
    }
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    // woven texture: faint horizontal weft lines + periodic slub noise
    const img = ctx.getImageData(0, 0, TW, TH);
    const slub = periodicNoise(41, 64, 192);
    for (let y = 0; y < TH; y++) {
      const weft = y % 3 === 0 ? 0.985 : 1;
      for (let x = 0; x < TW; x++) {
        const i = (y * TW + x) * 4;
        const k = weft * (0.985 + 0.03 * slub(x / TW, y / TH));
        img.data[i] = Math.min(255, img.data[i] * k * 1.02);
        img.data[i + 1] = Math.min(255, img.data[i + 1] * k);
        img.data[i + 2] = Math.min(255, img.data[i + 2] * k * 0.99);
      }
      if ((y & 15) === 15) yield;
    }
    ctx.putImageData(img, 0, 0);
  });
  const rough = cachedCanvas("damask-rough", TW, TH, "rgb(158,158,158)", function* (ctx) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, TW, TH);
    ctx.filter = "blur(1.2px)";
    ctx.globalCompositeOperation = "multiply";
    // figure: G = 0.62 → (158)
    const { c: tint, ctx: tctx } = makeCanvas(TW, TH);
    tctx.fillStyle = "rgb(158,158,158)";
    tctx.fillRect(0, 0, TW, TH);
    tctx.globalCompositeOperation = "destination-in";
    tctx.drawImage(mask.canvas, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    yield;
    for (const dx of [-TW, 0, TW]) {
      for (const dy of [-TH, 0, TH]) ctx.drawImage(tint, dx, dy);
      yield;
    }
    ctx.filter = "none";
  });
  return {
    map: finishTexture(albedo, { srgb: true }),
    roughness: finishTexture(rough, { srgb: false, anisotropy: 4 }),
  };
}

// --------------------------------------------------------------- wood grain

/**
 * Oak grain for floor boards: light, near-white streaks (the floor tint is
 * applied by the material colour, per-board tone variation by the shader).
 * The 512² tile represents ~0.6 m × 1.2 m of grain; every board samples it
 * at its own random offset, so the repeat never lines up.
 */
export function woodGrainTexture(kind: "oak-dark" | "oak-light"): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const mean = kind === "oak-dark" ? "rgb(237,235,232)" : "rgb(241,239,237)";
  const grain = cachedCanvas(`grain-${kind}`, W, H, mean, function* (ctx) {
    const img = ctx.createImageData(W, H);
    const NL = 72; // growth lines across the tile (~8.6 mm apart)
    // low-frequency fields are tabulated once and sampled bilinearly (fast)
    const sway = tabulate(periodicFbm(31, 2, 3, 0.5), 64, 64); // slow lateral wander
    const sway2 = tabulate(periodicNoise(35, 12, 2), 96, 16); // lines bunch and spread
    const tone = tabulate(periodicFbm(34, 2, 2, 0.5), 32, 32); // broad colour drift
    const lineVar = periodicNoise(32, NL, 3); // each line's strength along its length
    const pores = periodicNoise(33, 192, 24); // open pores, stretched along the grain
    const contrast = kind === "oak-dark" ? 0.3 : 0.22;
    const TWO_PI = Math.PI * 2;
    for (let y = 0; y < H; y++) {
      const v = y / H;
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const w = u * NL + (sway(u, v) - 0.5) * 14 + (sway2(u, v) - 0.5) * 4.5;
        const f = w - Math.floor(w);
        // late-wood band: soft-edged dark stripe in each period
        const cb = 0.5 + 0.5 * Math.cos(TWO_PI * (f - 0.5));
        const cb2 = cb * cb;
        const band = cb2 * cb2;
        const lu = ((w / NL) % 1 + 1) % 1;
        const strength = 0.35 + 0.65 * lineVar(lu, v);
        const pore = Math.max(0, pores(lu, v) - 0.62) * 2.6;
        let l = 1 - contrast * band * strength - 0.07 * pore + (tone(u, v) - 0.5) * 0.08;
        l = l < 0 ? 0 : l > 1 ? 1 : l;
        const i = (y * W + x) * 4;
        // darker grain is warmer
        img.data[i] = 255 * l;
        img.data[i + 1] = 255 * l * (0.88 + 0.12 * l);
        img.data[i + 2] = 255 * l * (0.7 + 0.3 * l);
        img.data[i + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    ctx.putImageData(img, 0, 0);
  });
  return finishTexture(grain, { srgb: true, anisotropy: 16 });
}

// ----------------------------------------------------------------- concrete

/** Polished concrete: fine aggregate speckle and faint trowel clouds (1 m tile). */
export function concreteTexture(): THREE.CanvasTexture {
  const S = 512;
  const concrete = cachedCanvas("concrete", S, S, "rgb(234,234,234)", function* (ctx) {
    const img = ctx.createImageData(S, S);
    const cloud = periodicFbm(51, 4, 4, 0.55);
    const fine = periodicNoise(52, 170);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const v = y / S;
        const l = 0.92 + (cloud(u, v) - 0.5) * 0.08 + (fine(u, v) - 0.5) * 0.05;
        const i = (y * S + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * l);
        img.data[i + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    ctx.putImageData(img, 0, 0);
    // exposed aggregate: small stones, a little darker or lighter, wrapped
    const r = rng(53);
    for (let k = 0; k < 2600; k++) {
      const x = r() * S;
      const y = r() * S;
      const rad = 0.6 + Math.pow(r(), 3) * 3.2;
      const dark = r() > 0.45;
      const a = 0.05 + r() * 0.12;
      ctx.fillStyle = dark ? `rgba(60,58,54,${a})` : `rgba(255,253,248,${a})`;
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          if (x + dx < -8 || x + dx > S + 8 || y + dy < -8 || y + dy > S + 8) continue;
          ctx.beginPath();
          ctx.ellipse(x + dx, y + dy, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      if ((k & 255) === 255) yield;
    }
  });
  return finishTexture(concrete, { srgb: true, anisotropy: 16 });
}

// ------------------------------------------------------------ laylight glass

/**
 * One bay of a laylight: frosted, slightly milky glass panes held by thin
 * glazing bars, brightest in the middle of each pane. Used as an emissive map.
 */
export function laylightTexture(
  panesX: number,
  panesY: number,
  /** The bars' tone (0 black .. 1 white; default 0.3), and a heavier bar every so many panes across. */
  glazing: { bar?: number; heavyX?: number } = {}
): THREE.CanvasTexture {
  const S = panesX > 10 ? 1024 : 512;
  const barTone = glazing.bar ?? 0.3;
  const heavyX = glazing.heavyX ?? 0;
  // mean of the drawn glass: glazing bars darken a multi-pane bay
  const glassMean = panesX * panesY > 1 ? "rgb(223,223,223)" : "rgb(241,241,241)";
  const glass = cachedCanvas(`laylight-${panesX}x${panesY}-${barTone}-${heavyX}`, S, S, glassMean, function* (ctx) {
    const img = ctx.createImageData(S, S);
    const cloud = periodicFbm(61, 3, 3, 0.5);
    const paneVar = periodicNoise(62, 8);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S;
        const v = y / S;
        // distance to the nearest glazing bar, in pane units
        const pu = u * panesX;
        const pv = v * panesY;
        const du = Math.min(pu - Math.floor(pu), Math.ceil(pu) - pu) / panesX;
        const dv = Math.min(pv - Math.floor(pv), Math.ceil(pv) - pv) / panesY;
        const d = Math.min(du, dv);
        // (many panes in a bay: thinner bars, so each stays about as wide on the glass)
        const thin = 0.0045 * Math.min(1, 6 / Math.max(panesX, panesY)) + 0.0012;
        let bar = d < thin ? barTone : 1;
        if (heavyX > 0) {
          const hu = (u * panesX) / heavyX;
          if ((Math.min(hu - Math.floor(hu), Math.ceil(hu) - hu) * heavyX) / panesX < thin * 2.4) bar = barTone * 0.8;
        }
        // light falls off a little toward each bar (the bars sit below the glass)
        const glow = 0.86 + 0.14 * Math.min(1, d / 0.06);
        const milk = 0.97 + (cloud(u, v) - 0.5) * 0.06;
        // the bay's outer frame is wider and darker
        const edge = Math.min(u, 1 - u, v, 1 - v);
        const frame = edge < 0.009 ? Math.min(0.22, barTone) : 1;
        // each pane's frosting is a touch different
        const pane = 0.97 + 0.06 * paneVar(Math.floor(pu) / panesX + 0.5 / panesX, Math.floor(pv) / panesY + 0.5 / panesY);
        const l = Math.min(bar, frame) * glow * milk * pane;
        const i = (y * S + x) * 4;
        img.data[i] = Math.round(255 * Math.max(0.05, l));
        img.data[i + 1] = Math.round(255 * Math.max(0.05, l));
        img.data[i + 2] = Math.round(255 * Math.max(0.05, l));
        img.data[i + 3] = 255;
      }
      if ((y & 15) === 15) yield;
    }
    ctx.putImageData(img, 0, 0);
  });
  const t = finishTexture(glass, { srgb: true, anisotropy: 8 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ------------------------------------------------------------ painted lunettes

/** The colours of a cove cut by lunettes: gilding, the painted fields, their borders, the lunettes' own walls. */
export interface LunettePaint {
  gilt: string;
  field: string;
  dark: string;
  inner: string;
}

/**
 * The painting of a cove cut by lunettes (plan-ornament.ts lunetteBay), in three parts of one canvas (LUNETTE_ATLAS):
 * one bay of the cove from the cornice up, the lunette's own wall, the triangle of cove by a corner. The gilt bands
 * follow the groins where the geometry has them.
 */
export function lunetteTexture(shape: LunetteShape, paint: LunettePaint): THREE.CanvasTexture {
  const S = 1024;
  const key = `lunettes-${[shape.r / shape.rise, shape.w / shape.r, paint.gilt, paint.field, paint.dark, paint.inner].join("-")}`;
  const made = cachedCanvas(key, S, S, paint.field, function* (ctx) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const bay = { x: 0, y: 0, w: S * 0.5, h: S };
    const px = (s: number) => bay.x + (s / shape.w + 0.5) * bay.w;
    const py = (d: number) => bay.y + (1 - coveShare(shape.r, d)) * bay.h;
    /** A gilt band: its edges a shade darker, a row of beads down it. */
    const band = (path: () => void, wide: number) => {
      ctx.strokeStyle = "rgba(40,22,10,0.55)";
      ctx.lineWidth = wide + 5;
      path();
      ctx.stroke();
      ctx.strokeStyle = paint.gilt;
      ctx.lineWidth = wide;
      path();
      ctx.stroke();
      if (wide < 9) return;
      ctx.strokeStyle = "rgba(255,240,200,0.55)";
      ctx.lineWidth = wide * 0.32;
      ctx.setLineDash([wide * 0.18, wide * 0.62]);
      path();
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const N = 48;
    const edge = Array.from({ length: N + 1 }, (_, i) => -shape.rho + (2 * shape.rho * i) / N);
    /** The groin, moved `up` it (px) and drawn in by `k`. */
    const groinPath = (k: number, up: number, close: boolean) => () => {
      ctx.beginPath();
      edge.forEach((s, i) => {
        const x = px(s * k);
        const y = Math.min(bay.h, py(groin(shape, s)) - up);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      if (close) {
        ctx.lineTo(px(shape.rho * k), bay.h + 4);
        ctx.lineTo(px(-shape.rho * k), bay.h + 4);
        ctx.closePath();
      }
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(bay.x, bay.y, bay.w, bay.h);
    ctx.clip();
    ctx.fillStyle = paint.dark;
    ctx.fillRect(bay.x, bay.y, bay.w, bay.h);
    // above the groins: a field that runs down to a point over each pier, in a gilt line, with a small panel of the
    // border's colour in its middle
    const half = shape.w / 2;
    const field = (inset: number) => () => {
      const x0 = px(-half) + 62 + inset;
      const x1 = px(half) - 62 - inset;
      const top = 116 + inset;
      ctx.beginPath();
      ctx.moveTo(x0, top);
      ctx.lineTo(x1, top);
      ctx.lineTo(x1, py(0.12 * shape.r) - inset);
      for (let i = N; i >= 0; i--) {
        const x = px(edge[i] * 1.06);
        if (x < x0 || x > x1) continue;
        ctx.lineTo(x, Math.min(py(0.12 * shape.r), py(groin(shape, edge[i])) - 78) - inset * 0.8);
      }
      ctx.lineTo(x0, py(0.12 * shape.r) - inset);
      ctx.closePath();
    };
    ctx.fillStyle = paint.field;
    field(0)();
    ctx.fill();
    band(field(0), 7);
    ctx.strokeStyle = paint.dark;
    ctx.lineWidth = 9;
    field(24)();
    ctx.stroke();
    yield;
    // the lunette's own small vault
    ctx.fillStyle = paint.field;
    groinPath(1, 0, true)();
    ctx.fill();
    ctx.save();
    groinPath(1, 0, true)();
    ctx.clip();
    ctx.strokeStyle = paint.dark;
    ctx.lineWidth = 120;
    groinPath(1, 0, false)();
    ctx.stroke();
    ctx.restore();
    band(groinPath(1, 0, false), 20);
    band(groinPath(0.86, -44, false), 6);
    // the ribs between the bays, and the moulding the coves end on
    for (const x of [px(-half), px(half)]) {
      band(() => {
        ctx.beginPath();
        ctx.moveTo(x, bay.h + 8);
        ctx.lineTo(x, 40);
      }, 52);
    }
    ctx.fillStyle = paint.gilt;
    ctx.fillRect(bay.x, 0, bay.w, 56);
    ctx.fillStyle = "rgba(40,22,10,0.5)";
    ctx.fillRect(bay.x, 56, bay.w, 6);
    ctx.fillRect(bay.x, 24, bay.w, 4);
    ctx.fillStyle = "rgba(255,240,200,0.6)";
    for (let i = 0; i < 24; i++) ctx.fillRect(bay.x + (i + 0.25) * (bay.w / 24), 32, bay.w / 48, 18);
    ctx.restore();
    yield;

    // the lunette's wall: a pale moulding, a gilt line, the ground with scrolls round a tablet
    const wx = S * 0.502;
    const ww = S * 0.498;
    const wh = S * 0.498;
    const cx = wx + ww / 2;
    const dome = (k: number) => {
      ctx.beginPath();
      ctx.ellipse(cx, wh, (ww / 2) * k, wh * k, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
    };
    ctx.fillStyle = "#e6d9bd";
    ctx.fillRect(wx - 2, 0, ww + 4, wh);
    ctx.fillStyle = paint.gilt;
    dome(0.84);
    ctx.fill();
    ctx.fillStyle = paint.inner;
    dome(0.8);
    ctx.fill();
    ctx.save();
    dome(0.78);
    ctx.clip();
    ctx.strokeStyle = paint.gilt;
    ctx.fillStyle = paint.gilt;
    for (const side of [-1, 1]) {
      for (const [x, y, r, turns, dir, start, lw] of [
        [94, 118, 48, 1.5, 1, Math.PI, 7],
        [66, 226, 40, 1.4, -1, Math.PI * 0.8, 6],
        [152, 76, 30, 1.3, -1, Math.PI, 5],
      ] as const) {
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const t = i / 60;
          const a = start + dir * t * turns * Math.PI * 2;
          const rr = r * (1 - 0.86 * t);
          const X = cx + side * (x + Math.cos(a) * rr);
          const Y = wh - y - Math.sin(a) * rr;
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        }
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx + side * 40, wh - 40);
      ctx.bezierCurveTo(cx + side * 90, wh - 20, cx + side * 150, wh - 40, cx + side * 186, wh - 60);
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    ctx.fillRect(cx - 78, wh - 176, 156, 66);
    ctx.fillStyle = paint.dark;
    ctx.fillRect(cx - 71, wh - 169, 142, 52);
    ctx.fillStyle = paint.gilt;
    ctx.beginPath();
    ctx.ellipse(cx, wh - 226, 26, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 6, wh - 108, 12, 60);
    ctx.restore();
    yield;

    // the triangle by a corner: u along the wall from the corner, the groin where the two coves meet
    const kx = S * 0.502;
    const ky = S * 0.502;
    const k = S * 0.498;
    const diag = (inset: number) => () => {
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const u = i / 30;
        const x = kx + u * k;
        const y = ky + (1 - coveShare(1, u)) * k;
        if (i) ctx.lineTo(x + inset, y + inset);
        else ctx.moveTo(x + inset, y + inset);
      }
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(kx, ky, k, k);
    ctx.clip();
    ctx.fillStyle = paint.dark;
    ctx.fillRect(kx, ky, k, k);
    ctx.beginPath();
    for (let i = 5; i <= 26; i++) ctx.lineTo(kx + (i / 30) * k + 12, ky + (1 - coveShare(1, i / 30)) * k + 54);
    ctx.lineTo(kx + 0.87 * k, ky + k - 34);
    ctx.lineTo(kx + 0.2 * k, ky + k - 34);
    ctx.closePath();
    ctx.fillStyle = paint.field;
    ctx.fill();
    ctx.strokeStyle = paint.gilt;
    ctx.lineWidth = 7;
    ctx.stroke();
    band(diag(0), 40);
    band(() => {
      ctx.beginPath();
      ctx.moveTo(kx + k, ky + k);
      ctx.lineTo(kx + k, ky);
    }, 52);
    ctx.restore();
  });
  const t = finishTexture(made, { srgb: true, anisotropy: 8 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ------------------------------------------------------------ painted ornament

/**
 * Scrollwork painted on a cove, one repeat: swags of garland hung from knots along the top, a cartouche under a
 * crown in the middle, acanthus scrolls spreading from it either side and down. White on nothing: the material
 * gives it its gold. u runs along the cove, v up it (the top of the canvas is the top of the cove).
 */
export function arabesqueTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const art = cachedCanvas("arabesque", W, H, "rgba(0,0,0,0)", function* (ctx) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const ink = (a: number) => `rgba(255,255,255,${a})`;
    const spiral = (cx: number, cy: number, r0: number, turns: number, dir: number, start: number, lw: number) => {
      ctx.beginPath();
      const n = Math.round(48 * turns);
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = start + dir * t * turns * Math.PI * 2;
        const r = r0 * (1 - 0.86 * t);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = lw * 1.7;
      ctx.stroke();
    };
    const leaf = (x: number, y: number, len: number, wide: number, ang: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.5, -wide, len, 0);
      ctx.quadraticCurveTo(len * 0.5, wide, 0, 0);
      ctx.fill();
      ctx.restore();
    };
    // one half, then its mirror about the middle
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(W / 2, 0);
      ctx.scale(side, 1);
      ctx.strokeStyle = ink(0.95);
      ctx.fillStyle = ink(0.9);
      // a swag of garland from the middle knot to the next: thick, with leaves along it
      ctx.beginPath();
      ctx.moveTo(8, 44);
      ctx.quadraticCurveTo(256, 150, 504, 44);
      ctx.lineWidth = 16;
      ctx.stroke();
      for (let i = 1; i < 14; i++) {
        const t = i / 14;
        const x = 8 + 496 * t;
        const y = 44 + 212 * t * (1 - t);
        leaf(x, y + 14, 26, 9, Math.PI / 2 + (t - 0.5) * 0.9);
        leaf(x, y - 12, 22, 8, -Math.PI / 2 + (t - 0.5) * 0.9);
      }
      // the knots, a tassel hanging from each
      for (const kx of [0, 504]) {
        ctx.beginPath();
        ctx.arc(kx, 40, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(kx, 60);
        ctx.lineTo(kx, 118);
        ctx.lineWidth = 7;
        ctx.stroke();
        leaf(kx, 112, 34, 11, Math.PI / 2);
      }
      yield;
      // the cartouche: half an oval frame, doubled
      ctx.beginPath();
      ctx.ellipse(0, 300, 62, 92, 0, -Math.PI / 2, Math.PI / 2);
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 300, 46, 74, 0, -Math.PI / 2, Math.PI / 2);
      ctx.lineWidth = 3.5;
      ctx.stroke();
      // a crown over it
      ctx.beginPath();
      ctx.moveTo(0, 176);
      ctx.quadraticCurveTo(40, 176, 34, 206);
      ctx.lineTo(0, 206);
      ctx.fill();
      // acanthus scrolls out from the cartouche: a great one, lesser ones below and beyond it
      ctx.strokeStyle = ink(0.92);
      spiral(150, 300, 78, 1.6, 1, Math.PI, 8);
      spiral(262, 248, 52, 1.5, -1, Math.PI * 0.9, 6);
      spiral(132, 414, 50, 1.4, -1, -Math.PI * 0.55, 6);
      spiral(330, 372, 60, 1.5, 1, Math.PI * 1.1, 6);
      spiral(424, 286, 40, 1.4, -1, Math.PI, 4.5);
      // stems joining them
      ctx.beginPath();
      ctx.moveTo(60, 300);
      ctx.bezierCurveTo(110, 220, 200, 330, 262, 300);
      ctx.bezierCurveTo(330, 270, 380, 420, 440, 330);
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(44, 372);
      ctx.bezierCurveTo(90, 470, 220, 470, 300, 430);
      ctx.lineWidth = 4.5;
      ctx.stroke();
      yield;
      // leaves along the stems
      const sprays: [number, number, number][] = [
        [96, 262, -0.9], [128, 244, -0.4], [200, 296, 0.5], [232, 318, 1.0], [300, 292, -0.7], [352, 330, 0.9],
        [396, 386, 0.3], [430, 352, -0.8], [90, 430, 1.2], [160, 462, 0.4], [230, 456, -0.2], [284, 440, -0.6],
        [470, 300, -0.3], [476, 260, -1.1], [70, 216, -1.2], [44, 420, 2.0],
      ];
      for (const [x, y, a] of sprays) {
        leaf(x, y, 40, 11, a);
        leaf(x, y, 30, 9, a + 0.75);
        leaf(x, y, 30, 9, a - 0.75);
      }
      // a row of small flowers along the foot
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(36 + i * 72, 492, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      yield;
    }
    // a shield in the middle of the cartouche
    ctx.fillStyle = ink(0.9);
    ctx.beginPath();
    ctx.moveTo(W / 2 - 26, 262);
    ctx.lineTo(W / 2 + 26, 262);
    ctx.lineTo(W / 2 + 26, 312);
    ctx.quadraticCurveTo(W / 2 + 22, 344, W / 2, 356);
    ctx.quadraticCurveTo(W / 2 - 22, 344, W / 2 - 26, 312);
    ctx.closePath();
    ctx.fill();
  });
  const t = finishTexture(art, { srgb: true, anisotropy: 8 });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
