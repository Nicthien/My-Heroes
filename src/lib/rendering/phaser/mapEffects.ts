import Phaser from "phaser";
import { TerrainType } from "@/lib/game/types";
import type { MapObjectData } from "@/lib/rendering/mapRenderer";
import { BUILDING_ACTS, BuildingActors, type ActorHit } from "@/lib/rendering/phaser/buildingActors";
import { BUILDING_ANIMATIONS } from "@/lib/rendering/phaser/buildingAnimations";
import { BUILDING_LIGHTS, ensureLightTexture, getLightAlpha, type LightKind } from "@/lib/rendering/phaser/buildingLights";
import { isSpritePointInView } from "@/lib/rendering/phaser/mapRenderHelpers";
import { hashTile } from "@/lib/rendering/phaser/pointMath";

/** Smoke, sparks, lights, splashes, leaves and small animals over the adventure map. */
export const GULL_SPRITE = "/assets/sprites/map/animated/gull.webp";
export const GULL_FRAME = { frameWidth: 48, frameHeight: 48 };
export const BUTTERFLY_SPRITE = "/assets/sprites/map/animated/butterfly.webp";
export const BUTTERFLY_FRAME = { frameWidth: 9, frameHeight: 8 };
export const FISH_SPRITE = "/assets/sprites/map/animated/fish.webp";
const PUFF = "my-heroes-effect-puff";
const SPARK = "my-heroes-effect-spark";
const LEAF = "my-heroes-effect-leaf";

type EmitterConfig = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

const smoke = (tint: number, alpha = 0.55): [string, EmitterConfig] => [PUFF, {
  tint, lifespan: { min: 2600, max: 4200 }, speedX: { min: 5, max: 12 }, speedY: { min: -21, max: -13 },
  scale: { start: 0.32, end: 1.5 }, alpha: { start: alpha, end: 0 },
}];
const magic = (tint: number): [string, EmitterConfig] => [SPARK, {
  tint, lifespan: { min: 900, max: 1700 }, speedX: { min: -5, max: 5 }, speedY: { min: -20, max: -8 },
  scale: { start: 1.8, end: 0 }, alpha: { start: 1, end: 0.4 }, blendMode: "ADD",
}];
const glint = (tint: number): [string, EmitterConfig] => [SPARK, {
  tint, lifespan: 520, scale: { start: 2.4, end: 0 }, rotate: { min: 0, max: 45 }, blendMode: "ADD",
}];

