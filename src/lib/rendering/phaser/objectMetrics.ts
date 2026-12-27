import { isCreatureBankType } from "@/lib/game/creature-banks";
import {
  ADVENTURE_BUILDING_OFFSET_Y,
  BOAT_OFFSET_Y,
  GATE_DISPLAY_HEIGHT,
  GATE_DISPLAY_WIDTH,
  GATE_OFFSET_Y,
  HERO_OFFSET_Y,
  MAP_OBJECT_FOOT_OFFSET_Y,
  RESOURCE_BUILDING_DISPLAY_SIZE,
  RESOURCE_BUILDING_OFFSET_Y,
  TOWN_HERO_OFFSET_Y,
  TOWN_OFFSET_Y,
} from "@/lib/rendering/phaser/mapObjectLayout";
import { MAP_SPRITES, getBoatSpritesheet, getHeroSpritesheet } from "@/lib/rendering/phaser/assets";
import type { MapObjectData } from "@/lib/rendering/mapRenderer";

const ADVENTURE_BUILDING_SIZES: Record<string, [number, number]> = {
  water_mill: [66, 72],
  magic_shrine: [68, 67],
  seer_hut: [64, 71],
  mermaid: [60, 68],
  subterranean_gate: [58, 69],
  lighthouse: [66, 66],
  buoy: [38, 63],
  water_wheel: [49, 68],
  arena: [76, 82],
  school_of_war: [82, 69],
  mercenary_camp: [82, 65],
  observatory: [74, 74],
  redwood_observatory: [44, 95],
  marletto_tower: [42, 89],
  cartographer: [58, 78],
  stables: [70, 69],
  star_axis: [68, 73],
  learning_stone: [56, 70],
  school_of_magic: [58, 76],
  library_of_enlightenment: [64, 73],
  temple: [64, 71],
  mystical_garden: [70, 68],
  garden_of_revelation: [70, 68],
  fountain_of_fortune: [62, 63],
  idol_of_fortune: [46, 71],
  magic_well: [48, 73],
  obelisk: [38, 71],
  warrior_tomb: [62, 67],
  cursed_altar: [68, 69],
  spell_shrine_1: [62, 68],
  spell_shrine_2: [62, 71],
  spell_shrine_3: [68, 67],
  tree_of_knowledge: [64, 72],
};

export function getObjectMetrics(object: MapObjectData) {
  if (object.type === "hero" || object.type === "boat") {
    const sheet = object.type === "boat" || object.onWater ? getBoatSpritesheet(object.faction) : getHeroSpritesheet(object.faction);
    if (sheet) return object.inTown
      ? { width: sheet.townDisplayWidth, height: sheet.townDisplayHeight, offsetY: TOWN_HERO_OFFSET_Y }
      : { width: sheet.displayWidth, height: sheet.displayHeight, offsetY: object.onWater ? BOAT_OFFSET_Y : HERO_OFFSET_Y };
    return object.inTown
      ? { width: 30, height: 30, offsetY: TOWN_HERO_OFFSET_Y }
      : { width: 44, height: 44, offsetY: HERO_OFFSET_Y };
  }
  if (object.type === "town") return { width: 146, height: 110, offsetY: TOWN_OFFSET_Y };
  if (object.type === "building") return { width: RESOURCE_BUILDING_DISPLAY_SIZE, height: RESOURCE_BUILDING_DISPLAY_SIZE, offsetY: RESOURCE_BUILDING_OFFSET_Y };
  if (object.type === "gate") return { width: GATE_DISPLAY_WIDTH, height: GATE_DISPLAY_HEIGHT, offsetY: GATE_OFFSET_Y };
  if (object.type === "adventure_building") {
    if (object.buildingType === "stargate") return { width: 56, height: 56, offsetY: ADVENTURE_BUILDING_OFFSET_Y };
    if (object.buildingType === "external_dwelling") return { width: 66, height: 66, offsetY: ADVENTURE_BUILDING_OFFSET_Y + 3 };
    if (isCreatureBankType(object.buildingType)) {
      return { width: 66, height: 66, offsetY: ADVENTURE_BUILDING_OFFSET_Y + 3 };
    }
    // Large enough to see their life, in the proportions of the painting.
    const size = ADVENTURE_BUILDING_SIZES[object.buildingType ?? ""];
    if (size) return { width: size[0], height: size[1], offsetY: ADVENTURE_BUILDING_OFFSET_Y + 3 };
    return { width: 50, height: 50, offsetY: ADVENTURE_BUILDING_OFFSET_Y };
  }
  if (object.type === "combat") return { width: 48, height: 48, offsetY: MAP_OBJECT_FOOT_OFFSET_Y };
  return null;
}

export function getObjectHitboxScale(object: MapObjectData) {
  if (object.type === "town") return { width: 0.62, height: 0.58 };
  if (object.type === "hero" || object.type === "boat") return object.inTown
    ? { width: 0.72, height: 0.88 }
    : { width: 0.64, height: 0.82 };
  if (object.type === "building") return { width: 0.72, height: 0.74 };
  if (object.type === "adventure_building") return { width: 0.72, height: 0.72 };
  if (object.type === "combat") return { width: 0.78, height: 0.78 };
  return { width: 0.8, height: 0.8 };
}

export function getHeroTravelMetrics(object: MapObjectData) {
  return getObjectMetrics({ ...object, inTown: false }) ?? getObjectMetrics(object)!;
}

export function getHeroBannerMetrics(object: MapObjectData) {
  if (object.inTown) return { xOffset: 7, baseOffsetY: 10, poleHeight: 27, width: 7, height: 5 };
  return { xOffset: 10, baseOffsetY: 8, poleHeight: 42, width: 9, height: 6 };
}

export function getGateBannerPlacement(textureKey: string) {
  return textureKey === MAP_SPRITES.gates.E_W
    ? { xRatio: 0.54, yRatio: 0.34 }
    : { xRatio: 0.46, yRatio: 0.34 };
}
