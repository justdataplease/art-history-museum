// Real buildings, room by room: a museum's own floor plan, walked as it stands instead of as a suite of rooms
// along one axis. A space is a small description: each room a rectangle in metres where it really is, its wall
// height and its look (a room style of theme.ts and what the real room changes of it), the doors between the
// rooms, the free-standing walls, and the works that hang at a known place. Nothing else is stored: the walls,
// ceilings, floors and the hang are built from it (src/components/museum/plan-layout.ts, plan-geometry.ts).
//
// A room's link names its space (`sp=louvre-denon`, src/lib/room-query.ts); the link's floor plan then gives each
// room of the space its works (the plan's first floor hangs in the space's first room, and so on), so the works
// are chosen, kept, left out and moved with the room picker like any other room's.
//
// The plans are measured from OpenStreetMap's indoor survey of the building (room outlines and door positions,
// © OpenStreetMap contributors, ODbL), turned to the building's own axis: x runs east, z south, in metres. A room
// is the rectangle of its wall faces; the gap between two rooms is the wall between them. The survey's outlines
// follow the building, walls and all (and a terrace beside a room with them): a room's length and its doors are
// taken from it, its width and height from photographs of the room, measured against something of known size
// in them (a painting whose canvas is on record, a visitor). Colours and materials are from photographs too
// (sources by each space).

import type { EraKey, RoomLook } from "@/components/museum/theme";
import type { PhotoPatch, PhotoTile } from "@/components/museum/plan-nav";

export type SpaceSide = "n" | "s" | "w" | "e";

export interface SpaceRoom {
  id: string;
  name: string;
  /** The museum's own room number. */
  no?: string;
  /** The room's wall faces (m): x0 west, x1 east, z0 north, z1 south. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Wall height, to the cornice (m; to its top, where the room's look has an `entablature`). */
  h: number;
  /** The way its ceiling, boards and benches run, where that is not its longer side. */
  axis?: "x" | "z";
  /** Clear wall between one work and the next (m; default 1.1: a full wall hangs closer). */
  air?: number;
  /** A screen of marble across one wall, round its doors: pilasters from place to place along the wall, a pale arch
   *  over each door between them, a line of letters over all. */
  screen?: { side: SpaceSide; at: number[]; marble: string; pale: string; text?: string };
  /** Its corners cut off, this far along each wall (m): an octagon. */
  corner?: number;
  style: EraKey;
  look?: RoomLook;
  /** A long gallery hangs, lights and loads bay by bay: about this long each (m). */
  bay?: number;
  /** Where the works begin: at this end of the room's long axis (default: its north or west end). */
  from?: SpaceSide;
  /** Columns under an arch across the room: at each bay line ("bays"), or at these places along its long axis
   *  (x or z, m), each in the room's marble or one of its own; `plain`: no columns, only a closed band across the
   *  vault with a sunk panel in it, a bay of marble with a niche under it on either wall. */
  arches?: "bays" | (number | { at: number; marble: string } | { at: number; plain: true; marble?: undefined })[];
  /** The lowest a frame hangs (m; default 0.45, or above the plinth). */
  minBottom?: number;
  /** Hung in two rows, one work above another (a salon's great canvases). */
  rows?: 2;
  /** A seat down the middle every so many metres (default: one a bay; 0: none). */
  seatEvery?: number;
  /** Iron gratings in the floor, in pairs either side of the room's middle line: how far out their middles are,
   *  their width across the room and length down it, a pair every so many metres (default: one pair). */
  gratings?: { out: number; w: number; l: number; every?: number };
  /** What the museum hangs in this room, as far as we hold it (artist/painting): these hang here unless the room's
   *  link leaves them out or moves them, so the link itself stays short. They take the walls first; one the walls
   *  cannot hold stays out. */
  works?: string[];
  /** Nothing else fills its walls: only `works`, and what the visitor hangs there. */
  only?: true;
}

/** Which way a room runs (its vault, its skylight): as it says, else along its longer side. */
export const runsAlongX = (r: SpaceRoom): boolean => (r.axis ? r.axis === "x" : r.x1 - r.x0 > r.z1 - r.z0);

export interface SpaceDoor {
  /** The room whose wall it is named in, and the room beyond: null for a door that stays shut (to a part of the
   *  building not recreated here). */
  room: string;
  to: string | null;
  side: SpaceSide;
  /** Its centre along the wall (x on a north or south wall, z on a west or east wall), clear width and height. */
  at: number;
  w: number;
  h: number;
  /** An arched head (the height is its crown). */
  arch?: boolean;
  /** The visitor comes in by this door. */
  entrance?: boolean;
  /** Not a door but a window to the outside (`to: null`): glazed to the floor, daylight behind it. */
  window?: boolean;
  /** Columns in the opening, up to the rooms' entablature (`h` is not used): "arch", a pair at each jamb, one behind
   *  the other through the wall, under a round arch open to both rooms' ceilings; "beam", four across it. `w` is
   *  then the opening between the walls. */
  order?: "arch" | "beam";
  /** Letters on the frieze over the columns. */
  text?: string;
}

/** A free-standing wall in a room (its faces, and its height). */
export interface SpaceWall {
  id: string;
  room: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  /** It stands in a surround of stone, two posts and a lintel (the Mona Lisa's wall); else a plain panel. */
  portal?: boolean;
  /** The room's works hang on it as on its walls (else only a work pinned to it). */
  hang?: boolean;
}

/** A work with a place of its own: on a wall of a room (`side`) or on a free-standing wall's face. */
export interface SpacePin {
  /** artist/painting, as in a room's link. */
  work: string;
  room: string;
  /** The free-standing wall it hangs on (else the room's own wall). */
  wall?: string;
  /** The wall of the room, or the face of the free-standing wall (the side it looks to: "n" faces north). */
  side: SpaceSide;
  /** Its centre along the wall (default: the middle of the wall). */
  at?: number;
  /** Behind glass set in the wall, a shelf below it and a curved rail keeping visitors back (the Mona Lisa). */
  shrine?: boolean;
}

/** A photograph of the real room laid on its ceiling from where it was taken: the stucco, gilding and painting
 *  of a ceiling as they are, where modelling them would only be a likeness. It is loaded from Wikimedia Commons
 *  as the paintings are (nothing is stored here) and credited in NOTICE.md. Where the camera stood, the way it
 *  looked and its lens are found from places marked on the photograph (scripts/fit-photo.mjs), so that what is
 *  marked lands where the room has it. */
export interface SpacePhoto {
  room: string;
  /** The file on upload.wikimedia.org, and its size in pixels. */
  src: string;
  size: [number, number];
  /** Who took it, and its licence. */
  by: string;
  /** Where the camera stood (plan metres: x east, y up, z south), the way it looked (yaw: 0 north, π/2 west;
   *  pitch up; roll) and its vertical field of view in degrees (not for a `tile`). */
  eye?: [number, number, number];
  yaw?: number;
  pitch?: number;
  roll?: number;
  fov?: number;
  /** A stretch of it repeated along the coves it is laid on, instead of the whole laid from where it was taken. */
  tile?: PhotoTile;
  /** Its colours on the model, to sit with the room's light and with the photographs beside it: what each
   *  channel is multiplied by (default 1), after what is taken off it first (`black`: a hazy photograph's veil). */
  gain?: number | [number, number, number];
  black?: number | [number, number, number];
  /** What it is laid on. Later photographs lie over earlier ones. */
  on: PhotoPatch[];
}

export interface Space {
  id: string;
  name: string;
  rooms: SpaceRoom[];
  doors: SpaceDoor[];
  walls: SpaceWall[];
  pins: SpacePin[];
  photos?: SpacePhoto[];
  /** Museums (rooms.json ids) that hold works this one also lists: a work they hold too hangs there, so it does
   *  not fill a wall here (a room's own `works` do). */
  lentTo?: string[];
}