const EFFECTS = {
  smoke: smoke(0xd8d2c8),
  soot: smoke(0x4a3d3a),
  sulfur: smoke(0xf4d23a),
  potion: smoke(0xb06cf0),
  mist: smoke(0x7fd08a, 0.5),
  ember: [SPARK, {
    tint: [0xffd36a, 0xff8a2a, 0xff5a1a], lifespan: { min: 800, max: 1500 }, speedX: { min: -7, max: 10 }, speedY: { min: -32, max: -16 },
    scale: { start: 1.4, end: 0.4 }, alpha: { start: 1, end: 0 }, blendMode: "ADD",
  }],
  flame: [PUFF, {
    tint: [0xffc04a, 0xff7a1e], lifespan: { min: 320, max: 560 }, speedX: { min: -3, max: 3 }, speedY: { min: -20, max: -11 },
    scale: { start: 0.3, end: 0.05 }, alpha: { start: 0.9, end: 0 }, blendMode: "ADD",
  }],
  glow: [PUFF, { tint: 0xffb648, lifespan: 1100, scale: { start: 1.5, end: 2.1 }, alpha: { start: 0.3, end: 0 }, blendMode: "ADD" }],
  drop: [SPARK, {
    tint: [0xe8fbff, 0x8fdcff], lifespan: { min: 380, max: 620 }, speedX: { min: -13, max: 13 }, speedY: { min: -26, max: -8 },
    gravityY: 95, scale: { start: 0.8, end: 0.4 }, alpha: { start: 0.95, end: 0.3 },
  }],
  clash: [SPARK, {
    tint: [0xfff3b0, 0xffd060, 0xffffff], lifespan: { min: 200, max: 420 }, speedX: { min: -24, max: 24 }, speedY: { min: -30, max: 4 },
    gravityY: 70, scale: { start: 1.2, end: 0.3 }, alpha: { start: 1, end: 0.2 }, blendMode: "ADD",
  }],
  sawdust: [SPARK, {
    tint: [0xf0cf94, 0xd9a860], lifespan: { min: 420, max: 760 }, speedX: { min: -20, max: -5 }, speedY: { min: -18, max: -4 },
    gravityY: 70, scale: { start: 0.7, end: 0.4 }, alpha: { start: 1, end: 0.2 },
  }],
  leaf: [LEAF, {
    tint: [0x8fbf4a, 0xb9c94f, 0x6f9f3c], lifespan: { min: 2600, max: 4200 }, speedX: { min: 12, max: 26 }, speedY: { min: 5, max: 13 },
    rotate: { start: 0, end: 540 }, scale: { min: 0.7, max: 1.1 }, alpha: { start: 1, end: 0 },
  }],
  snowflake: [SPARK, {
    tint: 0xffffff, lifespan: { min: 2600, max: 3800 }, speedX: { min: 4, max: 16 }, speedY: { min: 10, max: 18 },
    scale: { min: 0.6, max: 1.1 }, alpha: { start: 0.95, end: 0 },
  }],
  spray: [PUFF, {
    tint: 0xcdeefa, lifespan: { min: 1300, max: 2300 }, speedX: { min: -7, max: 7 }, speedY: { min: 14, max: 34 },
    scale: { start: 1.2, end: 3.4 }, alpha: { start: 0.14, end: 0 },
  }],
  dust: [PUFF, {
    tint: 0xe8cf94, lifespan: { min: 1500, max: 2400 }, speedX: { min: 26, max: 48 }, speedY: { min: -4, max: 2 },
    scale: { start: 0.4, end: 1.5 }, alpha: { start: 0.42, end: 0 },
  }],
  firefly: [SPARK, {
    tint: [0xd8ff6a, 0xa8ff7a], lifespan: { min: 1800, max: 3000 }, speedX: { min: -9, max: 9 }, speedY: { min: -9, max: 4 },
    scale: { start: 1.7, end: 0.5 }, alpha: { start: 1, end: 0 }, blendMode: "ADD",
  }],
  spore: [SPARK, {
    tint: [0x7fd8ff, 0xb48cff], lifespan: { min: 2200, max: 3400 }, speedX: { min: -4, max: 4 }, speedY: { min: -10, max: -4 },
    scale: { start: 1.3, end: 0.3 }, alpha: { start: 0.9, end: 0 }, blendMode: "ADD",
  }],
  blue: magic(0x6fc8ff),
  purple: magic(0xc77dff),
  green: magic(0x9dff8a),
  gold: magic(0xffd76a),
  goldGlint: glint(0xffe08a),
  whiteGlint: glint(0xe4fbff),
} satisfies Record<string, [string, EmitterConfig]>;

type EffectKind = keyof typeof EFFECTS;
/** Where on the picture (0 to 1), how far around, and how many per second. */
type Source = { kind: EffectKind; x: number; y: number; spread?: number; rate: number };
const at = (kind: EffectKind, x: number, y: number, rate: number, spread = 0.02): Source => ({ kind, x, y, rate, spread });

