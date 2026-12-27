import { normalizeMapLevel } from "@/lib/game/map-levels";
import type { AiGame } from "./types";

// Largest sight a human can have around a hero or a town (base 5, Expert scouting
// with its specialty +3, town watchtowers), plus the hero sprite's own margin.
const HUMAN_SIGHT_RADIUS = 9;

type Point = { x: number; y: number };

/**
 * Whether a human could see something happen on one of these tiles. The AI only
 * slows down for what a player can watch; everything else is played at full speed.
 */
export function isWatchedByHuman(game: AiGame, mapLevel: string | null | undefined, points: Point[]): boolean {
  const level = normalizeMapLevel(mapLevel);
  return game.players.some((player) =>
    !player.isAi && !player.aiName && player.isAlive &&
    [...(player.heroes ?? []), ...(player.towns ?? [])].some((viewer) =>
      normalizeMapLevel(viewer.mapLevel) === level &&
      points.some((point) => Math.max(Math.abs(point.x - viewer.x), Math.abs(point.y - viewer.y)) <= HUMAN_SIGHT_RADIUS),
    ),
  );
}
