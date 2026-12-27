import type Phaser from "phaser";
import { TILE_HEIGHT, TILE_WIDTH } from "@/lib/rendering/phaser/iso";
import { hashTile } from "@/lib/rendering/phaser/pointMath";

/**
 * A liquid in motion. One canvas texture holds a patch of PATTERN x PATTERN
 * tiles that repeats seamlessly in space and in time, and every tile of the map
 * shows its piece of it: drawing the next picture into that canvas moves the
 * whole surface at once, whatever the size of the map.
 */
export const LIQUID_PATTERN = 6;
export const LIQUID_EDGES = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export const TAU = Math.PI * 2;
const CELL_WIDTH = TILE_WIDTH + 2;
const CELL_HEIGHT = TILE_HEIGHT + 2;

type Pixel = [number, number, number, number];
export type LiquidPaint = {
  key: string;
  frames: number;
  frameMs: number;
  /** Colour at a point, in tiles; `time` runs from 0 to 1 over the loop. */
  surface: (u: number, v: number, time: number) => Pixel;
  /** What is drawn along the shore: `away` from it and `along` it, 0 to 1. */
  shore: (away: number, along: number, time: number) => Pixel | null;
};

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** How close a point is to the border between two drifting cells: 0 on the border. */
export function cellBorder(u: number, v: number, time: number, cellsPerTile: number, drift = 0.4) {
  const size = LIQUID_PATTERN * cellsPerTile;
  const cu = u * cellsPerTile, cv = v * cellsPerTile;
  const iu = Math.floor(cu), iv = Math.floor(cv);
  let first = 9, second = 9;
  for (let dv = -1; dv <= 1; dv++) {
    for (let du = -1; du <= 1; du++) {
      const seed = hashTile(wrap(iu + du, size), wrap(iv + dv, size));
      const angle = TAU * ((seed > 0.5 ? time : -time) + seed * 7);
      const distance = Math.hypot(iu + du + 0.5 + Math.cos(angle) * drift - cu, iv + dv + 0.5 + Math.sin(angle) * drift - cv);
      if (distance < first) { second = first; first = distance; }
      else if (distance < second) second = distance;
    }
  }
  return second - first;
}

// Pictures are computed one per frame after the map appears, then kept.
const picturesByKey = new Map<string, ImageData[]>();

export class LiquidTexture {
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly pictures: ImageData[];
  private shown = -1;

  constructor(scene: Phaser.Scene, private readonly paint: LiquidPaint) {
    this.texture = scene.textures.exists(paint.key)
      ? (scene.textures.get(paint.key) as Phaser.Textures.CanvasTexture)
      : createTexture(scene, paint.key);
    this.pictures = picturesByKey.get(paint.key) ?? [];
    picturesByKey.set(paint.key, this.pictures);
    this.show(0);
  }

  get key() {
    return this.paint.key;
  }

  animate(time: number) {
    const { frames, frameMs } = this.paint;
    if (this.pictures.length < frames) this.pictures.push(this.paintPicture(this.pictures.length));
    // Until every picture is ready, the first ones play back and forth.
    const step = Math.floor(time / frameMs);
    const last = this.pictures.length - 1;
    this.show(this.pictures.length === frames ? step % frames : last && last - Math.abs((step % (2 * last)) - last));
  }

  private show(index: number) {
    if (index === this.shown) return;
    if (!this.pictures[index]) this.pictures[index] = this.paintPicture(index);
    this.shown = index;
    this.texture.context.putImageData(this.pictures[index], 0, 0);
    this.texture.refresh();
  }

  private paintPicture(index: number) {
    const image = this.texture.context.createImageData(CELL_WIDTH * LIQUID_PATTERN, CELL_HEIGHT * (LIQUID_PATTERN + 1));
    const time = index / this.paint.frames;
    for (let y = 0; y < CELL_HEIGHT; y++) {
      for (let x = 0; x < CELL_WIDTH; x++) {
        const dx = (x + 0.5 - CELL_WIDTH / 2) / (TILE_WIDTH / 2), dy = (y + 0.5 - CELL_HEIGHT / 2) / (TILE_HEIGHT / 2);
        if (Math.abs(dx) + Math.abs(dy) > 1.05) continue;
        const fu = 0.5 + (dx + dy) / 2, fv = 0.5 + (dy - dx) / 2;
        for (let j = 0; j < LIQUID_PATTERN; j++) {
          for (let i = 0; i < LIQUID_PATTERN; i++) {
            image.data.set(this.paint.surface(i + fu, j + fv, time), ((j * CELL_HEIGHT + y) * image.width + i * CELL_WIDTH + x) * 4);
          }
        }
        LIQUID_EDGES.forEach(([eu, ev], edge) => {
          const away = eu ? (eu > 0 ? 1 - fu : fu) : ev > 0 ? 1 - fv : fv;
          const pixel = this.paint.shore(away, eu ? fv : fu, time);
          if (pixel) image.data.set(pixel, ((LIQUID_PATTERN * CELL_HEIGHT + y) * image.width + edge * CELL_WIDTH + x) * 4);
        });
      }
    }
    return image;
  }
}

export const getLiquidFrame = (x: number, y: number) => `${x % LIQUID_PATTERN}:${y % LIQUID_PATTERN}`;
export const getShoreFrame = (edge: number) => `shore:${edge}`;

function createTexture(scene: Phaser.Scene, key: string) {
  const texture = scene.textures.createCanvas(key, CELL_WIDTH * LIQUID_PATTERN, CELL_HEIGHT * (LIQUID_PATTERN + 1))!;
  for (let j = 0; j < LIQUID_PATTERN; j++) {
    for (let i = 0; i < LIQUID_PATTERN; i++) texture.add(getLiquidFrame(i, j), 0, i * CELL_WIDTH, j * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT);
  }
  LIQUID_EDGES.forEach((_, edge) => texture.add(getShoreFrame(edge), 0, edge * CELL_WIDTH, LIQUID_PATTERN * CELL_HEIGHT, CELL_WIDTH, CELL_HEIGHT));
  return texture;
}