// The Louvre, Denon wing, first floor: the rooms of Italian painting and of the large French canvases.
//
// Plan: OpenStreetMap's indoor survey in the building's own frame (u along the Grande Galerie, v across it:
// node scripts/osm-rooms.mjs 48.8585,2.3300,48.8640,2.3410 1 "Grande Galerie"), here x = u + 20.8,
// z = −v − 121.6. From it: where the rooms stand, their lengths, their doors. The Grande Galerie, 269 m, along
// the Seine; at its east end the Salon Carré; off its north wall, two doors into the Salle des États (the Wedding
// at Cana on a wall of its own at the north end, a passage round each end of it to the Salon Denon); Denon between
// the Salle Mollien to the west and the Salle Daru to the east (two doors each side, a painting between them); the
// Salle des Sept-Mètres north of the Grande Galerie's east end. Doors to the stairs (Daru, Mollien), to the Galerie
// d'Apollon and to the Spanish rooms stay shut.
//
// The Salon Carré's heights: five photographs of its ceiling whose lenses are on record, fitted together
// (scripts/fit-photo.mjs): the walls 10.5 m to the foot of the gilt attic, the cornice's top at 13.9 m (the
// Louvre: "ce plafond situé à quatorze mètres de hauteur"), the coves reaching 5.4 m in and rising to a skylight
// of ten panes by five at 18 m. Its ceiling (Duban, 1849–51; Simart's stucco figures of the arts) is those
// photographs, laid on the coves and the attic from where each was taken.
//
// The Salon Denon: square under its vault (a photograph straight up shows it so; the survey's outline is a
// tenth longer east to west), three windows on the Cour Napoléon, a band of round-headed windows above its
// bracketed cornice and the painted vault over them. Which of the vault's four scenes is over which wall is
// taken from where the sun fell in that photograph, not from a plan.
//
// Widths and heights: from photographs (Wikimedia Commons, 2018–2026), against a ruler in each. The survey's
// outline of the Grande Galerie is 12.5 m across and of the red rooms 17 to 18 m: the building's, with its walls
// and the terrace before the red rooms. A visitor standing in the Grande Galerie gives about 9.9 m between the
// walls, 7.75 m to the cornice the round vault springs from, columns of 5 m on pedestals of 1.25 m; the
// Coronation of Napoleon (canvas 6.21 m high) and the Intervention of the Sabine Women (3.85 m) on the Salle
// Daru's wall give 9.85 m to its cornice and about 12.6 m across. The Salle des États, from two photographs of
// one phone (its lens on record) at two distances, scaled by the Mona Lisa's own panel (0.77 m high): 18.1 m
// between the hanging walls, 12.9 m to the cornice, glass of eleven panes 11.6 m across, her wall's surround
// 10.6 by 8.6 m (built 9.6 by 7.9, by eye beside the photographs). Each within a tenth or so: no measured section of these rooms is published.
//
// Look: the same photographs. Floors of pale oak in chequered panels of slanting boards (a lane of chevrons down
// the Grande Galerie). The Grande Galerie: grey fabric panels over a plinth of red-brown marble, a frieze of
// grey marble under a white and gilt cornice, a round cream vault glazed along its crown, cut by arches on paired
// marble columns (pale grey toward the Salon Carré, red-brown further west) on ochre pedestals, bays of white
// marble with a niche beside them; great round grey sofas. The Salle des États (2019): midnight blue, a ceiling of
// glass, the Mona Lisa behind glass on a wall of her own in a surround of pale stone. Mollien and Daru: dark red
// panels over a black plinth, a gilt cornice, red coves painted with gilt scrollwork round a long skylight of
// small panes in dark bars, doors cased in black, black leather daybeds, two rows of great canvases. The Salon
// Denon: red under a painted vault with round-headed windows. The Salon Carré: pale walls under a gilt attic and
// a cove of white stucco figures on blue and gold. The Sept-Mètres: cream, its works on walls that stand out
// from one side, each in a frame of grey stone.
//
// The Grande Galerie's arches: eight on columns with a plain band of vault between each two, nine bays, as the
// gallery is described; their exact places are not published: evenly spaced here, two moved some 2.5 m to clear
// a door. Its niches hold statues; here they are empty. The red rooms' painted coves are one photographed
// cartouche (the crowned eagle) repeated; some of the real ones hold a painter's name instead.
//
// Not known: the free-standing walls of the Salon Carré and the Sept-Mètres are placed by eye.
const DAY = { spot: "#fff3e2", ambient: "#f1eee8" };
const GLASS = "#f3f5f6";
// (daylit rooms: the spots only lift the pictures a little, without a pool on the wall)
const SOFT = { level: 0.3, penumbra: 1 };
const RED = "#6c4a49";
const BLACK_PLINTH = { height: 0.5, color: "#211e1d" };
const CORD = { kind: "cord" as const, out: 1.0, height: 0.55 };
const RAIL = { kind: "rail" as const, out: 0.95, height: 0.9 };
const STONE = "#b3ab9c";
const RED_ROOM: SpaceRoom["look"] = {
  wall: RED, ground: "damier", trim: "#3a2a22", ceiling: "#643029", light: DAY,
  room: {
    wallFinish: "panel", panelSeams: { every: 2.4, across: 5.4 }, arches: undefined, coveRadius: 2.3, coveRise: 3.2, gilt: "#94805a", pearls: "#cfc3a4",
    glassHalfWidth: 3.7, glazing: { bars: "#26272a", heavy: [4, 4], pane: 0.62 }, daylight: "#d5e0e8",
    daylightLevel: 1.55, dado: BLACK_PLINTH, giltCornice: true,
    coveArt: { kind: "arabesque", color: "#8f6f38", every: 5.2 }, guard: CORD, doorCase: "#1b1918",
    noTrack: true, spot: SOFT, wallWash: 0.34, even: 0.5, furniture: "daybed",
  },
};
const GREY_MARBLE = "#b9aaa6";
const RED_MARBLE = "#6b4640";
const LOUVRE_DENON: Space = {
  id: "louvre-denon",
  name: "The Louvre · Denon wing, first floor",
  rooms: [
    {
      id: "salon-carre", name: "Salon Carré", no: "708",
      x0: 134.9, x1: 159.0, z0: 17.6, z1: 33.4, h: 10.5, style: "salon", seatEvery: 12,
      look: {
        wall: "#b7bcc2", ground: "damier", trim: "#cbbf9f", ceiling: "#8f8364", light: DAY,
        frame: { style: "tabernacle", width: 0.11 },
        room: {
          wallFinish: "panel", panelSeams: { every: 1.5, across: 6.9 }, arches: undefined, coveRadius: 5.05, coveRise: 4.1,
          glazing: { bars: "#3a3d42", pane: [0.96, 1.31], heavy: [5, 5] }, daylight: GLASS, daylightLevel: 1.7,
          attic: { height: 3.4, color: "#8d7c52", panel: 2.0 },
          coveArt: { kind: "stucco", color: "#b3a06a", ground: "#56606e" }, giltCornice: true, guard: CORD,
          gilt: "#b3a27c", lightBeam: { height: 7.3, out: 1.0, color: "#d9dee2" },
          doorCase: "#c9bfae", doorLeaf: "#806c55", noTrack: true, spot: SOFT, wallWash: 0.14, even: 0.66, furniture: "wave-sofa",
        },
      },
    },
    {
      id: "grande-galerie", name: "Grande Galerie", no: "710 · 712 · 716",
      x0: -135.0, x1: 133.6, z0: 22.5, z1: 32.4, h: 7.75, style: "palace", bay: 30, from: "e", seatEvery: 15,
      arches: [
        { at: 118.7, plain: true }, { at: 103.8, marble: GREY_MARBLE }, { at: 88.9, plain: true }, { at: 73.9, marble: GREY_MARBLE },
        { at: 57.3, plain: true }, { at: 41.5, marble: GREY_MARBLE }, { at: 27.9, plain: true }, { at: 14.2, marble: RED_MARBLE },
        { at: 0.1, plain: true }, { at: -13.9, marble: RED_MARBLE }, { at: -29.7, plain: true }, { at: -45.5, marble: RED_MARBLE },
        { at: -60.4, plain: true }, { at: -75.3, marble: RED_MARBLE }, { at: -90.3, plain: true }, { at: -105.2, marble: RED_MARBLE },
        { at: -120.1, plain: true },
      ],
      look: {
        wall: "#978b84", ground: "damier", floor: "#5d4c37", trim: "#e7e4dc", ceiling: "#d9d3ca", light: DAY,
        room: {
          vault: "barrel", wallFinish: "panel", panelSeams: { every: 1.3 }, arches: undefined, glassHalfWidth: 3.8,
          panes: [12, 3], glazing: { bars: "#dcd8cf", heavy: [3, 3], pane: 0.75 }, vaultEdge: "#b8a88a", daylight: "#e9f0f4", daylightLevel: 1.3, floorLane: 2.8,
          dado: { height: 0.47, color: "#6c544c" }, hangers: "#4f4842", frieze: { height: 0.68, color: "#b9b5b0" },
          marble: GREY_MARBLE, pedestal: { height: 1.25, color: "#77644f" }, archStone: "#aaa8a5",
          nicheBays: "#dcd8cf", gilt: "#a4936e", guard: CORD, noTrack: true, spot: SOFT, wallWash: 0.16, even: 0.62,
          furniture: "lobed-borne",
        },
      },
    },
    {
      id: "sept-metres", name: "Salle des Sept-Mètres", no: "709",
      x0: 121.3, x1: 130.5, z0: -17.2, z1: 20.9, h: 7.75, style: "impressionist", bay: 19, from: "s",
      look: {
        wall: "#dbd0bf", ground: "chevron", floor: "#7d6442", trim: "#8f8c80", ceiling: "#efece4", light: DAY,
        frame: { style: "tabernacle", width: 0.1 },
        room: {
          ceiling: "vault", wallFinish: "plaster", coveRadius: 1.95, coveRise: 1.9, glassHalfWidth: 2.0, hangers: "#3a3732",
          glazing: { bars: "#f4f2ec", heavy: [4, 3], pane: 0.53 }, daylight: GLASS, daylightLevel: 1.6, dado: { height: 0.32, color: "#96938a", plain: true }, guard: RAIL,
          noTrack: true, spot: SOFT, wallWash: 0.16, even: 0.5, furniture: "museum",
        },
      },
    },
    {
      id: "salle-des-etats", name: "Salle des États", no: "711",
      x0: 42.95, x1: 61.05, z0: -17.7, z1: 20.0, h: 12.9, style: "museum", rows: 2, seatEvery: 0,
      look: {
        wall: "#505962", ground: "damier", floor: "#a37b53", trim: STONE, ceiling: "#f1efe9", light: DAY,
        frame: { style: "baroque", color: "#d3a64e", width: 0.13, metalness: 1, roughness: 0.3 },
        room: {
          ceiling: "vault", wallFinish: "panel", panelSeams: { every: 2.2, across: 5.8 }, coveRadius: 3.25, coveRise: 1.9,
          glassHalfWidth: 5.8, glazing: { bars: "#77756c", pane: [1.055, 1.18] }, daylight: "#eef1ea",
          daylightLevel: 1.5, dado: { height: 0.45, color: "#b0a897", plain: true }, guard: RAIL, noTrack: true, spot: SOFT,
          wallWash: 0.3, even: 0.6,
          furniture: "museum",
        },
      },
    },
    {
      id: "salon-denon", name: "Salon Denon", no: "701",
      x0: 41.4, x1: 65.0, z0: -44.0, z1: -20.4, h: 11.4, style: "salon", rows: 2,
      look: {
        ...RED_ROOM, ceiling: "#3c3a3a",
        room: {
          ...RED_ROOM!.room, vault: "cloister", coveRadius: 8.6, coveRise: 6.5, brackets: true,
          attic: { height: 4.6, color: "#2b2523", setback: 2.6 },
          coveArt: { kind: "mural", color: "#b8924a", ground: "#4a4640" }, daylightLevel: 1.5, wallWash: 0.2, even: 0.45,
        },
      },
    },
    {
      id: "salle-mollien", name: "Salle Mollien", no: "700",
      x0: -9.2, x1: 39.0, z0: -36.3, z1: -23.7, h: 10.0, style: "salon", bay: 24, from: "e", rows: 2, seatEvery: 9,
      look: RED_ROOM,
    },
    {
      id: "salle-daru", name: "Salle Daru", no: "702",
      x0: 67.4, x1: 119.0, z0: -36.3, z1: -23.7, h: 10.0, style: "salon", bay: 26, from: "w", rows: 2, seatEvery: 9,
      look: RED_ROOM,
    },
  ],
  doors: [
    // in from the Salle Duchâtel, as one comes from the Daru staircase
    { room: "salon-carre", to: null, side: "n", at: 153.9, w: 2.6, h: 5.6, entrance: true },
    { room: "salon-carre", to: null, side: "e", at: 25.5, w: 2.6, h: 5.6 },
    { room: "salon-carre", to: "grande-galerie", side: "w", at: 27.45, w: 3.2, h: 6.2 },
    { room: "grande-galerie", to: "sept-metres", side: "n", at: 125.8, w: 2.6, h: 4.8 },
    { room: "grande-galerie", to: "salle-des-etats", side: "n", at: 57.3, w: 2.8, h: 5.0 },
    { room: "grande-galerie", to: "salle-des-etats", side: "n", at: 46.2, w: 2.8, h: 5.0 },
    { room: "grande-galerie", to: null, side: "n", at: -18.3, w: 2.4, h: 4.6 },
    { room: "grande-galerie", to: null, side: "w", at: 27.45, w: 3.4, h: 6.2, arch: true },
    { room: "sept-metres", to: null, side: "n", at: 127.4, w: 2.2, h: 4.4 },
    { room: "salle-des-etats", to: "salon-denon", side: "n", at: 51.75, w: 5.2, h: 6.0 },
    { room: "salon-denon", to: "salle-mollien", side: "w", at: -26.5, w: 2.0, h: 5.6 },
    { room: "salon-denon", to: "salle-mollien", side: "w", at: -33.5, w: 2.0, h: 5.6 },
    { room: "salon-denon", to: "salle-daru", side: "e", at: -26.5, w: 2.0, h: 5.6 },
    { room: "salon-denon", to: "salle-daru", side: "e", at: -33.5, w: 2.0, h: 5.6 },
    // the Salon Denon's three windows on the Cour Napoléon
    { room: "salon-denon", to: null, side: "n", at: 46.2, w: 2.3, h: 5.4, window: true },
    { room: "salon-denon", to: null, side: "n", at: 53.2, w: 2.3, h: 5.4, window: true },
    { room: "salon-denon", to: null, side: "n", at: 60.2, w: 2.3, h: 5.4, window: true },
    // and one each side, where the pavilion stands out north of the red rooms
    { room: "salon-denon", to: null, side: "w", at: -40.3, w: 2.3, h: 5.4, window: true },
    { room: "salon-denon", to: null, side: "e", at: -40.3, w: 2.3, h: 5.4, window: true },
    { room: "salle-mollien", to: null, side: "w", at: -30.0, w: 3.0, h: 5.6 },
    { room: "salle-daru", to: null, side: "e", at: -30.0, w: 3.4, h: 6.2, arch: true },
  ],
  walls: [
    // the wall the Wedding at Cana hangs on, a passage round each end of it to the Salon Denon
    { id: "cana", room: "salle-des-etats", x0: 45.6, x1: 58.2, z0: -14.9, z1: -14.1, h: 10.0, portal: true, hang: true },
    // the Mona Lisa's, facing it across the room (Venetian pictures on its back)
    { id: "mona", room: "salle-des-etats", x0: 47.0, x1: 56.6, z0: 8.6, z1: 9.8, h: 7.9, portal: true, hang: true },
    // the Sept-Mètres: walls standing out from the east side, each in a frame of grey stone
    { id: "sept-1", room: "sept-metres", x0: 125.9, x1: 130.5, z0: 11.5, z1: 12.0, h: 7.6, portal: true, hang: true },
    { id: "sept-2", room: "sept-metres", x0: 125.9, x1: 130.5, z0: 4.0, z1: 4.5, h: 7.6, portal: true, hang: true },
    { id: "sept-3", room: "sept-metres", x0: 125.9, x1: 130.5, z0: -3.5, z1: -3.0, h: 7.6, portal: true, hang: true },
    { id: "sept-4", room: "sept-metres", x0: 125.9, x1: 130.5, z0: -11.0, z1: -10.5, h: 7.6, portal: true, hang: true },
    // the Salon Carré: tall panels standing out from the long walls
    { id: "carre-1", room: "salon-carre", x0: 142.6, x1: 143.1, z0: 17.6, z1: 22.4, h: 5.6, hang: true },
    { id: "carre-2", room: "salon-carre", x0: 147.6, x1: 148.1, z0: 17.6, z1: 22.4, h: 5.6, hang: true },
    { id: "carre-3", room: "salon-carre", x0: 142.6, x1: 143.1, z0: 28.6, z1: 33.4, h: 5.6, hang: true },
    { id: "carre-4", room: "salon-carre", x0: 150.4, x1: 150.9, z0: 28.6, z1: 33.4, h: 5.6, hang: true },
  ],
  pins: [
    { work: "paolo-veronese/the-wedding-at-cana-veronese", room: "salle-des-etats", wall: "cana", side: "s" },
    { work: "leonardo-da-vinci/mona-lisa", room: "salle-des-etats", wall: "mona", side: "n", shrine: true },
    { work: "jacques-louis-david/the-coronation-of-napoleon", room: "salle-daru", side: "n", at: 93 },
    { work: "jacques-louis-david/the-intervention-of-the-sabine-women", room: "salle-daru", side: "n", at: 108 },
    { work: "jacques-louis-david/oath-of-the-horatii", room: "salle-daru", side: "s", at: 108 },
    { work: "theodore-gericault/the-raft-of-the-medusa", room: "salle-mollien", side: "s", at: 20 },
    { work: "eugene-delacroix/liberty-leading-the-people", room: "salle-mollien", side: "s", at: 5 },
    { work: "eugene-delacroix/the-death-of-sardanapalus", room: "salle-mollien", side: "n", at: 9 },
  ],
  photos: [
    // the Salon Carré's ceiling, each side's own photograph over a neighbour's laid as its twin (the four sides
    // are alike but for their figures and names). First, under the others:
    // west side (Architecture, over the door to the Grande Galerie), wide: under the closer one of it below
    {
      room: "salon-carre", by: "Sumit Surai, CC BY-SA 4.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/1/12/Salon_Carr%C3%A9_Ceiling.jpg", size: [4314, 2600],
      eye: [142.753, 1.6, 25.647], yaw: 1.552, pitch: 1.191, roll: -0.014, fov: 42.539, gain: [1.17, 1.17, 1.18], black: [-0.048, -0.03, -0.009],
      // (it also shows the near ends of the long sides, with the round shields of the corners)
      on: [{ side: "s", part: "attic" }, { side: "n", part: "attic" }, { side: "s", part: "attic", turned: true }, { side: "n", part: "attic", turned: true }, { side: "w", part: "attic" }, { side: "w", part: "cove" }, { side: "e", part: "attic", turned: true }, { side: "e", part: "cove", turned: true }],
    },
    // south side (Painting), and under the north side's
    {
      room: "salon-carre", by: "Fernando Losada Rodríguez, CC BY-SA 4.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/5/56/Techos_%28Murillo%29.003_-_Louvre_%28Paris%29.jpg", size: [5152, 3864],
      eye: [152.215, 1.6, 24.39], yaw: 2.675, pitch: 0.999, roll: -0.363, fov: 55.5, gain: [2.43, 2.22, 2.59], black: [0.003, 0.02, 0.015],
      // (its row of painters' names carried on to the corners it does not reach)
      on: [{ side: "s", part: "attic", shift: 2.14 }, { side: "s", part: "attic", shift: -2.14 }, { side: "s", part: "attic", relief: 0.14 }, { side: "s", part: "cove", relief: 0.55 }, { side: "n", part: "attic", turned: true }, { side: "n", part: "cove", turned: true }],
    },
    // north side (Music; Van Dyck, Leonardo and Michelangelo among its names)
    {
      room: "salon-carre", by: "Nathanael Burton, CC BY-SA 2.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/d/df/Verri%C3%A8re_du_Salon_Carr%C3%A9_du_Louvre_%2815141165734%29.jpg", size: [4160, 2340],
      eye: [148.077, 1.6, 30.86], yaw: 0.056, pitch: 0.853, roll: 0.038, fov: 38.2, gain: [0.72, 0.74, 0.93], black: [-0.015, 0, 0.022],
      on: [{ side: "n", part: "attic", shift: 2.14 }, { side: "n", part: "attic", shift: -2.14 }, { side: "n", part: "attic", relief: 0.14 }, { side: "n", part: "cove", relief: 0.55 }],
    },
    // west side again, closer; and the east side's attic as its twin
    {
      room: "salon-carre", by: "Gary Todd, CC0",
      src: "https://upload.wikimedia.org/wikipedia/commons/a/aa/Ceiling_of_the_Salon_Carr%C3%A9_%2828006313000%29.jpg", size: [5184, 3456],
      eye: [142.399, 1.6, 25.647], yaw: 1.566, pitch: 1.13, roll: -0.008, fov: 34.363, gain: 0.85,
      on: [{ side: "w", part: "attic", relief: 0.14 }, { side: "w", part: "cove", relief: 0.55 }, { side: "e", part: "attic", turned: true, relief: 0.14 }],
    },
    // east side (Sculpture): its cove
    {
      room: "salon-carre", by: "Gary Todd, CC0",
      src: "https://upload.wikimedia.org/wikipedia/commons/6/65/Ceiling_of_the_Salon_Carr%C3%A9_%2828183816982%29.jpg", size: [5184, 3456],
      eye: [149.367, 1.6, 25.937], yaw: -1.548, pitch: 1.015, roll: 0.02, fov: 28.304, gain: [1.05, 1.1, 1.09], black: [0.063, 0.051, 0.028],
      on: [{ side: "e", part: "cove", relief: 0.55 }],
    },
    // from the middle of the floor, straight up: the frame round the glass, and the four corners, where the
    // figures holding the shields stand out from the vault (two sides' photographs would each show half of one)
    {
      room: "salon-carre", by: "APK, CC BY-SA 4.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/b/b0/Salon_Carr%C3%A9_ceiling.jpg", size: [1536, 2048],
      eye: [147.104, 1.7, 25.437], yaw: 1.573, pitch: 1.559, roll: 0, fov: 71.6, gain: [1.28, 1.91, 2.67], black: [-0.023, -0.013, -0.007],
      on: [
        { side: "n", part: "frame" }, { side: "s", part: "frame" }, { side: "w", part: "frame" }, { side: "e", part: "frame" },
        { side: "n", part: "cove", ends: 1.9, t: [0.3, 1], relief: 0.5 }, { side: "s", part: "cove", ends: 1.9, t: [0.3, 1], relief: 0.5 },
        { side: "w", part: "cove", ends: 1.9, t: [0.3, 1], relief: 0.5 }, { side: "e", part: "cove", ends: 1.9, t: [0.3, 1], relief: 0.5 },
      ],
    },
    // the red rooms' coves (Alexandre Denuelle's painting, 1863): one eagle under its crown, three swings of the
    // garland wide, repeated along both rooms (the real ones have painters' names in some of the cartouches)
    ...["salle-daru", "salle-mollien"].map((room) => ({
      room, by: "Kapsuglan, CC BY-SA 4.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/0/07/Paris_Mus%C3%A9e_du_Louvre_Salle_Daru_%28salle_75%29_d%C3%A9tail_b.jpg", size: [4000, 2672] as [number, number],
      tile: { corners: [[205, 2300], [3644, 2278], [3638, 92], [200, 42]] as [[number, number], [number, number], [number, number], [number, number]], every: 5.2 },
      gain: [0.427, 0.426, 0.218] as [number, number, number], black: [-0.045, -0.012, 0.002] as [number, number, number],
      on: (["n", "s", "w", "e"] as const).map((side) => ({ side, part: "cove" as const })),
    })),
    // the Salon Denon's vault (Charles-Louis Müller's four scenes of the arts under the kings, 1863–66; the eagles
    // and palms of its corners; its windows and the figures between them), from the middle of the floor
    {
      room: "salon-denon", by: "Sini Merikallio, CC BY-SA 2.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/c/c2/Ceiling_of_the_Salon_Denon%2C_Louvre_2011.jpg", size: [5457, 3642],
      eye: [52.899, 1.6, -32.397], yaw: 1.571, pitch: 1.574, roll: 0, fov: 101.9, gain: 0.8,
      on: [
        { side: "n", part: "attic", plain: true }, { side: "s", part: "attic", plain: true },
        { side: "w", part: "attic", plain: true }, { side: "e", part: "attic", plain: true },
        { side: "n", part: "cove" }, { side: "s", part: "cove" }, { side: "w", part: "cove" }, { side: "e", part: "cove" },
        { side: "n", part: "top" },
      ],
    },
  ],
};

