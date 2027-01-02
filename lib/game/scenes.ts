import { worlds } from "./arcade";
import type { Drift } from "./air";
import type { Soil } from "./soil";
import type { Tree } from "./trees";
import type { Rule } from "./worldRules";

// What a place looks like, and the one rule that makes it drive differently.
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
  /** How many stars. 2600 when left out. */
  stars?: number;
  /** Two places of one family never follow each other. */
  family: Family;
  outfit: Outfit;
  /** How it drives. */
  rule: Rule;
  air: Air;
}
type Family = "night" | "bright" | "sand" | "cold" | "red";

/** What the car wears in a place. The player's paint stays. */
export interface Outfit {
  /** Colour of the pattern and of the light under the car. */
  accent: number;
  stripe: number;
  wheel: number;
  /** Strength of the light under the car. */
  glow: number;
  pattern?: "lines" | "frost" | "cracks" | "dust";
}

/** The light in the air and the look of the film. */
export interface Air {
  /** Colour and strength of the shafts from the sun or moon. */
  rays: number;
  shine: number;
  /** How high the painted sun stands, in rows of the sky. Else the moon. */
  sun?: number;
  contrast: number;
  soil: Soil;
  /** 0 to 1, how much water or ice lies on the ground. */
  wet: number;
  drift?: Drift;
}

type Style = "family" | "outfit" | "rule" | "air";

const covers: Omit<
  Scene,
  "sky" | "hills" | "ground" | "rim" | "fog" | "ambient" | "palm" | Style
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
export const CANDY = 10;
export const REEF = 11;
export const JAPAN = 12;
export const EGYPT = 13;
export const SWAMP = 14;
export const CAVE = 15;
export const CLOUDS = 16;
export const AUTUMN = 17;
export const CYBER = 18;
export const NORTH = 19;

