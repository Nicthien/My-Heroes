import type Phaser from "phaser";

/**
 * Slow movements of things the wind or the waves really carry: vegetation,
 * and wrecks at sea. Positions are derived from the resting pose, so
 * nothing drifts and the pose can be restored at any time.
 */
export type AmbientMotion = "wind" | "waves";

type AmbientTarget = Phaser.GameObjects.Image;

export type AmbientSprite = {
  sprite: AmbientTarget;
  motion: AmbientMotion;
  baseY: number;
  phase: number;
};

// Rock, crystal, ice and masonry do not bend in the wind.
const RIGID_DECOR = /mountain-(?:desert|granite|mossy|pine|snowcap|volcanic)|boulder|stalagmite|crystal|rubble|cave-wall|cliff|pine-rock|log|deadfall|stump|barricade|barrier/;
const LEAFY_DECOR = /grove|copse|birch|hedge|willow|broadleaf|underwood|sapling|mangrove/;

export function getDecorMotion(spritePath: string): AmbientMotion | null {
  return RIGID_DECOR.test(spritePath) ? null : "wind";
}

/** Whether the wind can tear leaves off this decor. */
export function shedsLeaves(spritePath: string) {
  return LEAFY_DECOR.test(spritePath) && !/snow|pine|dead/.test(spritePath);
}

export function createAmbientSprite(sprite: AmbientTarget, motion: AmbientMotion): AmbientSprite {
  return {
    sprite,
    motion,
    baseY: sprite.y,
    phase: ((sprite.x * 0.137 + sprite.y * 0.071) % 1) * Math.PI * 2,
  };
}

export function animateAmbientSprite(ambient: AmbientSprite, time: number) {
  const { sprite, phase } = ambient;
  if (ambient.motion === "wind") {
    // Gusts cross the map from west to east, so neighbours bend one after the other.
    const gust = 0.55 + 0.45 * Math.sin(time * 0.00035 - sprite.x * 0.0021);
    sprite.angle = Math.sin(time * 0.0016 - sprite.x * 0.008 + sprite.y * 0.004) * gust * 1.7;
  } else {
    sprite.y = ambient.baseY + Math.sin(time * 0.0015 + phase) * 1.6;
    sprite.angle = Math.sin(time * 0.0011 + phase) * 1.6;
  }
}

/** Back to the resting pose, when the player turns animations off. */
export function restAmbientSprite({ sprite, baseY }: AmbientSprite) {
  sprite.y = baseY;
  sprite.angle = 0;
}