const BUILDING_SOURCES: Partial<Record<string, Source[]>> = {
  // Smoke only leaves chimneys and hearths that are painted on the sprite.
  water_mill: [at("smoke", 0.615, 0.02, 0.8), at("drop", 0.63, 0.61, 9, 0.03), at("drop", 0.6, 0.95, 8, 0.06)],
  water_wheel: [at("drop", 0.62, 0.3, 9, 0.04), at("drop", 0.75, 0.72, 7, 0.05)],
  sawmill: [at("smoke", 0.345, 0.46, 0.6), at("sawdust", 0.4, 0.74, 12)],
  war_machine_factory: [at("smoke", 0.345, 0.09, 0.9), at("ember", 0.38, 0.62, 1.5, 0.04)],
  "dwelling:dwarf": [at("smoke", 0.73, 0.1, 0.8)],
  "dwelling:gog": [at("soot", 0.65, 0.1, 0.8), at("ember", 0.65, 0.14, 1)],
  "dwelling:hell_hound": [at("soot", 0.4, 0.12, 0.5), at("soot", 0.8, 0.22, 0.5)],
  "dwelling:efreet": [at("ember", 0.5, 0.72, 2.5, 0.08)],
  "dwelling:fire_elemental": [at("ember", 0.5, 0.42, 3, 0.05)],
  "dwelling:firebird": [at("ember", 0.52, 0.2, 3, 0.1)],
  "dwelling:angel": [at("gold", 0.5, 0.3, 1.6, 0.06)],
  "dwelling:unicorn": [at("whiteGlint", 0.62, 0.42, 0.8, 0.08), at("drop", 0.36, 0.56, 3, 0.03)],
  "dwelling:pegasus": [at("drop", 0.37, 0.52, 6, 0.03)],
  "dwelling:dendroid": [at("leaf", 0.5, 0.15, 0.8, 0.25), at("firefly", 0.45, 0.7, 0.7, 0.2)],
  "dwelling:wood_elf": [at("leaf", 0.6, 0.2, 0.7, 0.15)],
  "dwelling:genie": [at("blue", 0.68, 0.32, 2.5, 0.05)],
  "dwelling:giant": [at("whiteGlint", 0.6, 0.35, 0.8, 0.2)],
  "dwelling:naga": [at("drop", 0.7, 0.88, 2, 0.12)],
  "dwelling:gremlin": [at("blue", 0.62, 0.2, 1.5, 0.04)],
  "dwelling:mage": [at("blue", 0.45, 0.05, 1.4, 0.04)],
  "dwelling:wight": [at("blue", 0.2, 0.45, 1.5, 0.05), at("blue", 0.8, 0.45, 1.5, 0.05)],
  "dwelling:lich": [at("mist", 0.5, 0.8, 0.5, 0.2)],
  "dwelling:bone_dragon": [at("mist", 0.5, 0.75, 0.6, 0.2)],
  "dwelling:walking_dead": [at("mist", 0.5, 0.8, 0.5, 0.2)],
  "dwelling:beholder": [at("purple", 0.5, 0.3, 1.4, 0.2)],
  "dwelling:psychic_elemental": [at("purple", 0.5, 0.35, 2.5, 0.2)],
  "dwelling:pixie": [at("purple", 0.5, 0.6, 1.2, 0.25), at("gold", 0.5, 0.5, 1, 0.25)],
  "dwelling:manticore": [at("purple", 0.5, 0.55, 0.8, 0.25)],
  "dwelling:green_dragon": [at("leaf", 0.4, 0.3, 0.6, 0.2), at("firefly", 0.45, 0.7, 0.7, 0.2)],
  "dwelling:wyvern": [at("firefly", 0.45, 0.65, 0.8, 0.2)],
  "dwelling:roc": [at("dust", 0.5, 0.75, 0.4, 0.2)],
  "dwelling:gargoyle": [at("dust", 0.5, 0.7, 0.5, 0.2)],
  "dwelling:harpy": [at("dust", 0.5, 0.6, 0.5, 0.2)],
  "dwelling:behemoth": [at("dust", 0.42, 0.55, 0.6, 0.06)],
  "dwelling:earth_elemental": [at("dust", 0.5, 0.55, 0.5, 0.12)],
  "dwelling:cyclops": [at("dust", 0.35, 0.7, 0.4, 0.06)],
  "dwelling:cavalier": [at("dust", 0.45, 0.72, 0.4, 0.1)],
  "dwelling:water_elemental": [at("drop", 0.55, 0.5, 7, 0.06), at("drop", 0.35, 0.8, 4, 0.08)],
  "dwelling:air_elemental": [at("spray", 0.55, 0.8, 0.8, 0.25), at("blue", 0.45, 0.5, 1.2, 0.12)],
  "dwelling:basilisk": [at("firefly", 0.5, 0.55, 0.7, 0.2)],
  "dwelling:hydra": [at("firefly", 0.45, 0.55, 0.9, 0.2)],
  "dwelling:gorgon": [at("firefly", 0.45, 0.6, 0.7, 0.2)],
  "dwelling:serpent_fly": [at("firefly", 0.45, 0.6, 0.9, 0.2)],
  "dwelling:medusa": [at("green", 0.5, 0.45, 0.8, 0.15)],
  "dwelling:demon": [at("ember", 0.55, 0.45, 1.5, 0.12)],
  "dwelling:devil": [at("ember", 0.5, 0.55, 1.5, 0.15)],
  "dwelling:red_dragon": [at("ember", 0.45, 0.45, 1.5, 0.12)],
  "dwelling:imp": [at("ember", 0.2, 0.62, 1.2, 0.04)],
  "dwelling:minotaur": [at("ember", 0.37, 0.28, 0.6, 0.02), at("ember", 0.6, 0.4, 0.6, 0.02)],
  "dwelling:troglodyte": [at("ember", 0.47, 0.5, 0.8, 0.05)],
  "dwelling:pit_fiend": [at("ember", 0.5, 0.5, 2.5, 0.1)],
  campfire: [at("flame", 0.51, 0.62, 8, 0.035), at("ember", 0.51, 0.55, 3.5, 0.03), at("smoke", 0.51, 0.4, 0.6), at("glow", 0.51, 0.62, 1)],
  bandit_camp: [at("flame", 0.44, 0.63, 5, 0.02), at("ember", 0.44, 0.6, 1.5, 0.02)],
  temple: [at("flame", 0.46, 0.52, 4, 0.02)],
  ancient_altar: [at("gold", 0.53, 0.42, 2, 0.05)],
  alchemist_lab: [at("potion", 0.715, 0.4, 1.2), at("purple", 0.27, 0.78, 1.5, 0.04)],
  experimental_shop: [at("green", 0.6, 0.3, 1.2, 0.03), at("purple", 0.36, 0.48, 1.2, 0.03)],
  sulfur_dune: [at("sulfur", 0.5, 0.42, 1.2, 0.04)],
  gold_mine: [at("goldGlint", 0.38, 0.82, 0.9, 0.06), at("goldGlint", 0.7, 0.82, 0.7, 0.05)],
  crystal_cavern: [at("whiteGlint", 0.58, 0.45, 0.8, 0.05), at("whiteGlint", 0.8, 0.68, 0.7, 0.05), at("whiteGlint", 0.2, 0.78, 0.7, 0.05)],
  gem_pond: [at("whiteGlint", 0.5, 0.63, 1.4, 0.16)],
  dwarven_treasury: [at("goldGlint", 0.55, 0.65, 0.8, 0.15)],
  idol_of_fortune: [at("goldGlint", 0.5, 0.4, 0.9, 0.2)],
  lighthouse: [at("glow", 0.55, 0.29, 1.2)],
  stargate: [at("blue", 0.47, 0.52, 6, 0.1)],
  subterranean_gate: [at("blue", 0.5, 0.65, 1.2, 0.12)],
  fountain_of_fortune: [at("drop", 0.5, 0.16, 6, 0.03), at("drop", 0.5, 0.5, 9, 0.14), at("goldGlint", 0.5, 0.55, 0.7, 0.2)],
  magic_well: [at("blue", 0.5, 0.65, 1.5, 0.12)],
  magic_shrine: [at("purple", 0.5, 0.25, 3, 0.08)],
  spell_shrine_1: [at("blue", 0.5, 0.15, 2, 0.07)],
  spell_shrine_2: [at("purple", 0.5, 0.35, 2, 0.12)],
  spell_shrine_3: [at("ember", 0.5, 0.15, 2, 0.07)],
  seer_hut: [at("purple", 0.33, 0.6, 1.2, 0.04)],
  school_of_magic: [at("purple", 0.5, 0.75, 1.5, 0.1)],
  learning_stone: [at("blue", 0.45, 0.4, 1.2, 0.1)],
  tree_of_knowledge: [at("leaf", 0.5, 0.3, 0.9, 0.2)],
  mystical_garden: [at("drop", 0.5, 0.52, 6, 0.03)],
  garden_of_revelation: [at("drop", 0.48, 0.52, 6, 0.03)],
  // Gleams on lenses, coins and pearls
  observatory: [at("whiteGlint", 0.24, 0.16, 0.5, 0.03)],
  redwood_observatory: [at("whiteGlint", 0.86, 0.1, 0.5, 0.03), at("leaf", 0.2, 0.6, 0.4, 0.1)],
  cartographer: [at("goldGlint", 0.17, 0.58, 0.4, 0.02)],
  star_axis: [at("goldGlint", 0.5, 0.22, 0.9, 0.18)],
  warrior_tomb: [at("blue", 0.5, 0.2, 0.8, 0.05), at("goldGlint", 0.35, 0.92, 0.5, 0.08)],
  obelisk: [at("purple", 0.5, 0.2, 0.9, 0.12)],
  mermaid: [at("drop", 0.86, 0.56, 4, 0.05), at("drop", 0.1, 0.7, 3, 0.05), at("whiteGlint", 0.2, 0.43, 0.3, 0.02)],
  buoy: [at("glow", 0.5, 0.12, 1)],
  sea_chest: [at("goldGlint", 0.5, 0.5, 0.8, 0.15)],
  ivory_tower: [at("blue", 0.4, 0.3, 0.8, 0.06)],
  medusa_stores: [at("green", 0.4, 0.4, 0.9, 0.12)],
  beholders_sanctuary: [at("purple", 0.5, 0.35, 1.4, 0.16)],
  griffin_conservatory: [at("leaf", 0.5, 0.4, 0.6, 0.25)],
  dragon_utopia: [at("ember", 0.45, 0.5, 1.5, 0.06), at("goldGlint", 0.45, 0.7, 0.4, 0.08)],
  dragon_fly_hive: [at("firefly", 0.45, 0.5, 0.9, 0.2)],
  ruins: [at("firefly", 0.45, 0.6, 0.6, 0.2)],
  mansion: [at("drop", 0.27, 0.63, 4, 0.02)],
  naga_bank: [at("drop", 0.45, 0.72, 2, 0.2)],
  derelict_ship: [at("drop", 0.4, 0.82, 2, 0.2)],
  shipwreck: [at("drop", 0.45, 0.75, 2, 0.2)],
  temple_of_the_sea: [at("drop", 0.45, 0.75, 2, 0.2), at("blue", 0.45, 0.4, 0.8, 0.1)],
  churchyard: [at("mist", 0.5, 0.75, 0.6, 0.2)],
  cursed_altar: [at("ember", 0.5, 0.2, 1, 0.08)],
  imp_cache: [at("ember", 0.5, 0.55, 1.5, 0.14)],
  red_tower: [at("ember", 0.5, 0.25, 1.5, 0.06)],
  pandora_box: [at("purple", 0.5, 0.35, 3, 0.05)],
  treasure_chest: [at("goldGlint", 0.5, 0.5, 1.2, 0.14)],
};