/** The first six match `worlds`; the rest are only seen on the way. */
const places: Omit<Scene, Style>[] = [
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
    stars: 400,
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
    stars: 0,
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
    stars: 0,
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
  {
    place: "Candy Land",
    tree: "candy",
    bark: 0xffffff,
    leaf: 0xff5f8f,
    sky: ["#5a6fd0", "#8a86e2", "#c194e6", "#f0a3d6", "#ffc0d4", "#ffe3c9"],
    hills: ["#f7c6dc", "#eaa3c8", "#b9709f"],
    ground: 0xf0a9c4,
    rim: 0xffd2e6,
    fog: 0xe5a5cc,
    ambient: 0.95,
    palm: 0.9,
    plants: 0x8fe0b8,
    rocks: 0xffe2a8,
    dust: 0xffcfe2,
    skid: 0x8a3f5c,
    moon: false,
    root: 58.27,
    stars: 0,
  },
  {
    place: "Underwater Reef",
    tree: "coral",
    bark: 0xd8486a,
    leaf: 0x4fd09a,
    sky: ["#0a5f8f", "#0a5484", "#084673", "#0a4f78", "#14708f", "#2b98a5"],
    hills: ["#0d5a78", "#0a4460", "#062c44"],
    ground: 0x6fa39a,
    rim: 0x9fe8ff,
    fog: 0x0d5876,
    ambient: 0.75,
    palm: 0.7,
    plants: 0x2fa880,
    rocks: 0xb0705f,
    dust: 0x9fd6d0,
    skid: 0x21484c,
    moon: false,
    root: 46.25,
    stars: 0,
  },
  {
    place: "Cherry Blossom Japan",
    tree: "blossom",
    bark: 0x5a3a40,
    leaf: 0xffb3cf,
    sky: ["#3a4a86", "#6a6aa8", "#a987bd", "#e3a3bb", "#ffc4b4", "#ffe6cc"],
    hills: ["#8f86ae", "#66608a", "#3c3a5c"],
    ground: 0x6e7d58,
    rim: 0xffd0c0,
    fog: 0xc79db4,
    ambient: 0.85,
    palm: 0.85,
    plants: 0x8aa860,
    rocks: 0x8a8494,
    dust: 0xe8b8c8,
    skid: 0x2f3226,
    moon: false,
    root: 49,
    stars: 0,
  },
  {
    place: "Ancient Egypt",
    tree: "column",
    bark: 0xd8b880,
    leaf: 0xb08c58,
    sky: ["#2f5a86", "#5f8fa6", "#a8bfa8", "#ecd08c", "#ffcf70", "#fff0b8"],
    hills: ["#d3a258", "#b07f42", "#7c552e"],
    ground: 0xdcb068,
    rim: 0xffe3a0,
    fog: 0xd9ae6a,
    ambient: 0.9,
    palm: 0.85,
    plants: 0xa09a4c,
    rocks: 0xc9a468,
    dust: 0xe6c488,
    skid: 0x8a6434,
    moon: false,
    root: 51.91,
    stars: 0,
  },
  {
    place: "Haunted Swamp",
    tree: "twisted",
    bark: 0x4a463a,
    leaf: 0x7f9a50,
    sky: ["#04090a", "#08130f", "#10241a", "#1f4029", "#3f6a3a", "#7f9a4c"],
    hills: ["#27452f", "#172c20", "#0a1611"],
    ground: 0x2f3b28,
    rim: 0xb8e88a,
    fog: 0x24402a,
    ambient: 0.5,
    palm: 0.5,
    plants: 0x4f7038,
    rocks: 0x48503f,
    dust: 0x56684a,
    skid: 0x080c07,
    moon: true,
    root: 41.2,
    stars: 500,
  },
  {
    place: "Crystal Cave",
    tree: "gem",
    bark: 0xa63ad0,
    leaf: 0x5affe8,
    sky: ["#07030f", "#0e061d", "#180b31", "#2a1250", "#4a1f78", "#7a35a0"],
    hills: ["#2e1650", "#1d0e38", "#0f0720"],
    ground: 0x372a58,
    rim: 0xe08aff,
    fog: 0x22103e,
    ambient: 0.6,
    palm: 0.6,
    plants: 0,
    rocks: 0x5b4690,
    dust: 0x6a4f9a,
    skid: 0x0a0614,
    moon: false,
    root: 43.65,
    stars: 0,
  },
  {
    place: "Cloud Kingdom",
    tree: "cloud",
    bark: 0xf4e0b4,
    leaf: 0xffffff,
    sky: ["#1f5cc0", "#2f7bd8", "#5a9fe8", "#8fc4f2", "#bcdcf4", "#ffdcae"],
    hills: ["#e9f1fc", "#d2e0f6", "#b5c8ea"],
    ground: 0xaec4e6,
    rim: 0xffe2b0,
    fog: 0x9cc0ea,
    ambient: 0.8,
    palm: 1,
    plants: 0xf4f8ff,
    rocks: 0xf2dca6,
    dust: 0xffffff,
    skid: 0x8296bd,
    moon: false,
    root: 55,
    stars: 0,
  },
  {
    place: "Autumn Canyon",
    tree: "maple",
    bark: 0x5f3f2c,
    leaf: 0xe8702a,
    sky: ["#2b2a55", "#54396a", "#96506a", "#d97052", "#ffa04a", "#ffd68a"],
    hills: ["#a04a30", "#6f3026", "#3a1a1a"],
    ground: 0x8a4d2c,
    rim: 0xffb060,
    fog: 0x8f4a38,
    ambient: 0.7,
    palm: 0.7,
    plants: 0xc27a2e,
    rocks: 0x9a5236,
    dust: 0xb8683e,
    skid: 0x341810,
    moon: false,
    root: 48,
    stars: 300,
  },
  {
    place: "Cyber Wasteland",
    tree: "antenna",
    bark: 0x7a4a2c,
    leaf: 0x9dff3a,
    sky: ["#04080a", "#0a1612", "#14301f", "#2b5a26", "#6a9a24", "#c6e04a"],
    hills: ["#1f3a20", "#122416", "#08110b"],
    ground: 0x3c4032,
    rim: 0xc8ff5a,
    fog: 0x2e4a22,
    ambient: 0.6,
    palm: 0.55,
    plants: 0x6a7a2c,
    rocks: 0x55584a,
    dust: 0x7a8058,
    skid: 0x0a0c07,
    moon: false,
    root: 46.25,
    stars: 200,
  },
  {
    place: "Northern Lights",
    tree: "pine",
    bark: 0x4a4450,
    leaf: 0x9fe6ee,
    sky: ["#01020c", "#030820", "#071338", "#10264f", "#1f4666", "#3f7a80"],
    hills: ["#23405c", "#152a42", "#0a1626"],
    ground: 0x8fa9cf,
    rim: 0x8affd8,
    fog: 0x1c3450,
    ambient: 0.6,
    palm: 0.7,
    plants: 0xbfd6ee,
    rocks: 0x7f96b8,
    dust: 0xc4dcf2,
    skid: 0x45597a,
    moon: false,
    root: 52,
  },
];

