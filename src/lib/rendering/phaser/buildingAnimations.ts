import type Phaser from "phaser";

/** Strips made by `scripts/animate-map-buildings.mjs`, by path of the painted sprite. */
type BuildingAnimation = { path: string; frameWidth: number; frameHeight: number; frames: number; frameMs: number };

const SPRITES = "/assets/sprites/map";
const FLAG_FRAMES = 12;
const FLAG_FRAME_MS = 85;

export const BUILDING_ANIMATIONS: Record<string, BuildingAnimation> = {};
const strip = (name: string, frameWidth: number, frameHeight: number, frames: number, frameMs: number) => {
  BUILDING_ANIMATIONS[`${SPRITES}/${name}.webp`] = {
    path: `${SPRITES}/animated/${name.split("/").at(-1)}.webp`, frameWidth, frameHeight, frames, frameMs,
  };
};

// Wheels, blades and spheres
strip("adventure-water-mill", 147, 160, 60, 75);
strip("adventure-water-wheel", 116, 160, 60, 75);
strip("sawmill", 256, 256, 24, 45);
strip("adventure-stargate", 256, 256, 36, 85);
strip("adventure-star-axis", 187, 200, 48, 110);
strip("adventure-observatory", 200, 200, 32, 130);
strip("adventure-redwood-observatory", 93, 200, 32, 130);
// Water
strip("adventure-fountain-of-fortune", 188, 192, 16, 80);
strip("gem-pond", 256, 256, 16, 120);
strip("adventure-magic-well", 131, 200, 16, 110);
strip("adventure-mystical-garden", 207, 200, 16, 90);
strip("adventure-garden-of-revelation", 205, 200, 16, 90);
strip("creature-bank-naga-bank", 200, 200, 16, 120);
strip("creature-bank-derelict-ship", 200, 200, 16, 120);
strip("dwellings/external-dwelling-water_elemental", 200, 200, 16, 90);
// Flags
strip("adventure-arena", 185, 200, FLAG_FRAMES, FLAG_FRAME_MS);
strip("adventure-mercenary-camp", 226, 180, FLAG_FRAMES, FLAG_FRAME_MS);
strip("adventure-school-of-war", 214, 180, FLAG_FRAMES, FLAG_FRAME_MS);
strip("adventure-cartographer", 148, 200, FLAG_FRAMES, FLAG_FRAME_MS);
strip("creature-bank-bandit-camp", 207, 200, FLAG_FRAMES, FLAG_FRAME_MS);
strip("creature-bank-cyclops-stockpile", 200, 200, FLAG_FRAMES, FLAG_FRAME_MS);
strip("dwellings/external-dwelling-archer", 96, 96, FLAG_FRAMES, FLAG_FRAME_MS);
strip("dwellings/external-dwelling-pikeman", 96, 96, FLAG_FRAMES, FLAG_FRAME_MS);
for (const unit of ["black_knight", "goblin", "ogre", "orc"]) strip(`dwellings/external-dwelling-${unit}`, 96, 96, FLAG_FRAMES, FLAG_FRAME_MS);

export function preloadBuildingAnimations(scene: Phaser.Scene) {
  for (const animation of Object.values(BUILDING_ANIMATIONS)) {
    scene.load.spritesheet(animation.path, animation.path, animation);
  }
}