const TOWN_SOURCES: Record<string, Source[]> = {
  rampart: [at("leaf", 0.5, 0.3, 0.6, 0.2)],
  tower: [at("blue", 0.5, 0.43, 1.5, 0.15)],
  inferno: [at("ember", 0.5, 0.5, 4, 0.2)],
  necropolis: [at("mist", 0.5, 0.85, 1, 0.24)],
  dungeon: [at("purple", 0.5, 0.45, 2, 0.24)],
  conflux: [at("blue", 0.5, 0.1, 1, 0.04), at("gold", 0.33, 0.25, 0.7, 0.04), at("purple", 0.67, 0.25, 0.7, 0.04)],
};

const EMISSION_BOOST = 2;
// Places looked at on screen every second.
const GROUND_PICKS = 170;
const GROUND_EFFECTS: Partial<Record<TerrainType, { kind: EffectKind; chance: number; lift: number }>> = {
  [TerrainType.LAVA]: { kind: "ember", chance: 0.7, lift: 0 },
  [TerrainType.SNOW]: { kind: "snowflake", chance: 0.6, lift: 46 },
  [TerrainType.SWAMP]: { kind: "firefly", chance: 0.45, lift: 8 },
  [TerrainType.SAND]: { kind: "dust", chance: 0.08, lift: 0 },
  [TerrainType.ROUGH]: { kind: "dust", chance: 0.05, lift: 0 },
  [TerrainType.SUBTERRANEAN]: { kind: "spore", chance: 0.3, lift: 4 },
};
const MEADOWS: TerrainType[] = [TerrainType.GRASS, TerrainType.FOREST];
const BUTTERFLIES = 7;
const BUTTERFLY_TINTS = [0xffd84a, 0xff9a3c, 0x7fc4ff, 0xffffff, 0xf08ad0];
const FISH_LEAP_MS = 900;
// Gulls stay out at sea; the painted bird always heads down the screen.
const GULLS = 3;
const GULL_REACH = 85;
const GULL_SPEED = 26;
const GULL_GLIDE_FRAME = 2;

