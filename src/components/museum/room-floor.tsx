"use client";

// The gallery floor: a fork of drei's MeshReflectorMaterial (10.7.7).
//
// drei multiplies the planar reflection into the albedo (tinted brown, lit a
// second time, no Fresnel) and samples its roughness mask with the raw vUv.
// Here the reflection instead REPLACES the environment radiance that feeds
// three's own split-sum specular (RE_IndirectSpecular), so it gets the right
// dielectric Fresnel and roughness response for free: ~4 % underfoot, a
// strong blurred sheen toward the far end — satin oak / polished concrete,
// not a mirror. No depth texture, 512² targets: the floor shader uses 8 of
// its 16 sampler units.
//
// The boards themselves are procedural in world space (per-board tone, hue,
// stagger, grooves and roughness from a hash), with the grain texture only
// supplying fibre detail — so there is no visible tile repeat anywhere.

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { BlurPass } from "@react-three/drei/materials/BlurPass";
import {
  crossUniforms, crossWalls, ROOM_AO_APPLY, ROOM_AO_PARS, ROOM_FRAME_APPLY, ROOM_FRAME_PARS, ROOM_NOISE_GLSL, type CrossWalls,
} from "./room-shading";
import { concreteTexture, woodGrainTexture } from "./textures";
import { onReflection, reflectionOn } from "./quality";
import type { GalleryTheme } from "./theme";
import type { SuiteRuntime } from "./suite-runtime";

const RESOLUTION = 512;

/** Live reflector materials — the probe capture switches their reflection off, and so does the fast graphics
 *  tier (quality.ts: the pass is skipped, the probe's soft sheen stays). */
const reflectors = new Set<{ uniforms: { uReflectMix: THREE.IUniform<number> }; mix: number }>();
let capturing = false;
function applyReflections() {
  const on = !capturing && reflectionOn();
  reflectors.forEach((r) => {
    r.uniforms.uReflectMix.value = on ? r.mix : 0;
  });
}
onReflection(applyReflections);
export function setFloorReflectionsEnabled(on: boolean) {
  capturing = !on;
  applyReflections();
}

interface FloorProps {
  W: number;
  L: number;
  H: number;
  theme: GalleryTheme;
  /** A wooden floor's grain, owned by the caller (the benches share it). */
  grain?: THREE.Texture;
  /** The room's corners cut off, this far along each wall. */
  corner?: number;
  /** A suite's cross walls (room AO along their foot). */
  cross?: CrossWalls;
  /** One room of a real building's plan: where it stands and how it is turned (room-shading.ts), so its boards
   *  run down the room and the AO follows its own walls. */
  frame?: THREE.Vector4;
}

function createFloorMaterial(
  { W, L, H, theme, grain, cross, frame, corner }: FloorProps,
  tReflect: THREE.Texture,
  tReflectBlur: THREE.Texture,
  textureMatrix: THREE.Matrix4
) {
  const kind = theme.floor.kind;
  const marble = kind === "marble";
  const inlay = kind === "inlay";
  const wood = kind !== "concrete" && !marble && !inlay;
  const parquet = kind === "parquet";
  const damier = kind === "damier";
  const chevron = kind === "chevron" || damier;
  // only a map made here is disposed with the floor
  let ownMap: THREE.Texture | null = null;
  const map =
    wood && grain ? grain : (ownMap = wood ? woodGrainTexture(kind === "oak-dark" ? "oak-dark" : "oak-light") : concreteTexture());
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.floor.tint),
    map,
    roughness: theme.room.floorRoughness,
    metalness: 0,
  });
  const pw = theme.room.plankWidth;
  const uniforms = {
    tReflect: { value: tReflect },
    tReflectBlur: { value: tReflectBlur },
    textureMatrix: { value: textureMatrix },
    uReflectMix: { value: 0.92 },
    // wood: (board width, mean board length); parquet: (strip width, strip length in widths); marble: a slab
    // (plankWidth across the hall, half that along it); concrete: (joint spacing x, z), or stone slabs of plankWidth
    uPlank: {
      value: parquet
        ? new THREE.Vector2(pw, 5)
        : damier
        ? new THREE.Vector2(pw, 1.4)
        : chevron
        ? new THREE.Vector2(pw, 1.05)
        : marble
        ? new THREE.Vector2(pw, pw / 2)
        : wood
        ? new THREE.Vector2(pw, 2.3)
        : pw < 2
          ? new THREE.Vector2(W / Math.max(1, Math.round(W / pw)), L / Math.max(1, Math.round(L / pw)))
          : new THREE.Vector2(W / 3, L / Math.max(1, Math.round(L / 3.2))),
    },
    // grain / aggregate tile size in metres
    uGrain: { value: wood ? new THREE.Vector2(0.62, 1.2) : new THREE.Vector2(1.1, 1.1) },
    uPlankVar: { value: kind === "oak-dark" ? 0.16 : parquet ? 0.18 : chevron ? 0.13 : marble ? 0.05 : 0.12 },
    // a chequer of panels: (1: the slant turns from panel to panel down the room too, half the width of a lane of
    // chevrons down the middle of the room)
    // (inlaid marble: how much of the room's corners is cut off)
    uPanel: { value: new THREE.Vector2(damier ? 1 : inlay ? (corner ?? 0) : 0, damier ? (theme.room.floorLane ?? 0) / 2 : 0) },
    uOrigin: { value: new THREE.Vector2(-W / 2, -L / 2) },
    uRoomHalf: { value: new THREE.Vector3(W / 2, H, L / 2) },
    uRoomAO: { value: new THREE.Vector3(0.55, 0.32, 0.25) },
    // shared with the room materials (Room moves the window of cross walls)
    ...crossUniforms(cross ?? crossWalls({ doorways: [], rooms: [], hallWidth: W, nook: null })),
    ...(frame ? { uRoomFrame: { value: frame } } : {}),
  };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform mat4 textureMatrix;