// The National Gallery, London: the Barry Rooms and the rooms round them, main floor (Level 2).
//
// Plan: the gallery's own printed map (its download, October 2026), measured on the page and scaled by the survey
// of the building in OpenStreetMap; x east, z south, from the north-west corner of Room 32. Doors as the map draws
// them. Room 32 (E. M. Barry, 1876) opens through a screen of four black columns on Room 37, one of the four arms
// about the domed octagon, Room 36; Room 35 is the east arm, 38 the west, 40 the south one, whose door leads on to
// the Wohl Galleries (45, 44, 43). Room 34 runs beside them from the octagon-cornered Room 33. West of 38, Room 39
// and the Central Hall, the way in from the portico (its screen of three glazed doors).
//
// Room 36's measures: five photographs of its dome, their lenses unknown, fitted together with one straight up:
// 12.3 m between its walls, the corners cut off 2.2 m along each, 6.6 m to the top of the entablature, the arches'
// crowns at 9.3 m, the panelled ring from 11.8 to 13.6 m and the glass closing at 16.9 m. Its dome (the painted
// ring, the spandrels with their bronze heads, the glass) is the photograph from the middle of the floor, laid on
// all of these. The arms: 8.8 m wide under a round vault, coffered to either side of its glass. The other rooms'
// heights are judged from photographs against these, not measured: Room 32's cornice is level with its screen.
//
// Look: photographs on Wikimedia Commons, 2014 to 2025. Crimson damask, black skirtings, oak strips with iron
// gratings; 32 red and salmon lunettes under a white lantern (as restored in 2020); 34 blue-grey damask under
// brown and gilt lunettes; 33 dark blue under white; the Wohl galleries grey-brown under white vaults. No
// photograph was found of 39, 41 and 46: their looks are taken from the rooms beside them.
//
// Works: what the gallery's site lists in each room (December 2026), as far as this collection holds it (the very
// picture: a private loan is left out, not stood in for by another museum's version of the subject).
const NG_BLACK = { height: 0.5, color: "#1b1a19" };
const NG_CORD = { kind: "cord" as const, out: 0.75, height: 0.55, color: "#33473a", posts: "#24211f" };
const NG_STONE = "#aaa492";
const NG_GREEN = "#46524a";
const NG_GILT = "#c39a4c";
const NG_FRAME = { style: "baroque" as const, color: "#c99b48", width: 0.12, metalness: 1, roughness: 0.34 };
const NG_LIGHT = { spot: "#fff6ea", ambient: "#efede8" };
/** Oak strips, honey brown. */
const NG_OAK = "#957a54";
const NG_BASE = {
  ceiling: "vault" as const, wallFinish: "damask" as const, arches: undefined, dado: NG_BLACK, guard: NG_CORD, noTrack: true,
  spot: { level: 0.45, penumbra: 1 }, wallWash: 0.26, furniture: "gallery-bench" as const, daylight: "#eef3f4", daylightLevel: 1.45,
  gilt: NG_GILT, marble: "#1f2624", doorCase: "#1d1b1b", doorLeaf: "#3b2a1f", floorRoughness: 0.2,
};
const NG_ORDER = { height: 1.1, color: NG_STONE, frieze: NG_GREEN };
/** Rooms 35, 37, 38 and 40: the four arms of the Barry Rooms. */
const NG_ARM: RoomLook = {
  wall: "#853f39", ground: "oak-light", floor: NG_OAK, trim: NG_STONE, ceiling: "#d9cfae", light: NG_LIGHT, frame: NG_FRAME,
  room: {
    ...NG_BASE, vault: "barrel", glassHalfWidth: 3.35, panes: [9, 5], glazing: { bars: "#5b513c" }, entablature: NG_ORDER,
    coffers: { ground: "#5a1f26", stone: "#a49e8b", panel: "#9d9078" }, daylightLevel: 1.05,
  },
};
/** The Wohl galleries (43, 44, 45): grey-brown panels under shallow white vaults lit from their flanks. */
const NG_WOHL: RoomLook = {
  wall: "#6f6963", ground: "oak-light", floor: NG_OAK, trim: "#d9d6d1", ceiling: "#dddbd8", light: NG_LIGHT, frame: NG_FRAME,
  room: {
    ...NG_BASE, wallFinish: "panel", panelSeams: { every: 1.9 }, vault: "barrel", coveRise: 2.5, glassHalfWidth: 3.2,
    flankLights: { every: 4.65 }, glazing: { bars: "#cfcac0" }, entablature: { height: 0.95, color: "#d2cfca", frieze: "#d2cfca", plain: true },
    hungTrack: { inset: 2.0, y: 0.35 }, doorCase: "#22302b", daylightLevel: 1.35,
  },
};
const NG_GRATES = { out: 1.25, w: 0.8, l: 1.9 };
const NG_RELIEF = {
  by: "DiscoA340, CC BY-SA 4.0",
  src: "https://upload.wikimedia.org/wikipedia/commons/6/6f/National_Gallery%2C_London_%2829_December_2023%29_13.jpg", size: [6000, 4000] as [number, number],
  pitch: 0.624, roll: -0.013, fov: 44.773, gain: 1.3,
};
const NATIONAL_GALLERY: Space = {
  id: "national-gallery-barry",
  name: "The National Gallery · Barry Rooms, Level 2",
  lentTo: ["tate", "tate-britain", "tate-modern"],
  rooms: [
    {
      id: "central-hall", name: "Central Hall",
      x0: -18.0, x1: -5.97, z0: 17.18, z1: 35.5, h: 6.6, style: "salon", from: "s", seatEvery: 9,
      gratings: { out: 1.35, w: 0.95, l: 2.3, every: 4.4 },
      screen: { side: "s", at: [-16.14, -13.37, -10.59, -7.82], marble: "#5a2f2a", pale: "#d6d0c4", text: "VICTORIAE REGNANTIS.ANNO.L.AVCTA.EST.HAEC.PINACOTHECA" },
      look: {
        wall: "#96483d", ground: "oak-light", floor: "#a58d68", trim: "#b3a988", ceiling: "#e4e3de", light: NG_LIGHT, frame: NG_FRAME,
        room: {
          ...NG_BASE, coveRadius: 2.5, coveRise: 1.7, entablature: { height: 1.1, color: "#aca58f", frieze: "#747863" },
          coveArt: { kind: "ribs", color: "#94704a", ground: "#a87a48", every: 1.85 }, lantern: { height: 2.2, color: "#efece4" },
          doorCase: "#4a2a26", doorLeaf: "#5e3b26", daylightLevel: 1.6,
        },
      },
      only: true, works: [
        "bartolome-esteban-murillo/portrait-of-don-justino-de-neve-q26706590", "eugene-delacroix/portrait-of-louis-auguste-schwiter",
        "gerard-van-honthorst/elizabeth-stuart-queen-of-bohemia-q26707847", "gustav-klimt/portrait-of-hermine-gallia-q26713913",
        "paolo-veronese/portrait-of-a-gentleman-of-the-soranzo-family-q73284061", "thomas-lawrence/portrait-of-queen-charlotte-lawrence",
        "thomas-lawrence/the-red-boy",
      ],
    },
    {
      id: "room-39", name: "Room 39", no: "39", x0: -5.36, x1: -0.3, z0: 22.37, z1: 31.0, h: 5.4, style: "salon",
      look: {
        wall: "#66705f", ground: "oak-light", floor: NG_OAK, trim: "#cfc8b6", ceiling: "#dedbd2", light: NG_LIGHT, frame: NG_FRAME,
        room: { ...NG_BASE, coveRadius: 0.9, glazing: { bars: "#d9d5c8", pane: 0.6 }, entablature: { height: 0.7, color: "#c6bea9", frieze: "#8f937d" }, daylightLevel: 1.3 },
      },
      works: [
        "arnold-bocklin/a-cliff-face-q26706636", "johan-christian-dahl/the-lower-falls-of-the-labrofoss-q119040305",
        "edgar-degas/promenade-beside-the-sea-q26706646", "christoffer-wilhelm-eckersberg/view-of-the-forum-in-rome",
        "caspar-david-friedrich/winter-landscape-q18602470",
      ],
    },
    { id: "room-38", name: "Room 38", no: "38", x0: 0.3, x1: 9.85, z0: 22.27, z1: 31.11, h: 6.6, axis: "x", air: 0.6, style: "salon", gratings: NG_GRATES, look: NG_ARM,
      works: [
        "lawrence-alma-tadema/after-the-audience-q129537215",
        "jacques-louis-david/portrait-of-the-comtesse-vilain-xiiii-and-her-daughter-louise-q26531795",
        "eugene-delacroix/christ-on-the-cross-q26693126", "paul-delaroche/the-execution-of-lady-jane-grey",
        "theodore-gericault/a-horse-frightened-by-lightning-q26708040", "francisco-goya/don-andres-del-peral-q26713620",
        "francisco-goya/portrait-of-the-duke-of-wellington-goya", "jean-auguste-dominique-ingres/angelica-saved-by-ruggiero-q26493286",
        "jean-auguste-dominique-ingres/portrait-of-madame-moitessier", "jean-auguste-dominique-ingres/monsieur-de-norvins-q26507055",
        "adolph-menzel/blind-man-s-buff-q131990899",
      ] },
    {
      id: "room-36", name: "Room 36", no: "36", x0: 10.95, x1: 23.25, z0: 20.54, z1: 32.84, h: 6.6, corner: 2.2, style: "salon", seatEvery: 0,
      look: { ...NG_ARM, ground: "inlay", floor: undefined, room: { ...NG_ARM.room, vault: "dome", coffers: { ground: "#642a25", stone: "#a49e8b", panel: "#9d9078" }, guard: undefined, daylightLevel: 1.5 } },
      only: true, works: [
        "claude-lorrain/the-embarkation-of-the-queen-of-sheba", "j-m-w-turner/dido-building-carthage", "j-m-w-turner/dutch-boats-in-a-gale",
        "claude-lorrain/landscape-with-the-marriage-of-isaac-and-rebecca-q26503950",
      ],
    },
    { id: "room-37", name: "Room 37", no: "37", x0: 12.68, x1: 21.52, z0: 11.76, z1: 19.45, h: 6.6, axis: "z", air: 0.32, style: "salon", gratings: NG_GRATES, look: NG_ARM,
      only: true, works: [
        "pompeo-batoni/portrait-of-richard-milles", "bernardo-bellotto/the-fortress-of-konigstein-from-the-north", "canaletto/eton-college-painting",
        "canaletto/interior-of-the-rotunda-at-ranelagh", "louis-jean-francois-lagrenee/maternal-affection-q119011878",
        "giovanni-paolo-panini/roman-ruins-with-figures-q26689437", "giovanni-paolo-panini/the-lottery-in-piazza-di-montecitorio",
        "francisco-goya/the-bewitched-man",
      ] },
    {
      id: "room-32", name: "Room 32 · The Julia and Hans Rausing Room", no: "32", x0: 0.3, x1: 33.7, z0: 0.3, z1: 11.16, h: 6.6, style: "salon", rows: 2, seatEvery: 8,
      gratings: { ...NG_GRATES, every: 8.35 },
      look: {
        wall: "#742c36", ground: "oak-light", floor: NG_OAK, trim: NG_STONE, ceiling: "#e2e0de", light: NG_LIGHT, frame: NG_FRAME,
        room: {
          ...NG_BASE, coveRadius: 2.3, coveRise: 2.7, giltCornice: true, entablature: { height: 1.1, color: "#b9b29f", frieze: "#343b31" }, hungTrack: { inset: 2.75, y: 2.15 },
          coveArt: { kind: "lunettes", color: "#d9c08a", ground: "#d2866a", dark: "#8e2320", inner: "#274036", every: 3.1, glow: 0.3 },
          lantern: { height: 2.3, color: "#e9e6e2", arches: 7.2 }, daylightLevel: 1.55,
        },
      },
      works: [
        "caravaggio/boy-bitten-by-a-lizard", "caravaggio/salome-with-the-head-of-john-the-baptist-caravaggio-london",
        "caravaggio/supper-at-emmaus-caravaggio-london", "ludovico-carracci/susannah-and-the-elders-q26689425",
        "pietro-da-cortona/saint-cecilia-q26705751", "domenichino/saint-john-the-evangelist-domenichino",
        "artemisia-gentileschi/self-portrait-as-saint-catherine-of-alexandria", "orazio-gentileschi/the-finding-of-moses-orazio-gentileschi",
        "luca-giordano/perseus-turning-phineas-and-his-followers-to-stone-q26708438", "guercino/elijah-fed-by-ravens-q26706045",
        "guercino/the-cumaean-sibyl-with-a-putto-q26708412", "guercino/the-incredulity-of-saint-thomas-q26706678",
        "guido-reni/lot-and-his-daughters-leaving-sodom-q26705902", "guido-reni/susannah-and-the-elders-q26713628",
        "guido-reni/the-adoration-of-the-shepherds-q26705664", "guido-reni/the-rape-of-europa-reni",
        "salvator-rosa/landscape-with-mercury-and-the-dishonest-woodman-q26708028", "salvator-rosa/witches-at-their-incantations-q26706199",
      ],
    },
    {
      id: "room-33", name: "Room 33", no: "33", x0: 34.3, x1: 45.6, z0: 0.3, z1: 11.15, h: 6.2, corner: 1.95, air: 0.4, style: "salon",
      look: {
        wall: "#36434f", ground: "oak-light", floor: NG_OAK, trim: "#d6d4cf", ceiling: "#dddcd9", light: NG_LIGHT, frame: NG_FRAME,
        room: {
          ...NG_BASE, wallFinish: "panel", panelSeams: { every: 1.6 }, coveRadius: 2.6, coveRise: 2.2,
          entablature: { height: 1.0, color: "#d3d1cc", frieze: "#d3d1cc", plain: true }, lantern: { height: 1.9, color: "#dddcd9" }, hungTrack: { inset: 2.0, y: 0.35 }, daylightLevel: 1.5,
        },
      },
      works: [
        "canaletto/a-regatta-on-the-grand-canal", "canaletto/the-stonemason-s-yard", "canaletto/piazza-san-marco-looking-east-from-the-north-west-corner-q19660444",
        "canaletto/piazza-san-marco-looking-east-from-the-south-west-corner-q19660445",
        "canaletto/venice-the-basin-of-san-marco-on-ascension-day-q19660452",
        "canaletto/venice-the-doge-s-palace-and-the-riva-degli-schiavoni-q19660453", "canaletto/the-feast-day-of-saint-roch",
        "canaletto/the-grand-canal-with-san-simeone-piccolo", "francesco-guardi/an-architectural-caprice-q19686429",
        "francesco-guardi/venice-piazza-san-marco-q26523444", "francesco-guardi/venice-the-arsenal-q26518760",
        "francesco-guardi/venice-the-giudecca-with-the-zitelle-q26706591", "francesco-guardi/venice-the-punta-della-dogana-q26506328",
        "pietro-longhi/a-fortune-teller-at-venice-q26707716", "giovanni-battista-tiepolo/wikiart-an-allegory-with-venus-and-time-1758",
        "giovanni-battista-tiepolo/the-banquet-of-cleopatra-q26699491",
      ],
    },
    {
      id: "room-34", name: "Room 34 · The Blavatnik Family Foundation Room", no: "34", x0: 34.27, x1: 45.62, z0: 11.75, z1: 39.38, h: 6.6, air: 0.55, style: "salon", rows: 2, seatEvery: 9,
      gratings: { ...NG_GRATES, every: 9.2 },
      look: {
        wall: "#6a727a", ground: "oak-light", floor: NG_OAK, trim: "#a58f6a", ceiling: "#7c6046", light: NG_LIGHT, frame: NG_FRAME,
        room: {
          ...NG_BASE, coveRadius: 2.2, coveRise: 2.8, giltCornice: true, entablature: { height: 1.0, color: "#a28c69", frieze: "#5f6b70" }, hungTrack: { inset: 4.2, y: 2.3 },
          coveArt: { kind: "lunettes", color: "#b39262", ground: "#8d6a59", dark: "#4f1c1b", inner: "#2c2a28", every: 3.1, glow: 0.1 },
          glazing: { bars: "#ddd3bd", pane: 1.15, heavy: [3, 3] }, daylight: "#e2e6e2", daylightLevel: 1.35,
        },
      },
      works: [
        "thomas-gainsborough/cornard-wood-near-sudbury-suffolk", "thomas-gainsborough/dr-ralph-schomberg-q26492997",
        "thomas-gainsborough/portrait-of-margaret-gainsborough-holding-a-theorbo-q119012206", "thomas-gainsborough/mr-and-mrs-william-hallett",
        "thomas-gainsborough/edward-richard-gardiner-q28555189", "thomas-gainsborough/the-market-cart",
        "thomas-gainsborough/the-painter-s-daughters-chasing-a-butterfly", "thomas-gainsborough/the-painter-s-daughters-with-a-cat-q26708017",
        "thomas-gainsborough/the-pitminster-boy-q119009471", "thomas-gainsborough/the-watering-place-painting",
        "william-hogarth/marriage-a-la-mode-1-the-marriage-settlement", "william-hogarth/marriage-a-la-mode-2-the-tete-a-tete",
        "william-hogarth/marriage-a-la-mode-3-the-inspection", "william-hogarth/marriage-a-la-mode-4-the-toilette",
        "william-hogarth/marriage-a-la-mode-5-the-bagnio", "william-hogarth/marriage-a-la-mode-6-the-lady-s-death",
        "william-hogarth/the-graham-children", "william-hogarth/painter-and-his-pug", "william-hogarth/the-shrimp-girl",
        "henry-raeburn/the-archers-q26520476", "joshua-reynolds/portrait-of-robert-orme", "joshua-reynolds/lady-cockburn-and-her-three-eldest-sons",
        "george-stubbs/dungannon-with-a-lamb-q132862104", "george-stubbs/the-milbanke-and-melbourne-families", "george-stubbs/whistlejacket",
        "david-wilkie-artist/the-village-holiday", "richard-wilson-painter/holt-bridge-on-the-river-dee-q26707773",
        "richard-wilson-painter/the-valley-of-the-dee-with-chester-in-the-distance",
        "joseph-wright-of-derby/an-experiment-on-a-bird-in-the-air-pump", "joseph-wright-of-derby/mr-and-mrs-thomas-coltman-q26517461",
        "thomas-gainsborough/portrait-of-mary-gainsborough", "thomas-gainsborough/portrait-of-sarah-siddons-gainsborough",
      ],
    },
    { id: "room-35", name: "Room 35", no: "35", x0: 24.35, x1: 33.67, z0: 22.27, z1: 31.11, h: 6.6, axis: "x", air: 0.6, style: "salon", gratings: NG_GRATES, look: NG_ARM,
      works: [
        "francois-boucher/landscape-with-a-watermill", "francois-boucher/pan-and-syrinx-q26510359", "jean-simeon-chardin/the-house-of-cards",
        "jean-simeon-chardin/la-fontaine-the-water-cistern-q26692567", "jean-simeon-chardin/the-young-schoolmistress-q26708346",
        "jacques-louis-david/portrait-of-jacobus-blauw", "jean-honore-fragonard/psyche-showing-her-sisters-her-gifts-from-cupid",
        "claude-joseph-vernet/a-landscape-at-sunset", "claude-joseph-vernet/a-shipwreck-in-stormy-seas",
        "antoine-watteau/the-scale-of-love-q26705874", "elisabeth-vigee-le-brun/mademoiselle-brongniart-q26707796",
        "elisabeth-vigee-le-brun/self-portrait-in-a-straw-hat",
      ] },
    { id: "room-40", name: "Room 40", no: "40", x0: 12.68, x1: 21.52, z0: 33.95, z1: 41.7, h: 6.6, axis: "z", air: 0.32, style: "salon", gratings: NG_GRATES, look: NG_ARM,
      only: true, works: [
        "john-constable/cenotaph-to-the-memory-of-sir-joshua-reynolds", "john-constable/the-cornfield", "john-constable/the-hay-wain",
        "jean-baptiste-camille-corot/the-four-times-of-day-evening-q26492707", "jean-baptiste-camille-corot/the-four-times-of-day-morning-q26692679",
        "jean-baptiste-camille-corot/the-four-times-of-day-night-q26492704", "jean-baptiste-camille-corot/the-four-times-of-day-noon-q26492716",
        "j-m-w-turner/rain-steam-and-speed-the-great-western-railway", "j-m-w-turner/sun-rising-through-vapour",
        "j-m-w-turner/the-fighting-temeraire",
      ] },
    {
      id: "room-44", name: "Room 44 · The Wohl Galleries", no: "44", x0: 12.8, x1: 21.4, z0: 42.3, z1: 56.25, h: 5.6, air: 0.7, style: "impressionist", seatEvery: 7,
      look: NG_WOHL,
      works: [
        "paul-cezanne/an-old-woman-with-a-rosary-q24939442",
        "paul-cezanne/the-grounds-of-the-chateau-noir-q24939447", "akseli-gallen-kallela/lake-keitele-q11870764",
        "vincent-van-gogh/head-of-a-peasant-woman-q26220142", "ferdinand-hodler/portrait-of-louis-montchal-q140453379",
        "ferdinand-hodler/the-kien-valley-with-the-bluemlisalp-massif-q119152458",
        "max-liebermann/memorial-service-for-kaiser-friedrich-at-kosen-q26505418", "camille-pissarro/late-afternoon-in-our-meadow-q117464117",
        "camille-pissarro/portrait-of-paul-cezanne-q21552810", "camille-pissarro/cote-des-b-ufs-at-l-hermitage",
        "theo-van-rysselberghe/coastal-scene-q26708013", "georges-seurat/a-river-bank-the-seine-at-asnieres-q26691811",
        "georges-seurat/bathers-at-asnieres", "georges-seurat/bathers-at-asnieres-study-ii-q26691800",
        "georges-seurat/study-for-la-grande-jatte-q26689536", "georges-seurat/le-bec-du-hoc-grandcamp-q26705602",
        "georges-seurat/the-channel-of-gravelines-grand-fort-philippe-q26492621", "georges-seurat/the-morning-walk-q3713940",
        "georges-seurat/the-rainbow-study-for-bathers-at-asnieres-q26708470", "georges-seurat/the-seine-seen-from-la-grande-jatte-q26523288",
      ],
    },
    { id: "room-45", name: "Room 45 · The Wohl Galleries", no: "45", x0: 2.25, x1: 12.2, z0: 42.3, z1: 56.25, h: 5.6, air: 0.7, style: "impressionist", seatEvery: 7, look: NG_WOHL,
      works: [
        "george-bellows/men-of-the-docks", "paul-cezanne/still-life-with-water-jug-q24939433", "edgar-degas/combing-the-hair-q3818176",
        "henri-matisse/portrait-of-greta-moll", "henri-rousseau/portrait-of-joseph-brummer-q114413926",
        "joaquin-sorolla/the-drunkard-zarauz-q118495598", "henri-rousseau/tiger-in-a-tropical-storm",
      ] },
    {
      id: "room-46", name: "Room 46", no: "46", x0: -7.9, x1: 1.65, z0: 51.3, z1: 58.4, h: 4.8, style: "impressionist",
      look: {
        wall: "#b4b8b6", ground: "oak-light", floor: NG_OAK, trim: "#e9e6df", ceiling: "#efece6", light: NG_LIGHT, frame: NG_FRAME,
        room: { ...NG_BASE, wallFinish: "panel", panelSeams: { every: 1.8 }, ceiling: "laylight", glassHalfWidth: 2.6, daylightLevel: 1.5 },
      },
      works: [
        "claude-monet/irises-q25410218", "claude-monet/the-water-lily-pond-q26708368",
        "claude-monet/water-lilies-q26492648", "claude-monet/water-lilies-setting-sun-q26515639",
      ],
    },
    { id: "room-43", name: "Room 43 · The Wohl Galleries", no: "43", x0: 22.0, x1: 31.85, z0: 42.3, z1: 56.25, h: 5.6, air: 0.7, style: "impressionist", seatEvery: 7, look: NG_WOHL,
      only: true, works: [
        "edgar-degas/ballet-dancers-q137821825", "edgar-degas/portrait-of-elena-carafa-q26707890", "paul-gauguin/a-vase-of-flowers-q26493262",
        "paul-gauguin/bowl-of-fruit-and-tankard-before-a-window-q26515711", "vincent-van-gogh/a-wheatfield-with-cypresses-q26221169",
        "vincent-van-gogh/farms-near-auvers", "vincent-van-gogh/long-grass-with-butterflies-q26221190", "vincent-van-gogh/sunflowers-q21948567",
        "vincent-van-gogh/two-crabs", "vincent-van-gogh/van-gogh-s-chair", "edouard-manet/woman-with-a-cat-q26492744",
        "henri-de-toulouse-lautrec/emile-bernard-q3937771", "henri-de-toulouse-lautrec/the-two-friends-q28541116",
        "henri-de-toulouse-lautrec/woman-seated-in-a-garden-q26517145", "edouard-vuillard/the-mantelpiece-q84707700",
      ] },
    {
      id: "room-41", name: "Room 41", no: "41", x0: 35.99, x1: 50.9, z0: 39.98, z1: 52.7, h: 5.8, style: "impressionist", seatEvery: 7,
      look: {
        wall: "#7b8587", ground: "oak-light", floor: NG_OAK, trim: "#d6d4cf", ceiling: "#dddcd9", light: NG_LIGHT, frame: NG_FRAME,
        room: {
          ...NG_BASE, wallFinish: "panel", panelSeams: { every: 1.8 }, coveRadius: 2.0, coveRise: 1.6,
          entablature: { height: 0.8, color: "#d3d1cc", frieze: "#d3d1cc", plain: true }, lantern: { height: 1.8, color: "#dddcd9" }, hungTrack: { inset: 2.2, y: 0.4 }, daylightLevel: 1.5,
        },
      },
      works: [
        "jean-baptiste-camille-corot/italian-woman-q50413550", "gustave-courbet/the-diligence-in-the-snow-q26707902",
        "edgar-degas/beach-scene-q26492727", "edgar-degas/helene-rouart-in-her-father-s-study-q3788160",
        "edgar-degas/miss-la-la-at-the-cirque-fernando", "edgar-degas/young-spartans-exercising", "edouard-manet/corner-of-a-cafe-concert",
        "edouard-manet/music-in-the-tuileries", "adolph-menzel/afternoon-in-the-tuileries-gardens-q26714162",
        "claude-monet/bathers-at-la-grenouillere-q3632885", "claude-monet/lavacourt-under-snow-q3827992", "claude-monet/snow-at-argenteuil",
        "claude-monet/the-thames-below-westminster-q26692357",
        "berthe-morisot/girl-on-a-divan-q26505093", "camille-pissarro/fox-hill-upper-norwood-q21369244", "camille-pissarro/the-avenue-sydenham",
        "john-singer-sargent/wineglasses-q106356981", "alfred-sisley/the-watering-place-at-marly-le-roi-q26492801",
        "alfred-sisley/view-of-the-thames-charing-cross-bridge-q26713304", "joaquin-sorolla/valencian-fishermen-q100300532",
      ],
    },
  ],
  doors: [
    // the Central Hall: in by the middle of its three glazed doors, from the portico
    { room: "central-hall", to: null, side: "s", at: -11.98, w: 1.7, h: 2.95, entrance: true },
    { room: "central-hall", to: null, side: "s", at: -14.755, w: 1.7, h: 2.95, window: true },
    { room: "central-hall", to: null, side: "s", at: -9.205, w: 1.7, h: 2.95, window: true },
    { room: "central-hall", to: null, side: "w", at: 26.5, w: 2.4, h: 3.9 },
    { room: "central-hall", to: "room-39", side: "e", at: 26.5, w: 2.4, h: 3.9 },
    { room: "room-39", to: "room-38", side: "e", at: 26.69, w: 2.2, h: 3.7 },
    { room: "room-36", to: "room-38", side: "w", at: 26.69, w: 5.9, h: 6.6, order: "arch" },
    { room: "room-36", to: "room-35", side: "e", at: 26.69, w: 5.9, h: 6.6, order: "arch" },
    { room: "room-36", to: "room-37", side: "n", at: 17.1, w: 5.9, h: 6.6, order: "arch" },
    { room: "room-36", to: "room-40", side: "s", at: 17.1, w: 5.9, h: 6.6, order: "arch" },
    { room: "room-32", to: "room-37", side: "s", at: 17.1, w: 6.4, h: 5.5, order: "beam", text: "MDCCCLXXVI" },
    { room: "room-32", to: null, side: "w", at: 5.7, w: 2.2, h: 3.7 },
    { room: "room-32", to: "room-33", side: "e", at: 5.7, w: 2.2, h: 3.7 },
    { room: "room-33", to: "room-34", side: "s", at: 39.95, w: 3.0, h: 4.2, arch: true },
    { room: "room-35", to: "room-34", side: "e", at: 26.69, w: 2.4, h: 4.1, arch: true },
    { room: "room-40", to: "room-44", side: "s", at: 17.1, w: 2.2, h: 3.7 },
    { room: "room-34", to: "room-41", side: "s", at: 39.95, w: 2.2, h: 3.7 },
    { room: "room-45", to: "room-44", side: "e", at: 47.8, w: 2.1, h: 3.4 },
    { room: "room-44", to: "room-43", side: "e", at: 48.5, w: 2.1, h: 3.4 },
    { room: "room-43", to: "room-41", side: "e", at: 49.3, w: 2.1, h: 3.4 },
    { room: "room-46", to: "room-45", side: "e", at: 53.6, w: 2.1, h: 3.2 },
  ],
  walls: [],
  pins: [],
  photos: [
    // Room 36 from the middle of its floor, straight up
    {
      room: "room-36", by: "Diego Delso, CC BY-SA 4.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/4/43/B%C3%B3veda_de_la_sala_36%2C_Galer%C3%ADa_Nacional%2C_Londres%2C_Inglaterra%2C_2014-08-11%2C_DD_165-167_HDR.JPG", size: [3474, 3445],
      eye: [16.959, -0.889, 26.679], yaw: 1.503, pitch: 1.581, roll: 1.502, fov: 72.12,
      gain: 1.2,
      on: [{ side: "n", part: "dome" }],
    },
    // the relief over Room 37's screen; and one of the arms' four, over the end of each of the others
    {
      room: "room-37", by: "Brett Jordan, CC BY 4.0",
      src: "https://upload.wikimedia.org/wikipedia/commons/b/be/The_National_Gallery_interior_2025-11-27.jpg", size: [3115, 3831],
      eye: [17.04, 1.9, 24.6], yaw: -0.011, pitch: 0.142, roll: -0.005, fov: 68.485,
      on: [{ side: "n", part: "end", t: [0, 0.665], relief: 0.1 }],
    },
    { room: "room-38", ...NG_RELIEF, eye: [11.543, 1.6, 25.088], yaw: 1.711, on: [{ side: "w", part: "end", t: [0, 0.665], relief: 0.1 }] },
    { room: "room-35", ...NG_RELIEF, eye: [22.427, 1.6, 28.292], yaw: -1.4306, on: [{ side: "e", part: "end", t: [0, 0.665], relief: 0.1 }] },
    { room: "room-40", ...NG_RELIEF, eye: [15.498, 1.6, 30.457], yaw: 3.2818, on: [{ side: "s", part: "end", t: [0, 0.665], relief: 0.1 }] },
  ],
};

export const SPACES: Space[] = [LOUVRE_DENON, NATIONAL_GALLERY];

export const spaceById = (id: string | null | undefined): Space | null => SPACES.find((s) => s.id === id) ?? null;