type Bounds = { left: number; right: number; top: number; bottom: number };
/** What the ground is at a point of the map, with the height of its surface. */
export type GroundAt = (x: number, y: number) => { terrain: TerrainType; x: number; y: number } | null;
type Butterfly = { sprite: Phaser.GameObjects.Image; x: number; y: number; phase: number; until: number };
type Gull = { sprite: Phaser.GameObjects.Image; x: number; y: number; direction: 1 | -1; startedAt: number; nextAt: number };
type Fish = { sprite: Phaser.GameObjects.Image; x: number; y: number; direction: 1 | -1; startedAt: number; nextAt: number };
type Site = {
  sources: Source[];
  light?: { sprite: Phaser.GameObjects.Image; kind: LightKind; phase: number };
  bounds: Bounds;
  actors?: BuildingActors;
  strip?: { sprite: Phaser.GameObjects.Image; frames: number; frameMs: number; offset: number };
};

function ensureTextures(scene: Phaser.Scene) {
  if (scene.textures.exists(PUFF)) return;
  const draw = (key: string, width: number, height: number, alphaAt: (x: number, y: number) => number) => {
    const texture = scene.textures.createCanvas(key, width, height);
    if (!texture) return;
    const image = texture.context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) image.data.set([255, 255, 255, Math.round(255 * alphaAt(x, y))], (y * width + x) * 4);
    }
    texture.context.putImageData(image, 0, 0);
    texture.refresh();
  };
  // Stepped edges, to sit well with the pixel art.
  draw(PUFF, 16, 16, (x, y) => {
    const distance = Math.hypot(x - 7.5, y - 7.5) / 8;
    return distance < 0.45 ? 0.85 : distance < 0.72 ? 0.5 : distance < 0.95 ? 0.22 : 0;
  });
  draw(SPARK, 5, 5, (x, y) => (x === 2 && y === 2 ? 1 : x === 2 || y === 2 ? (Math.abs(x - 2) + Math.abs(y - 2) === 1 ? 0.8 : 0.3) : 0));
  draw(LEAF, 5, 3, (x, y) => (y === 1 || (x > 0 && x < 4) ? 1 : 0));
}