const rules: Rule[] = [
  "classic",
  "pads",
  "storm",
  "ice",
  "lava",
  "jumps",
  "pads",
  "storm",
  "classic",
  "classic",
  "bounce",
  "wind",
  "wind",
  "storm",
  "mud",
  "gold",
  "jumps",
  "wind",
  "pads",
  "ice",
];

const styles: Pick<Scene, Style>[] = [
  ["red", 0xff6a2a, 0x0a0b0e, 0x8b9099, 0.35],
  ["night", 0x3ff0ff, 0xff4fd0, 0x5a3f9a, 1, "lines"],
  ["sand", 0xc98f58, 0x6a3a1c, 0xb08a58, 0.1, "dust"],
  ["cold", 0xe4f4ff, 0x2f6fae, 0xc8e2f4, 0.45, "frost"],
  ["red", 0xff5a14, 0x1a0c0a, 0x4a3430, 0.9, "cracks"],
  ["night", 0xb9b4ff, 0xe6e6f4, 0xd0d0e0, 0.4, "dust"],
  ["night", 0xffb45a, 0xf2f2f2, 0xc9a25a, 0.4],
  ["red", 0xb4623e, 0x2a1a16, 0x9a6a50, 0.15, "dust"],
  ["cold", 0xa8d070, 0x1d4a2c, 0x8a8f78, 0.15],
  ["bright", 0x2fc4d8, 0xfff2dc, 0xe0d2b0, 0.25],
  ["bright", 0xff6fae, 0xffffff, 0xff9cc8, 0.45],
  ["cold", 0x4fffe0, 0xff8a5a, 0x3f8f9a, 0.7, "lines"],
  ["bright", 0xff9dbf, 0xf6f0ea, 0xd8a24a, 0.3],
  ["sand", 0xd8b070, 0x1d4f9a, 0xe0b040, 0.15, "dust"],
  ["night", 0xa8ff5a, 0x24301c, 0x4f5a40, 0.7],
  ["night", 0xff5ae0, 0x2affe0, 0x7a4ab0, 1, "lines"],
  ["bright", 0xffffff, 0xf0c860, 0xf0d898, 0.2, "frost"],
  ["red", 0xb8683e, 0xffa63a, 0xa8683a, 0.15, "dust"],
  ["sand", 0xa8ff2a, 0x14180f, 0x4a5240, 1, "lines"],
  ["cold", 0xd8f0ff, 0x3affc0, 0xa8c8e0, 0.7, "frost"],
].map(([family, accent, stripe, wheel, glow, pattern], i) => ({
  family,
  rule: rules[i],
  outfit: { accent, stripe, wheel, glow, pattern },
})) as Pick<Scene, Style>[];

const grounds: [Soil, number][] = [
  ["earth", 0.6],
  ["street", 0.9],
  ["sand", 0],
  ["snow", 0.6],
  // Dry, or a puddle in the red light could pass for lava.
  ["rock", 0],
  ["crater", 0],
  ["street", 0.8],
  ["sand", 0],
  ["earth", 0.5],
  ["sand", 0.35],
  ["sugar", 0.3],
  ["sand", 0.3],
  ["earth", 0.5],
  ["sand", 0],
  ["earth", 0.85],
  ["rock", 0.5],
  ["snow", 0.35],
  ["earth", 0.3],
  ["street", 0.55],
  ["snow", 0.85],
];

