import type Phaser from "phaser";
import { TerrainType, type GameMap, type MapTile } from "@/lib/game/types";
import { cartToIso, TILE_HEIGHT, TILE_WIDTH } from "@/lib/rendering/phaser/iso";
import { hashTile } from "@/lib/rendering/phaser/pointMath";

/**
 * The sea pouring over the edge of the world. A painted sheet of falling water
 * scrolls down, stretches as it gains speed and breaks up into foam; neighbours
 * show the next slice of the same sheet, so that a whole coast reads as one fall.
 */
export const WATERFALL_SPRITE = "/assets/sprites/map/animated/waterfall.webp";
type Face = "SE" | "SW";
/** Sides of a fall, on screen, where the coast stops: the water frays there. */
type Ends = "" | "left" | "right" | "both";
type Fall = { image: Phaser.GameObjects.Image; slot: number; x: number; top: number; bottom: number };

const SLICE_WIDTH = TILE_WIDTH / 2;
const SLANT = TILE_HEIGHT / 2;
const SLICES = 6;
const FRAMES = 36;
const FRAME_MS = 100;
/** Height of the painted sheet, which repeats without a seam. */
const PERIOD = 224;
// Wide rather than tall: some graphics cards refuse textures over 4096 pixels.
const COLUMNS = 24;
const LENGTH = 380;
const HEIGHT = LENGTH + SLANT;

const WIDTH = SLICE_WIDTH * SLICES;
const DEEP_WATER = [13, 84, 134];
const FOAM = [226, 245, 251];

let sheet: Uint8ClampedArray | null = null;
function getSheet(scene: Phaser.Scene) {
  if (sheet) return sheet;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = PERIOD;
  const context = canvas.getContext("2d")!;
  context.drawImage(scene.textures.get(WATERFALL_SPRITE).getSourceImage() as HTMLImageElement, 0, 0, WIDTH, PERIOD);
  sheet = context.getImageData(0, 0, WIDTH, PERIOD).data;
  return sheet;
}

/** Smooth wave between 0 and 1 along the coast, the same on both sides of the sheet. */
function wave(across: number, cell: number, seed: number) {
  const index = Math.floor(across / cell), part = across / cell - index, count = WIDTH / cell;
  const from = hashTile(index % count, seed), to = hashTile((index + 1) % count, seed);
  return from + (to - from) * part * part * (3 - 2 * part);
}

/** Where the sheet is read at this depth: water spreads out as it falls faster. */
const SHEET_ROWS = Array.from({ length: LENGTH }, (_, down) => (210 * Math.log(1 + down / 260)) % PERIOD);

function ensureTexture(scene: Phaser.Scene, face: Face, ends: Ends) {
  const key = `my-heroes-waterfall-${face}-${ends}`;
  if (scene.textures.exists(key)) return key;
  const rows = (FRAMES * SLICES) / COLUMNS;
  const texture = scene.textures.createCanvas(key, COLUMNS * SLICE_WIDTH, rows * HEIGHT)!;
  const image = texture.context.createImageData(COLUMNS * SLICE_WIDTH, rows * HEIGHT);
  const water = getSheet(scene);
  const light = face === "SW" ? 1 : 0.84;
  for (let frame = 0; frame < FRAMES; frame++) {
    for (let slice = 0; slice < SLICES; slice++) {
      const cell = frame * SLICES + slice;
      const left = (cell % COLUMNS) * SLICE_WIDTH, top = Math.floor(cell / COLUMNS) * HEIGHT;
      texture.add(`${frame}:${slice}`, 0, left, top, SLICE_WIDTH, HEIGHT);
      for (let x = 0; x < SLICE_WIDTH; x++) {
        const across = slice * SLICE_WIDTH + x;
        const lip = Math.floor(face === "SW" ? x / 2 : (SLICE_WIDTH - 1 - x) / 2);
        const reach = LENGTH * (0.5 + 0.34 * wave(across, 48, 5) + 0.16 * wave(across, 12, 9));
        const side = Math.min(ends === "left" || ends === "both" ? x : Infinity, ends === "right" || ends === "both" ? SLICE_WIDTH - 1 - x : Infinity);
        const crest = 2 + 3 * wave(across, 8, 13) + 2 * wave(across + (frame * WIDTH) / FRAMES, 16, 17);
        for (let down = 0; down < reach; down++) {
          const y = (SHEET_ROWS[down] - (frame * PERIOD) / FRAMES + PERIOD) % PERIOD;
          const row = Math.floor(y), blend = y - row;
          const a = (row * WIDTH + across) * 4, b = (((row + 1) % PERIOD) * WIDTH + across) * 4;
          const fall = down / reach;
          // Deep water near the top, more and more foam on the way down.
          const strength = Math.min(1, 0.5 + fall * 0.8);
          const foam = Math.max(0, 1 - down / crest);
          const pixel = ((top + lip + down) * image.width + left + x) * 4;
          for (let channel = 0; channel < 3; channel++) {
            const painted = water[a + channel] * (1 - blend) + water[b + channel] * blend;
            const wet = DEEP_WATER[channel] + (painted - DEEP_WATER[channel]) * strength;
            image.data[pixel + channel] = (wet + (FOAM[channel] - wet) * foam) * light;
          }
          // The sheet opens up on its way down, foam lasts longest.
          const pale = water[a] / 255;
          const alpha = Math.max(0, Math.min(1, (1 - fall) * 1.7 - (1 - pale) * fall * 0.8))
            * Math.max(0, Math.min(1, (side + 1 - fall * 20 * (1.3 - pale)) / 5 + (down < 24 ? 1 - down / 24 : 0)));
          image.data[pixel + 3] = 255 * alpha;
        }
      }
    }
  }
  texture.context.putImageData(image, 0, 0);
  texture.refresh();
  return key;
}

