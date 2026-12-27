import type Phaser from "phaser";
import type { GameMap } from "@/lib/game/types";
import { pseudoRandom } from "@/lib/rendering/phaser/pointMath";
import { cartToIso } from "@/lib/rendering/phaser/iso";

const TEXTURE_KEY = "my-heroes-cloud-shadow";
const TEXTURE_WIDTH = 256;
const TEXTURE_HEIGHT = 128;
const MARGIN = 420;
const TILES_PER_CLOUD = 200;
const MAX_CLOUDS = 28;

export type CloudShadow = {
  sprite: Phaser.GameObjects.Image;
  startX: number;
  speed: number;
  minX: number;
  span: number;
};

/** A soft patch of shade made of a few overlapping blots. */
function ensureTexture(scene: Phaser.Scene) {
  if (scene.textures.exists(TEXTURE_KEY)) return;
  const texture = scene.textures.createCanvas(TEXTURE_KEY, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  if (!texture) return;
  const context = texture.getContext();
  for (const [x, y, radius] of [[86, 66, 58], [140, 54, 52], [178, 72, 50], [118, 78, 48]]) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, "rgba(6, 12, 26, 0.55)");
    gradient.addColorStop(0.5, "rgba(6, 12, 26, 0.3)");
    gradient.addColorStop(1, "rgba(6, 12, 26, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  }
  texture.refresh();
}

/** Shadows of clouds sliding over the surface with the wind. */
export function createCloudShadows(scene: Phaser.Scene, map: GameMap, layer: Phaser.GameObjects.Container): CloudShadow[] {
  ensureTexture(scene);
  const minX = cartToIso(0, map.height).x - MARGIN;
  const span = cartToIso(map.width, 0).x + MARGIN - minX;
  const height = cartToIso(map.width, map.height).y;
  const count = Math.min(MAX_CLOUDS, Math.max(6, Math.round((map.width * map.height) / TILES_PER_CLOUD)));
  return Array.from({ length: count }, (_, index) => {
    const random = (salt: number) => pseudoRandom(index * 7.3 + 1.7, salt);
    const startX = ((index + random(1)) / count) * span;
    const sprite = scene.add.image(minX + startX, (0.12 + random(2) * 0.76) * height, TEXTURE_KEY);
    sprite.setScale(2 + random(3) * 1.8, 1.7 + random(4) * 1.2);
    sprite.setAlpha(0.48 + random(5) * 0.22);
    layer.add(sprite);
    return { sprite, startX, speed: 0.011 + random(6) * 0.007, minX, span };
  });
}

export function moveCloudShadows(clouds: readonly CloudShadow[], time: number) {
  for (const cloud of clouds) {
    cloud.sprite.x = cloud.minX + ((cloud.startX + time * cloud.speed) % cloud.span);
  }
}
