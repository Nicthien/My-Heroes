"use client";

import type { CSSProperties } from "react";
import { UnitType } from "@/lib/game/types";

/** What a stack is doing: each action is a row of its painted sheet. */
export type UnitPose = "idle" | "walk" | "attack" | "shoot" | "hurt" | "fall";

/**
 * Every faction creature has real drawn movements; the others keep their still
 * image. Every sheet has six frames per row and
 * three rows (walk, attack, fall); a frame is the still sprite's box with 30 %
 * more room on each side, so that a raised blade is never cut.
 */
const STILL_UNITS: ReadonlySet<string> = new Set([
  // Neutral creatures
  UnitType.PEASANT, UnitType.HALFLING, UnitType.BOAR, UnitType.ROGUE, UnitType.LEPRECHAUN, UnitType.MUMMY,
  UnitType.NOMAD, UnitType.SHARPSHOOTER, UnitType.SATYR, UnitType.STEEL_GOLEM, UnitType.TROLL, UnitType.GOLD_GOLEM,
  UnitType.FANGARM, UnitType.DIAMOND_GOLEM, UnitType.ENCHANTER, UnitType.FAERIE_DRAGON, UnitType.RUST_DRAGON,
  UnitType.CRYSTAL_DRAGON, UnitType.AZURE_DRAGON,
  // War machines and the king
  UnitType.BALLISTA, UnitType.FIRST_AID_TENT, UnitType.AMMO_CART, UnitType.CATAPULT, UnitType.KING,
]);
const ANIMATED_UNITS: ReadonlySet<string> = new Set(Object.values(UnitType).filter((type) => !STILL_UNITS.has(type)));

const POSE_ROWS: Record<UnitPose, number> = { idle: 1, walk: 0, attack: 1, shoot: 1, hurt: 2, fall: 2 };

export function getAnimatedUnitSheet(unitType: string | undefined) {
  return unitType && ANIMATED_UNITS.has(unitType) ? `/assets/sprites/units/animated/${unitType}.webp` : undefined;
}

export function AnimatedUnitSprite({ sheet, pose }: { sheet: string; pose: UnitPose }) {
  return (
    <span
      className={`combat-sheet combat-sheet-${pose}`}
      data-pose={pose}
      style={{ backgroundImage: `url(${sheet})`, "--sheet-row": `${POSE_ROWS[pose] * 50}%` } as CSSProperties}
      aria-hidden="true"
    />
  );
}
