import { worlds } from "./arcade";
import type { Tree } from "./trees";

// Scenes are looks only. The chosen world still decides how the car drives, so
// changing the view mid-run never changes a score or a replay.
export interface Scene {
  place: string;
  /** Overhead to horizon. */
  sky: string[];
  hills: string[];
  ground: number;
  rim: number;
  fog: number;
  ambient: number;
  palm: number;
  /** What stands in for the palms here, and the colours of its splinters. */
  tree: Tree;
  bark: number;
  leaf: number;
  /** 0 means nothing grows here. */
  plants: number;
  rocks: number;
  dust: number;
  skid: number;
  /** Whether our moon is in the sky. */
  moon: boolean;
  /** Root note of the music. */
  root: number;
}

const covers: Omit<
  Scene,
  "sky" | "hills" | "ground" | "rim" | "fog" | "ambient" | "palm"
>[] = [
  { place: "Tropical Sunset", tree: "palm", bark: 0x8a6346, leaf: 0x4d7a3c, plants: 0x56713f, rocks: 0x4a3b3c, dust: 0x70483f, skid: 0x050304, moon: true, root: 55 },
  { place: "Neon City", tree: "neon", bark: 0x5a4a90, leaf: 0xff6fe0, plants: 0x8a4fd0, rocks: 0x4c3a78, dust: 0x6a4a8c, skid: 0x08040f, moon: true, root: 49 },
  { place: "Arabian Desert", tree: "cactus", bark: 0x4d7a42, leaf: 0x86b060, plants: 0x9c8a4a, rocks: 0xa9764a, dust: 0xc08a58, skid: 0x6b4526, moon: true, root: 51.91 },
  { place: "Frozen Wilderness", tree: "snowy", bark: 0xffffff, leaf: 0x4f7d7a, plants: 0xdcefff, rocks: 0x9fc3e6, dust: 0xcfe4f6, skid: 0x6f93b5, moon: true, root: 58.27 },
  { place: "Volcanic Island", tree: "burnt", bark: 0x3a2a28, leaf: 0xff7a2a, plants: 0x3a2226, rocks: 0x2a1a1e, dust: 0x5a3834, skid: 0x070304, moon: true, root: 46.25 },
  { place: "The Moon", tree: "crystal", bark: 0x8f8ce0, leaf: 0xd5f2ff, plants: 0, rocks: 0x85858f, dust: 0x9a9aa6, skid: 0x3c3c46, moon: false, root: 43.65 },
];

export const HARBOUR = 6;
export const MARS = 7;
export const FOREST = 8;
export const BEACH = 9;

/** The first six match `worlds`; the rest are only seen on the way. */
export const scenes: Scene[] = [
  ...covers.map((cover, i) => {
    const { sky, hills, ground, rim, fog, ambient, palm } = worlds[i];
    return { ...cover, sky, hills, ground, rim, fog, ambient, palm };
  }),
  {
    place: "Harbour City",
    tree: "city",
    bark: 0x6b5140,
    leaf: 0x6b9a50,
    sky: ["#030817", "#071630", "#0f2c54", "#2a4f80", "#c07f6a", "#ffb36b"],
    hills: ["#1d2d4a", "#131f36", "#0a1222"],
    ground: 0x39424f,
    rim: 0xffa763,
    fog: 0x1d2c45,
    ambient: 0.65,
    palm: 0.5,
    plants: 0x4f7358,
    rocks: 0x515a68,
    dust: 0x6d7686,
    skid: 0x07090d,
    moon: true,
    root: 52,
  },
  {
    place: "Red Mars",
    tree: "alien",
    bark: 0xb04a9f,
    leaf: 0x6affdc,
    sky: ["#1c0f12", "#3d1d19", "#7a3c27", "#b8683f", "#dc9660", "#f0c294"],
    hills: ["#8f4a30", "#693325", "#42201b"],
    ground: 0xa8502f,
    rim: 0xffb37a,
    fog: 0x8c4a31,
    ambient: 0.75,
    palm: 0.65,
    plants: 0,
    rocks: 0x8a452e,
    dust: 0xb4623e,
    skid: 0x4a2116,
    moon: false,
    root: 41.2,
  },
  {
    place: "Misty Forest",
    tree: "fir",
    bark: 0x6a432e,
    leaf: 0x5d8a40,
    sky: ["#06121a", "#0c2530", "#1d4749", "#4a7a6c", "#a5bf95", "#f3e3ae"],
    hills: ["#47705f", "#274a40", "#122a26"],
    ground: 0x46583a,
    rim: 0xffe0a0,
    fog: 0x4c6e60,
    ambient: 0.75,
    palm: 0.65,
    plants: 0x6d9a48,
    rocks: 0x5d6a5c,
    dust: 0x75765a,
    skid: 0x1a1d12,
    moon: false,
    root: 48,
  },
  {
    place: "Coral Beach",
    tree: "fan",
    bark: 0xa48a6a,
    leaf: 0x6fa84a,
    sky: ["#12356b", "#1f66a4", "#4fa5c9", "#a5d9d8", "#ffd3a3", "#ffb08a"],
    hills: ["#3d7f8c", "#2c6270", "#1d4652"],
    ground: 0xe3c391,
    rim: 0xffd0a0,
    fog: 0x8dbcc4,
    ambient: 0.9,
    palm: 0.85,
    plants: 0x7fa04e,
    rocks: 0xc9a68a,
    dust: 0xe0c49a,
    skid: 0x8f7450,
    moon: false,
    root: 55,
  },
];

// City, moon and desert come early, and neighbours always look different.
const journey = [0, 1, 5, 2, HARBOUR, 3, MARS, FOREST, 4, BEACH];

/** The place shown at a level. Level 1 is always the chosen world. */
export function sceneAt(world: number, level: number) {
  return journey[(journey.indexOf(world) + level - 1) % journey.length];
}