varying vec4 vReflUv;
varying vec3 vRoomPos;
varying vec3 vRoomNrm;
${frame ? ROOM_FRAME_PARS : ""}`
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
vRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vRoomNrm = normalize(mat3(modelMatrix) * objectNormal);
${frame ? ROOM_FRAME_APPLY : ""}
vReflUv = textureMatrix * vec4(position, 1.0);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
${ROOM_NOISE_GLSL}
${frame ? "#define ROOM_FRAMED" : ""}
${ROOM_AO_PARS}
uniform sampler2D tReflect;
uniform sampler2D tReflectBlur;
uniform float uReflectMix;
uniform vec2 uPlank;
uniform vec2 uGrain;
uniform float uPlankVar;
uniform vec2 uPanel;
uniform vec2 uOrigin;
varying vec4 vReflUv;
// 1 on the board face, 0 in a joint; fades to the joint's mean coverage
// once a pixel is wider than a fraction of the board (no moire far away).
float jointMask(float e, float halfW, float px, float span) {
  float m = smoothstep(halfW - 0.5 * px, halfW + 0.5 * px, e);
  return mix(m, 1.0 - 2.0 * halfW / span, smoothstep(0.12, 0.45, px / span));
}`
      )
      .replace(
        "#include <map_fragment>",
        parquet
          ? `
float floorRough = 1.0;
float floorJoint = 1.0;
{
  // oak strips laid in herringbone, the zigzag running down the hall: in a frame turned 45 degrees (in strip
  // widths) a staircase of strips n long, alternately along one axis and the other
  vec2 fp = vRoomPos.xz - uOrigin;
  float sw = uPlank.x;
  float n = uPlank.y;
  vec2 q = vec2(fp.x + fp.y, fp.x - fp.y) * 0.70710678 / sw;
  vec2 c = floor(q);
  float t = mod(c.x + c.y, 2.0 * n);
  bool across = t < n;
  vec2 id;
  float along;
  float side;
  if (across) {
    id = vec2(c.x - t, c.y);
    along = (q.x - id.x) / n;
    side = fract(q.y);
  } else {
    float i = t - n;
    id = vec2(c.x, c.y - i) + vec2(0.5, 17.3);
    along = (q.y - (c.y - i)) / n;
    side = fract(q.x);
  }
  float h = roomHash2(id);
  float h2 = roomHash2(id * 1.37 + 4.0);
  vec2 g = across ? vec2(q.y, q.x) : q;
  vec2 baseUv = g * sw / uGrain;
  vec4 grain = textureGrad(map, baseUv + vec2(h * 0.53, h2 * 7.31), dFdx(baseUv), dFdy(baseUv));
  float tone = 1.0 + (h - 0.5) * uPlankVar;
  vec3 hue = vec3(1.0 + (h2 - 0.5) * 0.06, 1.0, 1.0 - (h2 - 0.5) * 0.08);
  float wear = roomNoise(vec3(fp * 0.21, 1.3)) * 0.6 + roomNoise(vec3(fp * 0.73, 7.7)) * 0.4;
  tone *= 1.0 + (wear - 0.5) * 0.1;
  float px = fwidth(q.x) * sw;
  float ea = min(along, 1.0 - along) * n * sw;
  float es = min(side, 1.0 - side) * sw;
  floorJoint = jointMask(es, 0.0008, px, sw) * jointMask(ea, 0.0008, px, n * sw);
  diffuseColor.rgb *= grain.rgb * tone * hue * mix(0.35, 1.0, floorJoint);
  floorRough = (1.0 + (h2 - 0.5) * 0.2 + (wear - 0.5) * 0.14) * mix(1.6, 1.0, floorJoint);
}
`
          : chevron
          ? `
float floorRough = 1.0;
float floorJoint = 1.0;
{
  // long oak boards in chevron bands down the room (point de Hongrie): each band's boards slant 45 degrees, one
  // way and then the other, their ends meeting point to point on the band lines; a band reads lighter or darker
  // than its neighbours as the light takes its grain
  // (a chequer, uPanel.x: the bands are cut into square panels down the room as well, each panel's boards
  // slanting the other way from its four neighbours', so the floor reads as a board of light and dark squares;
  // uPanel.y: a lane of plain chevrons down the middle of the room, half as wide as this)
  vec2 fp = vRoomPos.xz - uOrigin;
  float sw = uPlank.x;
  float bw = uPlank.y;
  float xc = vRoomPos.x;
  float band = floor(xc / bw);
  float fx = fract(xc / bw);
  float cell = floor(fp.y / bw);
  float fy = fract(fp.y / bw);
  bool lane = abs(xc) < uPanel.y;
  float dirn = mod(band + (lane ? 0.0 : uPanel.x * cell), 2.0) < 0.5 ? 1.0 : -1.0;
  if (lane) {
    // two bands, one each side of the middle line, their boards meeting point to point on it
    float lw = uPanel.y;
    band = xc < 0.0 ? -0.5 : 0.5;
    fx = fract(xc / lw);
    dirn = xc < 0.0 ? 1.0 : -1.0;
    bw = lw;
  }
  float v = fp.y + dirn * (fx - 0.5) * bw;
  float pitch = sw * 1.41421356;
  float row = floor(v / pitch);
  float fr = fract(v / pitch);
  vec2 id = vec2(band + (lane ? 0.0 : uPanel.x * cell * 7.0), row);
  float h = roomHash2(id);
  float h2 = roomHash2(id * 1.37 + 4.0);
  vec2 baseUv = fp / uGrain;
  vec2 buv = vec2(fr * sw, fx * bw * 1.41421356) / uGrain;
  vec4 grain = textureGrad(map, buv + vec2(h * 0.53, h2 * 7.31), dFdx(baseUv), dFdy(baseUv));
  float tone = (1.0 + (h - 0.5) * uPlankVar) * (1.0 + dirn * (lane ? 0.02 : 0.045 + 0.105 * uPanel.x)) * (lane ? 1.05 : 1.0);
  vec3 hue = vec3(1.0 + (h2 - 0.5) * 0.05, 1.0, 1.0 - (h2 - 0.5) * 0.07);
  float wear = roomNoise(vec3(fp * 0.21, 1.3)) * 0.6 + roomNoise(vec3(fp * 0.73, 7.7)) * 0.4;
  tone *= 1.0 + (wear - 0.5) * 0.09;
  float es = min(fr, 1.0 - fr) * sw;
  float eb = min(fx, 1.0 - fx) * bw;
  floorJoint = jointMask(es, 0.0007, fwidth(v) * 0.7071, sw) * jointMask(eb, 0.0009, fwidth(fp.x), bw);
  if (uPanel.x > 0.5 && !lane) floorJoint *= jointMask(min(fy, 1.0 - fy) * bw, 0.0009, fwidth(fp.y), bw);
  if (uPanel.y > 0.0) floorJoint *= jointMask(abs(abs(xc) - uPanel.y), 0.0012, fwidth(fp.x), bw);
  diffuseColor.rgb *= grain.rgb * tone * hue * mix(0.4, 1.0, floorJoint);
  floorRough = (1.0 + (h2 - 0.5) * 0.18 + (wear - 0.5) * 0.14 - dirn * (0.05 + 0.05 * uPanel.x)) * mix(1.6, 1.0, floorJoint);
}
`
          : inlay
          ? `
float floorRough = 1.0;
float floorJoint = 1.0;
{
  // white marble in square stones, a small lozenge of red marble where four of them meet; round the room, from the
  // walls in: black, a red line on white, a run of small triangles in blue-grey and white, a red line, black.
  // Stones and edges are drawn analytically, each edge as wide as a pixel, fading to the pattern's mean far away
  vec2 p = vRoomPos.xz;
  float px = max(fwidth(p.x), fwidth(p.y));
  float s = uPlank.x;
  float far = smoothstep(0.18, 0.7, px / s);
  float edge = min(uRoomHalf.x - abs(p.x), uRoomHalf.z - abs(p.y));
  float slant = (uRoomHalf.x + uRoomHalf.z - uPanel.x - abs(p.x) - abs(p.y)) * 0.70710678;
  float along = abs(p.x) / uRoomHalf.x > abs(p.y) / uRoomHalf.z ? p.y : p.x;
  if (slant < edge) { edge = slant; along = (abs(p.x) - abs(p.y)) * 0.70710678; }
  vec3 white = vec3(1.0);
  vec3 black = vec3(0.045, 0.046, 0.05);
  vec3 red = vec3(0.46, 0.27, 0.235);
  vec3 blue = vec3(0.34, 0.38, 0.46);
  // the field
  vec2 c = floor(p / s + 0.5);
  vec2 q = abs(p / s - c);
  float d = (0.19 - (q.x + q.y)) * s * 0.70710678;
  float loz = smoothstep(-0.5 * px, 0.5 * px, d) * (1.0 - far * 0.7);
  float line = (1.0 - smoothstep(0.0, px + 0.004, min(q.x, q.y) * s)) * (1.0 - smoothstep(0.005, 0.03, px));
  vec3 stone = mix(white, white * 0.62, line);
  stone = mix(stone, red, loz);
  #define BAND(a, b) (smoothstep(-0.5 * px, 0.5 * px, edge - (a)) * smoothstep(-0.5 * px, 0.5 * px, (b) - edge))
  float border = smoothstep(-0.5 * px, 0.5 * px, 2.36 - edge);
  stone = mix(stone, white, border);
  float tb = clamp((edge - 0.98) / 0.76, 0.0, 1.0);
  float ta = along / 0.38;
  float rowT = floor(tb * 3.0);
  float tri = abs(fract(ta + rowT * 0.5) - 0.5) * 2.0;
  float triIn = smoothstep(-px * 3.0, px * 3.0, fract(tb * 3.0) - tri);
  stone = mix(stone, blue, BAND(0.98, 1.74) * mix(triIn, 0.5, smoothstep(0.04, 0.16, px)));
  stone = mix(stone, red, max(BAND(0.6, 0.84), BAND(1.86, 2.04)));
  stone = mix(stone, black, max(smoothstep(-0.5 * px, 0.5 * px, 0.5 - edge), BAND(2.14, 2.36)));
  // each stone's own drift of veins
  vec2 id = floor(p / s) + vec2(loz * 3.0, border * 2.0);
  float n = roomNoise(vec3(p * 1.4, id.x * 0.7)) * 0.6 + roomNoise(vec3(p * 3.9, id.y * 0.9 + 4.0)) * 0.4;
  float vein = (1.0 - smoothstep(0.0, 0.03 + px, abs(n - 0.5))) * (1.0 - smoothstep(0.02, 0.12, px));
  float lum = dot(stone, vec3(0.333));
  stone *= 0.9 + 0.2 * n;
  stone = mix(stone, lum > 0.5 ? stone * vec3(0.72, 0.72, 0.74) : stone * 1.3 + 0.045, vein * 0.55);
  diffuseColor.rgb *= stone;
  floorRough = 1.0 + (n - 0.5) * 0.35;
}
`
          : marble
          ? `
float floorRough = 1.0;
float floorJoint = 1.0;
{
  // polished white slabs in running bond, each with its own drift of grey veins: a stripe field warped by noise,
  // turned per slab, fading to the slab's mean tone where a pixel spans more than a vein
  vec2 fp = vRoomPos.xz - uOrigin;
  float row = floor(fp.y / uPlank.y);
  float shift = mod(row, 2.0) * 0.5;
  float col = floor(fp.x / uPlank.x + shift);
  vec2 f = vec2(fract(fp.x / uPlank.x + shift), fract(fp.y / uPlank.y));
  vec2 id = vec2(col, row);
  float h = roomHash2(id);
  float h2 = roomHash2(id * 1.91 + 3.3);
  float a = h * 6.2831853;
  vec2 dir = vec2(cos(a), sin(a));
  vec2 p = fp * 1.6 + id * 13.1;
  float warp = roomNoise(vec3(p * 0.5, h * 9.0)) * 1.6 + roomNoise(vec3(p * 1.7, h2 * 5.0)) * 0.5;
  float s = dot(p, dir) + warp * 1.3;
  float px = fwidth(s);
  // broad soft drifts of grey, and here and there a thin vein
  float soft = (1.0 - smoothstep(0.0, 0.6 + px, abs(sin(s * 0.9)))) * (0.4 + 0.6 * h2);
  float thin = (1.0 - smoothstep(0.0, 0.02 + px, abs(sin(s * 1.9 + warp * 1.5))))
    * smoothstep(0.42, 0.75, roomNoise(vec3(p * 0.35, h2 * 3.0 + 1.0)));
  float veins = clamp(soft * 0.6 + thin * 0.7, 0.0, 1.0) * (1.0 - smoothstep(0.6, 1.8, px));
  float cloud = roomNoise(vec3(fp * 0.55 + id * 7.0, 2.0));
  float tone = 1.0 + (h - 0.5) * uPlankVar + (cloud - 0.5) * 0.06;
  vec3 stone = mix(vec3(1.0), vec3(0.6, 0.62, 0.65), veins);
  float ex = min(f.x, 1.0 - f.x) * uPlank.x;
  float ez = min(f.y, 1.0 - f.y) * uPlank.y;
  floorJoint = jointMask(ex, 0.0012, fwidth(fp.x), uPlank.x) * jointMask(ez, 0.0012, fwidth(fp.y), uPlank.y);
  diffuseColor.rgb *= stone * tone * mix(0.62, 1.0, floorJoint);
  floorRough = (1.0 + (cloud - 0.5) * 0.4 + veins * 0.3) * mix(2.2, 1.0, floorJoint);
}
`
          : wood
          ? `
float floorRough = 1.0;
float floorJoint = 1.0;
{
  vec2 fp = vRoomPos.xz - uOrigin;
  // boards run along z; each column gets its own stagger and board length
  float col = floor(fp.x / uPlank.x);
  float fx = fract(fp.x / uPlank.x);
  float hc = roomHash2(vec2(col, 3.7));
  float bl = uPlank.y * (0.75 + 0.6 * roomHash2(vec2(col, 9.1)));
  float zz = fp.y + hc * 17.0;
  float row = floor(zz / bl);
  float fz = fract(zz / bl);
  float h = roomHash2(vec2(col, row));
  float h2 = roomHash2(vec2(row * 1.37 + 0.5, col * 2.11 + 4.0));
  vec2 baseUv = fp / uGrain;
  vec2 guv = baseUv + vec2(h * 0.53, h2 * 7.31);
  vec4 grain = textureGrad(map, guv, dFdx(baseUv), dFdy(baseUv));
  float tone = 1.0 + (h - 0.5) * uPlankVar;
  vec3 hue = vec3(1.0 + (h2 - 0.5) * 0.05, 1.0, 1.0 - (h2 - 0.5) * 0.07);
  // large, slow variation in wear/colour across the hall
  float wear = roomNoise(vec3(fp * 0.21, 1.3)) * 0.6 + roomNoise(vec3(fp * 0.73, 7.7)) * 0.4;
  tone *= 1.0 + (wear - 0.5) * 0.08;
  float ex = min(fx, 1.0 - fx) * uPlank.x;
  float ez = min(fz, 1.0 - fz) * bl;
  float jx = jointMask(ex, 0.0011, fwidth(fp.x), uPlank.x);
  float jz = jointMask(ez, 0.0009, fwidth(fp.y), bl);
  floorJoint = jx * jz;
  diffuseColor.rgb *= grain.rgb * tone * hue * mix(0.35, 1.0, floorJoint);
  floorRough = (1.0 + (h2 - 0.5) * 0.16 + (wear - 0.5) * 0.12) * mix(1.6, 1.0, floorJoint);
}
`
          : `
float floorRough = 1.0;
float floorJoint = 1.0;
{
  vec2 fp = vRoomPos.xz - uOrigin;
  vec4 agg = texture2D(map, fp / uGrain);
  float n1 = roomNoise(vec3(fp * 0.32, 2.1)) * 0.55 + roomNoise(vec3(fp * 0.9, 5.3)) * 0.3 + roomNoise(vec3(fp * 2.7, 9.9)) * 0.15;
  float n2 = roomNoise(vec3(fp * 0.12, 4.4));
  float tone = 1.0 + (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.1;
  // saw-cut control joints
  vec2 cell = fp / uPlank;
  vec2 f = fract(cell);
  float ex = min(f.x, 1.0 - f.x) * uPlank.x;
  float ez = min(f.y, 1.0 - f.y) * uPlank.y;
  floorJoint = jointMask(ex, 0.0022, fwidth(fp.x), uPlank.x) * jointMask(ez, 0.0022, fwidth(fp.y), uPlank.y);
  diffuseColor.rgb *= agg.rgb * tone * mix(0.4, 1.0, floorJoint);
  floorRough = (1.0 + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.3) * mix(1.8, 1.0, floorJoint);
}
`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `float roughnessFactor = clamp(roughness * floorRough, 0.05, 1.0);`
      )
      .replace(
        "#include <lights_fragment_maps>",
        `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
{
  vec3 rSharp = texture2DProj(tReflect, vReflUv).rgb;
  vec3 rBlur = texture2DProj(tReflectBlur, vReflUv).rgb;
  vec3 planar = mix(rSharp, rBlur, smoothstep(0.04, 0.24, roughnessFactor));
  radiance = mix(radiance, planar, uReflectMix * floorJoint);
}
#endif`
      )
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${ROOM_AO_APPLY}`);
  };
  mat.customProgramCacheKey = () =>
    `room-floor:${parquet ? "parquet" : chevron ? "chevron" : inlay ? "inlay" : marble ? "marble" : wood ? "wood" : "concrete"}${frame ? ":f" : ""}`;
  return { mat, ownMap, uniforms };
}

export function ReflectiveFloor(props: FloorProps) {
  const { W, L } = props;
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const meshRef = useRef<THREE.Mesh>(null);

  const tmp = useMemo(
    () => ({
      reflectorPlane: new THREE.Plane(),
      normal: new THREE.Vector3(),
      reflectorWorldPosition: new THREE.Vector3(),
      cameraWorldPosition: new THREE.Vector3(),
      rotationMatrix: new THREE.Matrix4(),
      lookAtPosition: new THREE.Vector3(0, 0, -1),
      clipPlane: new THREE.Vector4(),
      view: new THREE.Vector3(),
      target: new THREE.Vector3(),
      q: new THREE.Vector4(),
      textureMatrix: new THREE.Matrix4(),
      virtualCamera: new THREE.PerspectiveCamera(),
    }),
    []
  );

  const res = useMemo(() => {
    const params = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      generateMipmaps: false,
    };
    const fbo1 = new THREE.WebGLRenderTarget(RESOLUTION, RESOLUTION, { ...params, depthBuffer: true });
    const fbo2 = new THREE.WebGLRenderTarget(RESOLUTION, RESOLUTION, { ...params, depthBuffer: false });
    // Blur offsets are in UV units (1/width, 1/height), independent of resolution;
    // stronger along screen-y gives the streaky look of a satin floor.
    const blur = new BlurPass({ gl, resolution: RESOLUTION, width: 360, height: 110 });
    const { mat, ownMap, uniforms } = createFloorMaterial(props, fbo1.texture, fbo2.texture, tmp.textureMatrix);
    return { fbo1, fbo2, blur, mat, ownMap, uniforms };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, props.W, props.L, props.H, props.theme, props.grain, props.cross, tmp]);

  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const entry = { uniforms: res.uniforms, mix: res.uniforms.uReflectMix.value };
    reflectors.add(entry);
    applyReflections();
    // the graphics tier switching it on or off shows at once
    const off = onReflection(() => invalidate());
    return () => {
      off();
      reflectors.delete(entry);
      res.fbo1.dispose();
      res.fbo2.dispose();
      res.blur.renderTargetA.dispose();
      res.blur.renderTargetB.dispose();
      res.blur.convolutionMaterial.dispose();
      res.blur.screen.geometry.dispose();
      res.mat.dispose();
      res.ownMap?.dispose();
    };
  }, [res, invalidate]);

  // Mirror the main camera through the floor plane (drei's beforeRender,
  // with Lengyel's oblique near-plane clipping).
  const beforeRender = () => {
    const parent = meshRef.current;
    if (!parent) return false;
    // three refreshes the camera's matrixWorld only inside the main render,
    // after every useFrame: a pose set by a DOM handler (mouse-look, drag,
    // zoom) before this frame would otherwise be mirrored one frame late —
    // and the last frame before the canvas idles would keep that error
    camera.updateMatrixWorld();
    const t = tmp;
    t.reflectorWorldPosition.setFromMatrixPosition(parent.matrixWorld);
    t.cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    t.rotationMatrix.extractRotation(parent.matrixWorld);
    t.normal.set(0, 0, 1).applyMatrix4(t.rotationMatrix);
    t.view.subVectors(t.reflectorWorldPosition, t.cameraWorldPosition);
    if (t.view.dot(t.normal) > 0) return false;
    t.view.reflect(t.normal).negate();
    t.view.add(t.reflectorWorldPosition);
    t.rotationMatrix.extractRotation(camera.matrixWorld);
    t.lookAtPosition.set(0, 0, -1);
    t.lookAtPosition.applyMatrix4(t.rotationMatrix);
    t.lookAtPosition.add(t.cameraWorldPosition);
    t.target.subVectors(t.reflectorWorldPosition, t.lookAtPosition);
    t.target.reflect(t.normal).negate();
    t.target.add(t.reflectorWorldPosition);
    const vc = t.virtualCamera;
    vc.position.copy(t.view);
    vc.up.set(0, 1, 0);
    vc.up.applyMatrix4(t.rotationMatrix);
    vc.up.reflect(t.normal);
    vc.lookAt(t.target);
    vc.far = (camera as THREE.PerspectiveCamera).far;
    vc.updateMatrixWorld();
    vc.projectionMatrix.copy(camera.projectionMatrix);
    t.textureMatrix.set(0.5, 0.0, 0.0, 0.5, 0.0, 0.5, 0.0, 0.5, 0.0, 0.0, 0.5, 0.5, 0.0, 0.0, 0.0, 1.0);
    t.textureMatrix.multiply(vc.projectionMatrix);
    t.textureMatrix.multiply(vc.matrixWorldInverse);
    t.textureMatrix.multiply(parent.matrixWorld);
    t.reflectorPlane.setFromNormalAndCoplanarPoint(t.normal, t.reflectorWorldPosition);
    t.reflectorPlane.applyMatrix4(vc.matrixWorldInverse);
    t.clipPlane.set(
      t.reflectorPlane.normal.x,
      t.reflectorPlane.normal.y,
      t.reflectorPlane.normal.z,
      t.reflectorPlane.constant
    );
    const pm = vc.projectionMatrix;
    t.q.x = (Math.sign(t.clipPlane.x) + pm.elements[8]) / pm.elements[0];
    t.q.y = (Math.sign(t.clipPlane.y) + pm.elements[9]) / pm.elements[5];
    t.q.z = -1.0;
    t.q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    t.clipPlane.multiplyScalar(2.0 / t.clipPlane.dot(t.q));
    pm.elements[2] = t.clipPlane.x;
    pm.elements[6] = t.clipPlane.y;
    pm.elements[10] = t.clipPlane.z + 1.0;
    pm.elements[14] = t.clipPlane.w;
    return true;
  };

  useFrame(() => {
    const mesh = meshRef.current;
    // the fast graphics tier: no second drawing of the scene for the floor
    if (!mesh || !reflectionOn() || !beforeRender()) return;
    mesh.visible = false;
    const xr = gl.xr.enabled;
    gl.xr.enabled = false;
    gl.setRenderTarget(res.fbo1);
    gl.state.buffers.depth.setMask(true);
    if (!gl.autoClear) gl.clear();
    gl.render(scene, tmp.virtualCamera);
    res.blur.render(gl, res.fbo1, res.fbo2);
    gl.xr.enabled = xr;
    mesh.visible = true;
    gl.setRenderTarget(null);
  });

  return (
    <mesh ref={meshRef} rotation-x={-Math.PI / 2} material={res.mat} renderOrder={2}>
      <planeGeometry args={[W, L]} />
    </mesh>
  );
}

// ------------------------------------------------------------- a real building's floors

/** One room's floor of a plan (plan-geometry.ts): its geometry (in world space, on y = 0), its theme and frame. */
export interface FloorPiece {
  geometry: THREE.BufferGeometry;
  theme: GalleryTheme;
  /** A wooden floor's grain (shared with the room's furniture). */
  grain?: THREE.Texture;
  frame: THREE.Vector4;
  /** Half the room across, its height, half its length. */
  half: THREE.Vector3;
  /** Its corners cut off, this far along each wall. */
  corner?: number;
}

/**
 * The floors of a real building's rooms: each its own material (one room parquet, the next marble), all sharing
 * ONE reflection pass (the scene mirrored in y = 0, once a frame, whatever the number of rooms). `shown[i]`: the
 * room is drawn (the rooms around the visitor).
 */
export function PlanFloors({
  pieces,
  shown,
  runtime,
  here,
}: {
  pieces: FloorPiece[];
  shown: boolean[];
  /** It hides the floors no door shows. */
  runtime: SuiteRuntime;
  /** The room the visitor is in: its floor is drawn before the others'. */
  here: number;
}) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const floorGroups = useRef<(THREE.Group | null)[]>([]);
  useEffect(() => {
    const off = floorGroups.current.flatMap((g, i) => (g ? [runtime.attachShell(i, g)] : []));
    return () => off.forEach((f) => f());
  }, [runtime, pieces]);

  const res = useMemo(() => {
    const params = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, generateMipmaps: false };
    const fbo1 = new THREE.WebGLRenderTarget(RESOLUTION, RESOLUTION, { ...params, depthBuffer: true });
    const fbo2 = new THREE.WebGLRenderTarget(RESOLUTION, RESOLUTION, { ...params, depthBuffer: false });
    const blur = new BlurPass({ gl, resolution: RESOLUTION, width: 360, height: 110 });
    const textureMatrix = new THREE.Matrix4();
    const floors = pieces.map((p) =>
      createFloorMaterial(
        { W: 2 * p.half.x, L: 2 * p.half.z, H: p.half.y, theme: p.theme, grain: p.grain, frame: p.frame, corner: p.corner },
        fbo1.texture,
        fbo2.texture,
        textureMatrix
      )
    );
    return { fbo1, fbo2, blur, textureMatrix, floors, virtualCamera: new THREE.PerspectiveCamera() };
  }, [gl, pieces]);

  useEffect(() => {
    const entries = res.floors.map((f) => ({ uniforms: f.uniforms, mix: f.uniforms.uReflectMix.value }));
    entries.forEach((e) => reflectors.add(e));
    applyReflections();
    const off = onReflection(() => invalidate());
    return () => {
      off();
      entries.forEach((e) => reflectors.delete(e));
      res.fbo1.dispose();
      res.fbo2.dispose();
      res.blur.renderTargetA.dispose();
      res.blur.renderTargetB.dispose();
      res.blur.convolutionMaterial.dispose();
      res.blur.screen.geometry.dispose();
      res.floors.forEach((f) => {
        f.mat.dispose();
        f.ownMap?.dispose();
      });
    };
  }, [res, invalidate]);

  const tmp = useMemo(
    () => ({
      plane: new THREE.Plane(),
      normal: new THREE.Vector3(0, 1, 0),
      camPos: new THREE.Vector3(),
      rot: new THREE.Matrix4(),
      look: new THREE.Vector3(),
      view: new THREE.Vector3(),
      target: new THREE.Vector3(),
      clip: new THREE.Vector4(),
      q: new THREE.Vector4(),
    }),
    []
  );

  useFrame(() => {
    const group = groupRef.current;
    if (!group || !reflectionOn()) return;
    // the main camera mirrored in the floor (y = 0), with an oblique near plane on it (as ReflectiveFloor)
    camera.updateMatrixWorld();
    const t = tmp;
    t.camPos.setFromMatrixPosition(camera.matrixWorld);
    if (t.camPos.y <= 0) return;
    t.view.copy(t.camPos).negate().reflect(t.normal).negate();
    t.rot.extractRotation(camera.matrixWorld);
    t.look.set(0, 0, -1).applyMatrix4(t.rot).add(t.camPos);
    t.target.copy(t.look).negate().reflect(t.normal).negate();
    const vc = res.virtualCamera;
    vc.position.copy(t.view);
    vc.up.set(0, 1, 0).applyMatrix4(t.rot).reflect(t.normal);
    vc.lookAt(t.target);
    vc.far = (camera as THREE.PerspectiveCamera).far;
    vc.updateMatrixWorld();
    vc.projectionMatrix.copy(camera.projectionMatrix);
    res.textureMatrix.set(0.5, 0.0, 0.0, 0.5, 0.0, 0.5, 0.0, 0.5, 0.0, 0.0, 0.5, 0.5, 0.0, 0.0, 0.0, 1.0);
    res.textureMatrix.multiply(vc.projectionMatrix);
    res.textureMatrix.multiply(vc.matrixWorldInverse);
    t.plane.set(t.normal, 0).applyMatrix4(vc.matrixWorldInverse);
    t.clip.set(t.plane.normal.x, t.plane.normal.y, t.plane.normal.z, t.plane.constant);
    const pm = vc.projectionMatrix;
    t.q.x = (Math.sign(t.clip.x) + pm.elements[8]) / pm.elements[0];
    t.q.y = (Math.sign(t.clip.y) + pm.elements[9]) / pm.elements[5];
    t.q.z = -1.0;
    t.q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    t.clip.multiplyScalar(2.0 / t.clip.dot(t.q));
    pm.elements[2] = t.clip.x;
    pm.elements[6] = t.clip.y;
    pm.elements[10] = t.clip.z + 1.0;
    pm.elements[14] = t.clip.w;

    group.visible = false;
    const xr = gl.xr.enabled;
    gl.xr.enabled = false;
    gl.setRenderTarget(res.fbo1);
    gl.state.buffers.depth.setMask(true);
    if (!gl.autoClear) gl.clear();
    gl.render(scene, vc);
    res.blur.render(gl, res.fbo1, res.fbo2);
    gl.xr.enabled = xr;
    group.visible = true;
    gl.setRenderTarget(null);
  });

  return (
    <group ref={groupRef}>
      {pieces.map((p, i) => (
        <group
          key={i}
          ref={(el: THREE.Group | null) => {
            floorGroups.current[i] = el;
          }}
        >
          <mesh geometry={p.geometry} material={res.floors[i].mat} visible={shown[i] ?? true} matrixAutoUpdate={false} renderOrder={i === here ? 2 : 5} />
        </group>
      ))}
    </group>
  );
}
