import type Phaser from "phaser";

/** Small people living around the buildings: they walk, work, train and fight. */
export const PEOPLE_SPRITE = "/assets/sprites/map/animated/people.webp";
export const PEOPLE_FRAME = { frameWidth: 56, frameHeight: 56 };
// Rows of the sheet; each has four steps, then a tool raised and brought down.
const OUTFITS = ["villager", "blue", "red", "monk", "mage", "elf", "orc", "goblin", "lizard", "skeleton", "undead", "imp", "dark", "miner"] as const;
type Outfit = (typeof OUTFITS)[number];
const POSES = 6, STEPS = 4, STEP = 0, STAND = 1, RAISED = 4, STRUCK = 5;
const SCALE = 0.42;
const WALK_SPEED = 10;
const PAUSE_MS = 1400;
const STRIKE_MS = 620;

/** Points are fractions of the building's picture. */
type Point = [number, number];
export type Act =
  | { act: "walk"; who: Outfit; from: Point; to: Point }
  | { act: "duel"; who: [Outfit, Outfit]; at: Point }
  | { act: "work"; who: Outfit; at: Point; facing: 1 | -1; hits: "sparks" | "sawdust" | "dust" };

const walk = (who: Outfit, from: Point = [0.1, 0.82], to: Point = [0.44, 0.98]): Act => ({ act: "walk", who, from, to });
const duel = (one: Outfit, other: Outfit, at: Point): Act => ({ act: "duel", who: [one, other], at });
const work = (who: Outfit, at: Point, facing: 1 | -1, hits: "sparks" | "sawdust" | "dust"): Act => ({ act: "work", who, at, facing, hits });

export const BUILDING_ACTS: Partial<Record<string, Act[]>> = {
  "town:castle": [walk("blue", [0.24, 0.9], [0.44, 0.97])],
  "town:rampart": [walk("elf", [0.24, 0.9], [0.44, 0.97])],
  "town:tower": [walk("mage", [0.24, 0.9], [0.42, 0.98])],
  "town:inferno": [walk("imp", [0.24, 0.9], [0.44, 0.97])],
  "town:necropolis": [walk("skeleton", [0.24, 0.9], [0.44, 0.97])],
  "town:dungeon": [walk("dark", [0.24, 0.9], [0.44, 0.97])],
  "town:stronghold": [walk("orc", [0.24, 0.9], [0.44, 0.97])],
  "town:fortress": [walk("lizard", [0.24, 0.9], [0.44, 0.97])],
  "town:conflux": [walk("mage", [0.24, 0.9], [0.42, 0.98])],

  gold_mine: [work("miner", [0.18, 0.93], 1, "sparks")],
  ore_pit: [work("miner", [0.55, 0.96], 1, "sparks")],
  crystal_cavern: [work("miner", [0.52, 0.97], 1, "sparks")],
  sulfur_dune: [work("miner", [0.22, 0.95], 1, "dust")],
  sawmill: [work("villager", [0.24, 0.97], 1, "sawdust")],
  alchemist_lab: [walk("mage", [0.34, 0.97], [0.56, 0.99])],

  arena: [duel("red", "blue", [0.52, 0.52]), walk("villager", [0.32, 0.42], [0.42, 0.6])],
  school_of_war: [duel("blue", "red", [0.5, 0.56]), work("villager", [0.33, 0.56], -1, "dust")],
  mercenary_camp: [walk("red", [0.3, 0.93], [0.7, 0.88]), work("red", [0.52, 0.72], 1, "sparks")],
  bandit_camp: [walk("villager", [0.3, 0.72], [0.62, 0.74]), walk("orc", [0.62, 0.56], [0.52, 0.72])],
  stables: [walk("villager", [0.14, 0.95], [0.5, 1.02]), work("villager", [0.74, 0.97], 1, "sawdust")],
  marletto_tower: [walk("blue", [0.16, 0.99], [0.4, 1.02]), walk("blue", [0.32, 0.27], [0.68, 0.27])],
  observatory: [walk("mage", [0.24, 0.92], [0.5, 0.96])],
  redwood_observatory: [walk("elf", [0.26, 0.28], [0.8, 0.3])],
  cartographer: [walk("villager", [0.1, 0.88], [0.4, 1.02])],
  library_of_enlightenment: [walk("monk", [0.16, 0.86], [0.44, 0.99])],
  school_of_magic: [walk("mage", [0.36, 0.84], [0.62, 0.86])],
  temple: [walk("monk", [0.24, 0.94], [0.48, 1.0])],
  seer_hut: [walk("dark", [0.2, 0.72], [0.4, 0.8])],
  water_mill: [walk("villager", [0.12, 0.92], [0.42, 1.0])],
  war_machine_factory: [work("miner", [0.5, 0.84], -1, "sparks")],
  campfire: [walk("villager", [0.24, 0.86], [0.5, 0.96])],
  garden_of_revelation: [walk("monk", [0.3, 0.74], [0.6, 0.82])],
  churchyard: [walk("undead", [0.24, 0.72], [0.5, 0.86])],
  crypt: [walk("skeleton", [0.18, 0.74], [0.46, 0.88])],
  black_tower: [walk("dark", [0.2, 0.74], [0.46, 0.88])],
  red_tower: [walk("imp", [0.2, 0.74], [0.46, 0.9])],
  imp_cache: [walk("imp", [0.22, 0.72], [0.5, 0.82])],
  cyclops_stockpile: [walk("goblin", [0.18, 0.76], [0.44, 0.9])],
  wolf_raider_picket: [walk("orc", [0.2, 0.76], [0.46, 0.92])],
  pirate_cavern: [walk("villager", [0.3, 0.72], [0.52, 0.82])],
  mansion: [walk("villager", [0.24, 0.74], [0.46, 0.84])],
  dwarven_treasury: [walk("villager", [0.2, 0.74], [0.46, 0.88])],
  experimental_shop: [walk("mage", [0.2, 0.74], [0.46, 0.88])],
  ivory_tower: [walk("mage", [0.24, 0.74], [0.46, 0.84])],
  medusa_stores: [walk("lizard", [0.2, 0.74], [0.46, 0.88])],
};

