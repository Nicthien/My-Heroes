import type Phaser from "phaser";

/**
 * Windows, torches, crystals and runes painted on a building come alive: their
 * own pixels are lifted from the sprite into a light laid over it.
 */
export type LightKind = "fire" | "magic";
/** A disc of the picture, all in fractions of its size: x, y, radius. */
type Spot = [number, number, number];
/** `min`: how bright a pixel must be to count, lower for gloomy pictures. */
type Light = { kind: LightKind; spots?: Spot[]; min?: number };

const MASK_SIZE = 160;
const fire: Light = { kind: "fire" };
const magic: Light = { kind: "magic" };
const dimFire: Light = { kind: "fire", min: 165 };
const dimMagic: Light = { kind: "magic", min: 130 };

export const BUILDING_LIGHTS: Partial<Record<string, Light>> = {
  "town:castle": { kind: "fire", spots: [[0.5, 0.44, 0.03], [0.32, 0.46, 0.025], [0.66, 0.46, 0.025], [0.5, 0.65, 0.03], [0.22, 0.7, 0.025], [0.77, 0.7, 0.025]] },
  "town:rampart": { kind: "fire", spots: [[0.5, 0.41, 0.03], [0.3, 0.43, 0.025], [0.73, 0.43, 0.025], [0.3, 0.7, 0.025], [0.72, 0.7, 0.025]] },
  "town:tower": { kind: "magic", spots: [[0.5, 0.43, 0.05], [0.345, 0.61, 0.05], [0.64, 0.61, 0.05], [0.38, 0.79, 0.04], [0.6, 0.79, 0.04], [0.225, 0.52, 0.045], [0.765, 0.52, 0.045], [0.5, 0.34, 0.03]] },
  "town:inferno": fire,
  "town:necropolis": { kind: "magic", min: 120 },
  "town:dungeon": magic,
  "town:stronghold": fire,
  "town:fortress": fire,
  "town:conflux": { kind: "magic", spots: [[0.5, 0.07, 0.07], [0.67, 0.23, 0.06], [0.76, 0.39, 0.06], [0.5, 0.47, 0.05], [0.4, 0.62, 0.045], [0.59, 0.62, 0.045], [0.4, 0.79, 0.04], [0.6, 0.79, 0.04]] },
  gold_mine: { kind: "fire", spots: [[0.46, 0.76, 0.06]] },
  sawmill: { kind: "fire", spots: [[0.56, 0.74, 0.04]] },
  alchemist_lab: magic,
  crystal_cavern: magic,
  campfire: { kind: "fire", spots: [[0.51, 0.64, 0.14]] },
  lighthouse: { kind: "fire", spots: [[0.55, 0.29, 0.12]] },
  subterranean_gate: magic,
  learning_stone: magic,
  school_of_magic: magic,
  library_of_enlightenment: magic,
  star_axis: magic,
  magic_well: { kind: "magic", spots: [[0.5, 0.68, 0.3], [0.5, 0.82, 0.4]] },
  magic_shrine: magic,
  spell_shrine_1: magic,
  spell_shrine_2: magic,
  spell_shrine_3: fire,
  cursed_altar: { kind: "fire", min: 150 },
  seer_hut: magic,
  temple: { kind: "fire", spots: [[0.46, 0.53, 0.09]] },
  redwood_observatory: { kind: "fire", spots: [[0.4, 0.52, 0.06], [0.57, 0.72, 0.05]] },
  pandora_box: magic,
  war_machine_factory: { kind: "fire", spots: [[0.24, 0.57, 0.07], [0.38, 0.6, 0.08]] },
  observatory: { kind: "fire", spots: [[0.3, 0.72, 0.07], [0.56, 0.74, 0.04]] },
  marletto_tower: { kind: "fire", spots: [[0.5, 0.44, 0.05], [0.28, 0.57, 0.05], [0.73, 0.57, 0.05]] },
  buoy: { kind: "fire", spots: [[0.5, 0.12, 0.08]] },
  obelisk: { kind: "magic", min: 120 },
  medusa_stores: { kind: "magic", min: 150 },
  ivory_tower: { kind: "magic", min: 150 },
  ancient_altar: fire,
  bandit_camp: { kind: "fire", spots: [[0.44, 0.63, 0.09]] },
  black_tower: dimFire,
  crypt: dimMagic,
  dragon_fly_hive: fire,
  experimental_shop: magic,
  imp_cache: fire,
  mansion: { kind: "fire", min: 195 },
  red_tower: { kind: "fire", min: 190 },
  wolf_raider_picket: { kind: "fire", spots: [[0.27, 0.41, 0.04], [0.475, 0.49, 0.04]] },
  pirate_cavern: { kind: "fire", spots: [[0.61, 0.42, 0.05]] },
};
for (const unit of ["efreet", "fire_elemental", "firebird"]) BUILDING_LIGHTS[`dwelling:${unit}`] = fire;
for (const unit of ["black_knight", "demon", "devil", "gog", "hell_hound", "imp", "minotaur", "pit_fiend", "red_dragon"]) BUILDING_LIGHTS[`dwelling:${unit}`] = dimFire;
BUILDING_LIGHTS["dwelling:dwarf"] = { kind: "fire", spots: [[0.68, 0.26, 0.04], [0.76, 0.26, 0.04], [0.74, 0.66, 0.04]] };
for (const unit of ["air_elemental", "beholder", "genie", "giant", "golem", "mage", "psychic_elemental", "water_elemental", "wight"]) BUILDING_LIGHTS[`dwelling:${unit}`] = magic;
for (const unit of ["basilisk", "bone_dragon", "gorgon", "hydra", "lich", "manticore", "medusa"]) BUILDING_LIGHTS[`dwelling:${unit}`] = { kind: "magic", min: 150 };