export class Waterfalls {
  private readonly falls: Fall[] = [];
  private visible: Fall[] = [];
  private frame = -1;

  constructor(private readonly scene: Phaser.Scene, map: GameMap, private readonly layer: Phaser.GameObjects.Container, tileDepth: (tile: MapTile) => number) {
    for (let y = 0; y < map.height; y++) this.addFall(map.tiles[y]?.[map.width - 1], "SE", y, tileDepth, map);
    for (let x = 0; x < map.width; x++) this.addFall(map.tiles[map.height - 1]?.[x], "SW", x, tileDepth, map);
  }

  private addFall(tile: MapTile | undefined, face: Face, along: number, tileDepth: (tile: MapTile) => number, map: GameMap) {
    if (!tile?.worldEdge || tile.terrain !== TerrainType.WATER) return;
    const falls = (step: number) => {
      const next = face === "SW" ? map.tiles[tile.y]?.[along + step] : map.tiles[along - step]?.[tile.x];
      return Boolean(next?.worldEdge) && next?.terrain === TerrainType.WATER;
    };
    const ends: Ends = falls(-1) ? (falls(1) ? "" : "right") : falls(1) ? "left" : "both";
    const iso = cartToIso(tile.x, tile.y);
    // SW runs from the west corner down to the south one, SE from the south corner up to the east one.
    const left = face === "SW" ? iso.x - SLICE_WIDTH : iso.x, top = iso.y - tileDepth(tile);
    const slot = face === "SW" ? along % SLICES : SLICES - 1 - (along % SLICES);
    const image = this.scene.add.image(left, top, ensureTexture(this.scene, face, ends), `0:${slot}`)
      .setOrigin(0, 0)
      .setDepth(iso.y + (face === "SW" ? 0.12 : 0.08));
    this.layer.add(image);
    this.falls.push({ image, slot, x: left + SLICE_WIDTH / 2, top, bottom: top + LENGTH });
  }

  cull(view: Phaser.Geom.Rectangle) {
    this.visible = [];
    for (const fall of this.falls) {
      const shown = fall.x + SLICE_WIDTH >= view.x && fall.x - SLICE_WIDTH <= view.right && fall.bottom + SLANT >= view.y && fall.top <= view.bottom;
      fall.image.visible = shown;
      if (shown) this.visible.push(fall);
    }
  }

  /** `spray` is called where water breaks up, a few times a second. */
  animate(time: number, spray: (x: number, y: number) => void) {
    const frame = Math.floor(time / FRAME_MS) % FRAMES;
    if (frame === this.frame) return;
    this.frame = frame;
    for (const fall of this.visible) fall.image.setFrame(`${frame}:${fall.slot}`, false, false);
    const count = this.visible.length;
    for (let i = 0; i < Math.min(5, count / 5); i++) {
      const fall = this.visible[Math.floor(Math.random() * count)];
      spray(fall.x + (Math.random() - 0.5) * SLICE_WIDTH, fall.top + (fall.bottom - fall.top) * (0.45 + Math.random() * 0.4));
    }
  }
}