const DWELLERS: Record<string, Outfit> = {
  archer: "blue", pikeman: "blue", swordsman: "blue", cavalier: "blue", griffin: "blue", monk: "monk", dwarf: "miner",
  centaur: "elf", wood_elf: "elf", gremlin: "goblin", golem: "miner", mage: "mage", genie: "mage", naga: "lizard",
  imp: "imp", gog: "imp", hell_hound: "imp", demon: "imp", pit_fiend: "imp", devil: "imp", efreet: "imp",
  skeleton: "skeleton", walking_dead: "undead", wight: "undead", vampire: "dark", lich: "skeleton", black_knight: "dark",
  troglodyte: "undead", beholder: "dark", medusa: "lizard", minotaur: "orc",
  goblin: "goblin", wolf_rider: "goblin", orc: "orc", ogre: "orc", cyclops: "orc", gnoll: "orc", lizardman: "lizard",
  psychic_elemental: "dark", earth_elemental: "miner",
};
for (const [unit, who] of Object.entries(DWELLERS)) BUILDING_ACTS[`dwelling:${unit}`] = [walk(who)];

type Bounds = { left: number; right: number; top: number; bottom: number };
export type ActorHit = "sparks" | "sawdust" | "dust";
type Actor = { act: Act; sprites: Phaser.GameObjects.Image[]; phase: number; struck: number };

export class BuildingActors {
  private readonly actors: Actor[];
  private readonly sprites: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene, acts: Act[], private readonly bounds: Bounds, building: Phaser.GameObjects.Image, seed: number) {
    this.actors = acts.map((act, index) => {
      const outfits = act.act === "duel" ? act.who : [act.who];
      const sprites = outfits.map((outfit) => scene.add.image(0, 0, PEOPLE_SPRITE, OUTFITS.indexOf(outfit) * POSES)
        .setOrigin(0.5, 0.96).setScale(SCALE).setDepth(building.depth + 0.02).setVisible(false));
      building.parentContainer?.add(sprites);
      this.sprites.push(...sprites);
      return { act, sprites, phase: (seed + index * 0.37) * 20000, struck: -1 };
    });
  }

  setVisible(visible: boolean) {
    for (const sprite of this.sprites) sprite.visible = visible;
  }

  destroy() {
    for (const sprite of this.sprites) sprite.destroy();
  }

  private place(sprite: Phaser.GameObjects.Image, who: Outfit, pose: number, x: number, y: number, facing: number) {
    sprite.setPosition(x, y).setScale(facing * SCALE, SCALE).setFrame(OUTFITS.indexOf(who) * POSES + pose, false, false);
  }

  update(time: number, onHit: (hit: ActorHit, x: number, y: number) => void) {
    const { left, right, top, bottom } = this.bounds;
    const at = ([x, y]: Point): Point => [left + (right - left) * x, top + (bottom - top) * y];
    for (const actor of this.actors) {
      const { act, sprites } = actor, now = time + actor.phase;
      if (act.act === "walk") {
        const [fx, fy] = at(act.from), [tx, ty] = at(act.to);
        const travel = (Math.hypot(tx - fx, ty - fy) / WALK_SPEED) * 1000, half = travel + PAUSE_MS;
        const cycle = now % (2 * half), back = cycle >= half;
        const along = Math.min(1, (cycle % half) / travel), moving = along < 1;
        const p = back ? 1 - along : along;
        const facing = (tx >= fx ? 1 : -1) * (back ? -1 : 1);
        this.place(sprites[0], act.who, moving ? Math.floor(now / 170) % STEPS : STAND, fx + (tx - fx) * p, fy + (ty - fy) * p, facing);
        continue;
      }
      const [x, y] = at(act.at);
      const beat = Math.floor(now / STRIKE_MS), progress = (now % STRIKE_MS) / STRIKE_MS;
      if (act.act === "work") {
        // Two blows, then a moment to breathe.
        const resting = beat % 4 === 3, down = progress > 0.6;
        this.place(sprites[0], act.who, resting ? STAND : down ? STRUCK : RAISED, x, y, act.facing);
        if (!resting && down && actor.struck !== beat) {
          actor.struck = beat;
          onHit(act.hits, x + act.facing * 9, y - 3);
        }
        continue;
      }
      // The fighters strike in turn, circling around each other.
      const turn = beat % 2, down = progress > 0.55;
      const sway = Math.sin(now * 0.0011) * 5, gap = 9 + Math.sin(now * 0.0023) * 1.2;
      sprites.forEach((sprite, index) => {
        const side = index ? 1 : -1, attacks = turn === index;
        const lunge = attacks && down ? 2 : !attacks && down ? -1 : 0;
        this.place(sprite, act.who[index], attacks ? (down ? STRUCK : RAISED) : down ? RAISED : STEP, x + sway + side * (gap - lunge), y + side * sway * 0.3, -side);
      });
      if (down && actor.struck !== beat) {
        actor.struck = beat;
        onHit("sparks", x + sway, y - 9);
        if (beat % 3 === 0) onHit("dust", x + sway, y);
      }
    }
  }
}
