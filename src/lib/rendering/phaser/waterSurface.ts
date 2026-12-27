import Phaser from "phaser";
import { TerrainType, type GameMap } from "@/lib/game/types";
import { cartToIso, TILE_HEIGHT, TILE_WIDTH } from "@/lib/rendering/phaser/iso";
import {
  cellBorder, getLiquidFrame, getShoreFrame, LIQUID_EDGES, LIQUID_PATTERN as PATTERN, LiquidTexture, TAU, type LiquidPaint,
} from "@/lib/rendering/phaser/liquidTexture";

const CHUNK = 10;

const WATER_PAINT: LiquidPaint = {
  key: "my-heroes-water-surface",
  frames: 30,
  frameMs: 95,
  surface(u, v, time) {
    const crest = cellBorder(u, v, time, 2.5);
    // A long swell rolls under the small waves.
    const swell = Math.sin(TAU * ((u + v) / PATTERN - time)) * 0.6 + Math.sin(TAU * ((2 * u - v) / PATTERN + time)) * 0.4;
    // Crests break up: thin and pale where the swell lifts them, gone in the troughs.
    const broken = 0.5 + 0.5 * Math.sin(TAU * ((4 * u - 3 * v) / PATTERN + 2 * time)) * Math.sin(TAU * ((2 * u + 5 * v) / PATTERN - time));
    const lift = Math.max(0, 0.25 + swell * 0.55 + (broken - 0.5) * 0.9);
    const [r, g, b] = [14 + swell * 7, 98 + swell * 17, 150 + swell * 19];
    if (crest < 0.035 * lift + 0.004 && lift > 0.75) return [186, 233, 244, 255];
    if (crest < 0.11 * lift) return [r + 44 * lift, g + 52 * lift, b + 40 * lift, 255];
    if (crest < 0.26 * lift) return [r + 13, g + 21, b + 18, 255];
    return [r, g, b, 255];
  },
  // Foam washing against the shore.
  shore(away, along, time) {
    const reach = 0.13 + 0.07 * Math.sin(TAU * (time + along)) + 0.035 * Math.sin(TAU * (3 * along - 2 * time));
    const alpha = away < reach - 0.05 ? 95 : away < reach ? 225 : Math.abs(away - reach - 0.13) < 0.02 ? 90 : 0;
    return alpha ? [226, 248, 252, alpha] : null;
  },
};

type Chunk = { layer: Phaser.GameObjects.Container; left: number; right: number; top: number; bottom: number };

export class WaterSurface {
  private readonly texture: LiquidTexture;
  private readonly chunks: Chunk[] = [];

  constructor(scene: Phaser.Scene, map: GameMap, parent: Phaser.GameObjects.Container, depth: number, tileDepth: (x: number, y: number) => number) {
    this.texture = new LiquidTexture(scene, WATER_PAINT);
    const isWater = (x: number, y: number) => map.tiles[y]?.[x]?.terrain === TerrainType.WATER;
    for (let cy = 0; cy < map.height; cy += CHUNK) {
      for (let cx = 0; cx < map.width; cx += CHUNK) {
        const images: Phaser.GameObjects.Image[] = [];
        const chunk: Chunk = { layer: null!, left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
        for (let y = cy; y < Math.min(map.height, cy + CHUNK); y++) {
          for (let x = cx; x < Math.min(map.width, cx + CHUNK); x++) {
            if (!isWater(x, y)) continue;
            const iso = cartToIso(x, y);
            const top = iso.y - tileDepth(x, y);
            images.push(new Phaser.GameObjects.Image(scene, iso.x, top, this.texture.key, getLiquidFrame(x, y)));
            LIQUID_EDGES.forEach(([dx, dy], edge) => {
              if (map.tiles[y + dy]?.[x + dx] && !isWater(x + dx, y + dy)) {
                images.push(new Phaser.GameObjects.Image(scene, iso.x, top, this.texture.key, getShoreFrame(edge)));
              }
            });
            chunk.left = Math.min(chunk.left, iso.x - TILE_WIDTH); chunk.right = Math.max(chunk.right, iso.x + TILE_WIDTH);
            chunk.top = Math.min(chunk.top, top - TILE_HEIGHT); chunk.bottom = Math.max(chunk.bottom, top + TILE_HEIGHT);
          }
        }
        if (images.length === 0) continue;
        chunk.layer = scene.add.container(0, 0, images).setDepth(depth);
        parent.add(chunk.layer);
        this.chunks.push(chunk);
      }
    }
  }

  /** Only the water on screen is drawn. */
  cull(view: Phaser.Geom.Rectangle) {
    for (const { layer, left, right, top, bottom } of this.chunks) {
      layer.visible = right >= view.x && left <= view.right && bottom >= view.y && top <= view.bottom;
    }
  }

  animate(time: number) {
    if (this.chunks.length > 0) this.texture.animate(time);
  }
}