function isLit(red: number, green: number, blue: number, kind: LightKind, brightness = kind === "fire" ? 215 : 170) {
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue);
  if (max < brightness || (max - min) / max < 0.45) return false;
  const span = max - min;
  const hue = 60 * (max === red ? ((green - blue) / span + 6) % 6 : max === green ? (blue - red) / span + 2 : (red - green) / span + 4);
  return kind === "fire" ? hue >= 4 && hue <= 68 : hue > 68 && hue < 325;
}

/** Keeps only the shining pixels of an RGBA picture, in place. */
export function keepLitPixels(data: Uint8ClampedArray, width: number, height: number, { kind, spots, min }: Light) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inSpot = !spots || spots.some(([cx, cy, radius]) => Math.hypot(x / width - cx, y / height - cy) <= radius);
      if (data[i + 3] < 120 || !inSpot || !isLit(data[i], data[i + 1], data[i + 2], kind, min)) data[i + 3] = 0;
    }
  }
}

/** The light of a sprite with a soft halo, made once. */
export function ensureLightTexture(scene: Phaser.Scene, spritePath: string, light: Light): string | null {
  const key = `light:${spritePath}`;
  if (scene.textures.exists(key)) return key;
  if (!scene.textures.exists(spritePath)) return null;
  const source = scene.textures.get(spritePath).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  if (!source.width || !source.height) return null;
  const width = MASK_SIZE, height = Math.max(1, Math.round((MASK_SIZE * source.height) / source.width));
  const mask = document.createElement("canvas"), small = document.createElement("canvas");
  mask.width = width; mask.height = height;
  small.width = Math.ceil(width / 8); small.height = Math.ceil(height / 8);
  const context = mask.getContext("2d", { willReadFrequently: true }), smallContext = small.getContext("2d");
  const texture = scene.textures.createCanvas(key, width, height);
  if (!context || !smallContext || !texture) return null;
  context.drawImage(source, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  keepLitPixels(image.data, width, height, light);
  context.putImageData(image, 0, 0);
  smallContext.drawImage(mask, 0, 0, small.width, small.height);
  texture.context.drawImage(small, 0, 0, width, height);
  texture.context.drawImage(mask, 0, 0);
  texture.refresh();
  return key;
}

/** Flames waver, magic breathes. */
export function getLightAlpha(kind: LightKind, time: number, phase: number) {
  if (kind === "magic") return 0.42 + 0.4 * Math.sin(time * 0.0021 + phase);
  const t = time * 0.001 + phase * 7;
  return 0.45 + 0.2 * Math.sin(t * 9.1) + 0.15 * Math.sin(t * 15.7 + 1) + 0.12 * Math.sin(t * 3.3);
}