export class MapEffects {
  private readonly emitters = new Map<EffectKind, Phaser.GameObjects.Particles.ParticleEmitter>();
  private readonly sites = new Map<string, Site>();
  private readonly butterflies: Butterfly[] = [];
  private readonly gulls: Gull[] = [];
  private fish: Fish | null = null;
  private lastAt = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly layer: Phaser.GameObjects.Container) {
    ensureTextures(scene);
  }

  addSite(object: MapObjectData, sprite: Phaser.GameObjects.GameObject | undefined, spritePath: string | undefined, bounds: Bounds | null) {
    this.removeSite(object.id);
    if (!bounds) return;
    const town = object.type === "town";
    const type = town
      ? `town:${object.faction ?? "castle"}`
      : object.buildingType === "external_dwelling" ? `dwelling:${object.dwellingUnitType ?? ""}` : object.buildingType ?? "";
    const sources = (town ? TOWN_SOURCES[object.faction ?? "castle"] : BUILDING_SOURCES[type]) ?? [];
    const animation = spritePath ? BUILDING_ANIMATIONS[spritePath] : undefined;
    const light = sprite instanceof Phaser.GameObjects.Image && spritePath ? this.addLight(type, sprite, spritePath, object) : undefined;
    const strip = animation && sprite instanceof Phaser.GameObjects.Image && sprite.texture.key === animation.path
      ? { sprite, frames: animation.frames, frameMs: animation.frameMs, offset: Math.floor(hashTile(object.x, object.y) * animation.frames) }
      : undefined;
    const acts = BUILDING_ACTS[type] ?? [];
    if (sources.length === 0 && !strip && !light && acts.length === 0) return;
    const actors = sprite instanceof Phaser.GameObjects.Image
      ? new BuildingActors(this.scene, acts, bounds, sprite, hashTile(object.y, object.x))
      : undefined;
    this.sites.set(object.id, { sources, bounds, actors, strip, light });
  }

  removeSite(objectId: string) {
    const site = this.sites.get(objectId);
    site?.light?.sprite.destroy();
    site?.actors?.destroy();
    this.sites.delete(objectId);
  }

  /** Laid right over the sprite, in its own layer, so that what stands in front hides both. */
  private addLight(type: string, sprite: Phaser.GameObjects.Image, spritePath: string, object: MapObjectData) {
    const light = BUILDING_LIGHTS[type];
    const texture = light && ensureLightTexture(this.scene, spritePath, light);
    if (!light || !texture || !sprite.parentContainer) return undefined;
    const overlay = this.scene.add.image(sprite.x, sprite.y, texture)
      .setOrigin(sprite.originX, sprite.originY)
      .setDisplaySize(sprite.displayWidth, sprite.displayHeight)
      .setDepth(sprite.depth + 0.01)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
    sprite.parentContainer.add(overlay);
    return { sprite: overlay, kind: light.kind, phase: hashTile(object.x, object.y) * Math.PI * 2 };
  }

  /** Dark again, when the player turns animations off. */
  rest() {
    for (const { light, actors } of this.sites.values()) {
      light?.sprite.setAlpha(0);
      actors?.setVisible(false);
    }
  }

  clear() {
    this.layer.removeAll(true);
    this.emitters.clear();
    for (const { light, actors } of this.sites.values()) {
      light?.sprite.destroy();
      actors?.destroy();
    }
    this.sites.clear();
    this.butterflies.length = 0;
    this.gulls.length = 0;
    this.fish = null;
  }

  update(time: number, view: Phaser.Geom.Rectangle, groundAt: GroundAt) {
    const seconds = Math.min(0.1, Math.max(0, (time - this.lastAt) / 1000));
    this.lastAt = time;
    for (const site of this.sites.values()) {
      const { bounds } = site;
      const width = bounds.right - bounds.left, height = bounds.bottom - bounds.top;
      const centerX = bounds.left + width / 2;
      const visible = isSpritePointInView(centerX, bounds.bottom, view);
      site.actors?.setVisible(visible);
      if (site.light) site.light.sprite.visible = visible;
      if (!visible) continue;
      if (site.light) site.light.sprite.alpha = getLightAlpha(site.light.kind, time, site.light.phase);
      site.actors?.update(time, this.onHit);
      if (site.strip) {
        const { sprite, frames, frameMs, offset } = site.strip;
        if (sprite.active) sprite.setFrame((Math.floor(time / frameMs) + offset) % frames, false, false);
      }
      for (const { kind, x, y, spread = 0, rate } of site.sources) {
        if (Math.random() > rate * EMISSION_BOOST * seconds) continue;
        const angle = Math.random() * Math.PI * 2, distance = Math.sqrt(Math.random()) * spread;
        this.emit(kind, bounds.left + width * (x + Math.cos(angle) * distance), bounds.top + height * (y + Math.sin(angle) * distance));
      }
    }
    this.stirGround(seconds, view, groundAt);
    this.flutter(time, seconds, view, groundAt);
    this.leap(time, view, groundAt);
    this.glide(time, view, groundAt);
  }

  private pickGround(view: Phaser.Geom.Rectangle, groundAt: GroundAt) {
    return groundAt(view.x + Math.random() * view.width, view.y + Math.random() * view.height);
  }

  /** Embers over lava, snow in the cold, fireflies in the swamp, dust in the desert. */
  private stirGround(seconds: number, view: Phaser.Geom.Rectangle, groundAt: GroundAt) {
    for (let left = GROUND_PICKS * seconds; left > 0; left--) {
      if (left < 1 && Math.random() > left) break;
      const ground = this.pickGround(view, groundAt);
      const effect = ground && GROUND_EFFECTS[ground.terrain];
      if (ground && effect && Math.random() < effect.chance) this.emit(effect.kind, ground.x, ground.y - effect.lift);
    }
  }

  private flutter(time: number, seconds: number, view: Phaser.Geom.Rectangle, groundAt: GroundAt) {
    if (this.butterflies.length < BUTTERFLIES) {
      const sprite = this.scene.add.image(0, 0, BUTTERFLY_SPRITE, 0).setVisible(false);
      this.layer.add(sprite);
      this.butterflies.push({ sprite, x: 0, y: 0, phase: Math.random() * 100, until: 0 });
    }
    for (const butterfly of this.butterflies) {
      const { sprite, phase } = butterfly;
      if (time > butterfly.until || !isSpritePointInView(butterfly.x, butterfly.y, view)) {
        const ground = this.pickGround(view, groundAt);
        const found = !!ground && MEADOWS.includes(ground.terrain);
        sprite.visible = found;
        if (!found) continue;
        butterfly.x = ground.x;
        butterfly.y = ground.y;
        butterfly.until = time + 9000 + Math.random() * 9000;
        sprite.setTint(BUTTERFLY_TINTS[Math.floor(Math.random() * BUTTERFLY_TINTS.length)]);
      }
      const t = time * 0.001 + phase;
      butterfly.x += (Math.sin(t * 0.9) * 16 + Math.sin(t * 2.3) * 12) * seconds;
      butterfly.y += (Math.cos(t * 0.7) * 9 + Math.sin(t * 1.9) * 9) * seconds;
      sprite.setPosition(butterfly.x, butterfly.y - 14 + Math.sin(t * 7) * 2.5);
      sprite.setFrame([0, 1, 2, 1][Math.floor(t * 13) % 4], false, false);
    }
  }

  /** A gull glides over open water, then is lost from sight before the shore. */
  private glide(time: number, view: Phaser.Geom.Rectangle, groundAt: GroundAt) {
    if (this.gulls.length < GULLS) {
      const sprite = this.scene.add.image(0, 0, GULL_SPRITE, 0).setVisible(false);
      this.layer.add(sprite);
      this.gulls.push({ sprite, x: 0, y: 0, direction: 1, startedAt: 0, nextAt: time + 1000 + this.gulls.length * 5000 });
    }
    for (const gull of this.gulls) {
      const { sprite } = gull;
      if (!gull.startedAt) {
        if (time < gull.nextAt) continue;
        const middle = this.pickGround(view, groundAt), direction = Math.random() < 0.5 ? 1 : -1;
        const open = middle && [-1, -0.5, 0, 0.5, 1].every((step) =>
          groundAt(middle.x + direction * step * GULL_REACH, middle.y + step * GULL_REACH * 0.5)?.terrain === TerrainType.WATER);
        if (!open) continue;
        Object.assign(gull, { x: middle.x, y: middle.y - 16, direction, startedAt: time });
      }
      const along = ((time - gull.startedAt) / 1000) * GULL_SPEED - GULL_REACH;
      if (along > GULL_REACH) {
        gull.startedAt = 0;
        gull.nextAt = time + 4000 + Math.random() * 9000;
        sprite.visible = false;
        continue;
      }
      // Three beats, then a long glide.
      const cycle = ((time - gull.startedAt) / 1000) % 4.2;
      sprite.setVisible(true)
        .setPosition(gull.x + gull.direction * along, gull.y + along * 0.5 + Math.sin(time * 0.002) * 1.5)
        .setScale(gull.direction * 0.62, 0.62)
        .setAlpha(Math.min(1, (GULL_REACH - Math.abs(along)) / 22))
        .setFrame(cycle < 1.8 ? Math.floor(cycle * 10 + GULL_GLIDE_FRAME) % 6 : GULL_GLIDE_FRAME, false, false);
    }
  }

  /** From time to time a fish leaps out of the water. */
  private leap(time: number, view: Phaser.Geom.Rectangle, groundAt: GroundAt) {
    if (!this.fish) {
      const sprite = this.scene.add.image(0, 0, FISH_SPRITE).setVisible(false);
      this.layer.add(sprite);
      this.fish = { sprite, x: 0, y: 0, direction: 1, startedAt: 0, nextAt: time + 1500 };
    }
    const { fish } = this;
    if (!fish.startedAt) {
      if (time < fish.nextAt) return;
      const ground = this.pickGround(view, groundAt);
      const direction = Math.random() < 0.5 ? 1 : -1;
      if (ground?.terrain !== TerrainType.WATER || groundAt(ground.x + direction * 30, ground.y)?.terrain !== TerrainType.WATER) return;
      Object.assign(fish, { x: ground.x, y: ground.y, direction, startedAt: time });
      this.splash(fish.x, fish.y);
    }
    const progress = (time - fish.startedAt) / FISH_LEAP_MS;
    const x = fish.x + fish.direction * progress * 30;
    fish.sprite.setVisible(progress < 1);
    if (progress >= 1) {
      this.splash(x, fish.y);
      fish.startedAt = 0;
      fish.nextAt = time + 2500 + Math.random() * 4000;
      return;
    }
    // The picture looks to the left.
    fish.sprite.setPosition(x, fish.y - Math.sin(progress * Math.PI) * 20).setScale(-fish.direction, 1);
    fish.sprite.rotation = fish.direction * (progress - 0.5) * 1.9;
  }

  private splash(x: number, y: number) {
    for (let drop = 0; drop < 9; drop++) this.emit("drop", x + (Math.random() - 0.5) * 8, y);
  }

  emit(kind: EffectKind, x: number, y: number) {
    let emitter = this.emitters.get(kind);
    if (!emitter) {
      const [texture, config] = EFFECTS[kind];
      emitter = this.scene.add.particles(0, 0, texture, { ...config, emitting: false, maxAliveParticles: 400 });
      this.layer.add(emitter);
      this.emitters.set(kind, emitter);
    }
    emitter.emitParticleAt(x, y, 1);
  }

  private readonly onHit = (hit: ActorHit, x: number, y: number) => {
    const kind = hit === "sparks" ? "clash" : hit;
    for (let i = 0; i < (hit === "dust" ? 1 : 4); i++) this.emit(kind, x, y);
  };
}