const snow: Drift = { color: 0xf2f8ff, amount: 1, size: 0.55, flow: [-7, 3, -9], swing: 2.5, flat: 0, glow: 1 };
const sand: Drift = { color: 0xe0b070, amount: 0.5, size: 0.3, flow: [-26, 9, -1], swing: 2, flat: 0, glow: 0.7 };
/** What floats in the air, by place. */
const drifts: (Drift | undefined)[] = [
  { color: 0xffb070, amount: 0.25, size: 0.3, flow: [-3, 2, 0.5], swing: 3, flat: 0, glow: 0.8 },
  { color: 0x8affff, amount: 0.3, size: 0.28, flow: [0, 0, 2], swing: 3, flat: 0, glow: 1.6 },
  sand,
  snow,
  { color: 0xff6a1c, amount: 0.6, size: 0.35, flow: [-3, 2, 6], swing: 4, flat: 0, glow: 2.6 },
  undefined,
  undefined,
  { ...sand, color: 0xd88050, amount: 0.4 },
  { color: 0xfff6c8, amount: 0.35, size: 0.3, flow: [-2, 1, -0.5], swing: 3, flat: 0, glow: 0.8 },
  undefined,
  { color: 0xffffff, amount: 0.3, size: 0.35, flow: [0, 0, -3], swing: 3, flat: 0, glow: 1.3 },
  { color: 0xb8fff8, amount: 0.45, size: 0.5, flow: [0, 0, 8], swing: 2, flat: 0, glow: 0.7 },
  { color: 0xffb0cc, amount: 0.7, size: 0.8, flow: [-8, 4, -6], swing: 6, flat: 1, glow: 1 },
  { ...sand, color: 0xe8cf90, amount: 0.35 },
  { color: 0xc8ff5a, amount: 0.3, size: 0.45, flow: [1, 1, 0.4], swing: 5, flat: 0, glow: 3 },
  { color: 0xff9aff, amount: 0.35, size: 0.35, flow: [0, 0, 1.5], swing: 3, flat: 0, glow: 2.4 },
  { color: 0xffffff, amount: 0.3, size: 0.5, flow: [-4, 2, 0.5], swing: 3, flat: 0, glow: 0.7 },
  { color: 0xf08030, amount: 0.55, size: 1, flow: [-10, 5, -7], swing: 6, flat: 1, glow: 1 },
  { color: 0xa8b090, amount: 0.45, size: 0.4, flow: [-5, 3, -3], swing: 3, flat: 1, glow: 0.7 },
  { ...snow, amount: 0.7 },
];

const airs: Air[] = (
  [
    [0xbcd0ff, 0.1, 0.16],
    [0xbcc8ff, 0.08, 0.2],
    [0xfff0d0, 0, 0.16],
    [0xd0e4ff, 0.08, 0.14],
    [0xffb8a0, 0.06, 0.2],
    [0xb9b4ff, 0, 0.24],
    [0xbcd0ff, 0.1, 0.18],
    [0xffe9d0, 0.2, 0.14, 452],
    [0xfff3cf, 0.26, 0.14, 480],
    [0xfff0c8, 0.2, 0.14, 486],
    [0xffffff, 0, 0.08],
    [0xb8fff4, 0.22, 0.14, 240],
    [0xffd9c4, 0.18, 0.12, 430],
    [0xfff0b0, 0.16, 0.14, 442],
    [0xc8ffb0, 0.12, 0.18],
    [0xff5ae0, 0, 0.2],
    [0xfff4c8, 0.14, 0.1, 420],
    [0xffb860, 0.26, 0.16, 470],
    [0xd8ff4a, 0.16, 0.2, 500],
    [0x8affd8, 0, 0.18],
  ] as [number, number, number, number?][]
).map(([rays, shine, contrast, sun], i) => ({
  rays,
  shine,
  contrast,
  sun,
  soil: grounds[i][0],
  wet: grounds[i][1],
  drift: drifts[i],
}));

/** Towards the sun or moon, from anywhere in the world. */
export function sunOf({ sun }: Air): [number, number, number] {
  if (sun === undefined) return [0.881, 0.324, 0.345];
  const down = (sun / 1024) * Math.PI;
  return [
    0.947 * Math.sin(down),
    0.32 * Math.sin(down),
    Math.cos(down),
  ];
}

export const scenes: Scene[] = places.map((place, i) => ({
  ...place,
  ...styles[i],
  air: airs[i],
}));
