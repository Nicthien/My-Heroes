// Weekly events. The event of a week is a pure function of the game id and the week
// number, so the server and every client agree without storing anything.
import { getCreatureEntry } from "./creature-catalog";
import { makeRng } from "./engine/rng";
import type { Resources } from "./types";

export type WeekEventId =
  | "calm"
  | "abundance"
  | "plague"
  | "militia"
  | "legends"
  | "gold"
  | "miners"
  | "winds"
  | "arcana";

const EVENT_WEIGHTS: Array<[WeekEventId, number]> = [
  ["calm", 2],
  ["abundance", 1],
  ["plague", 1],
  ["militia", 1],
  ["legends", 1],
  ["gold", 1],
  ["miners", 1],
  ["winds", 1],
  ["arcana", 1],
];

export const WEEK_EVENT_IDS = EVENT_WEIGHTS.map(([id]) => id);

export function getWeekNumber(dayNumber: number): number {
  return Math.floor((Math.max(1, dayNumber) - 1) / 7) + 1;
}

/** Event of the week containing `dayNumber`. The first week is always calm. */
export function getWeekEvent(gameId: string, dayNumber: number): WeekEventId {
  const week = getWeekNumber(dayNumber);
  if (week <= 1) return "calm";
  const total = EVENT_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = makeRng(`${gameId}:week-event:${week}`)() * total;
  for (const [id, weight] of EVENT_WEIGHTS) {
    roll -= weight;
    if (roll < 0) return id;
  }
  return "calm";
}

/** Weekly growth of one creature in a town, applied when the week starts. */
export function applyWeekEventToGrowth(event: WeekEventId, unitType: string, amount: number): number {
  if (amount <= 0) return amount;
  const tier = getCreatureEntry(unitType)?.tier ?? 0;
  const factor =
    event === "abundance" ? 1.5
    : event === "plague" ? 0.75
    : event === "militia" && tier >= 1 && tier <= 3 ? 2
    : event === "legends" && tier >= 5 ? 1.5
    : 1;
  return factor === 1 ? amount : Math.max(1, Math.round(amount * factor));
}

/** Miners' week: every mine yields one more of each resource it produces, except gold. */
export function applyWeekEventToMine(event: WeekEventId, production: Partial<Resources>): Partial<Resources> {
  if (event !== "miners") return production;
  return Object.fromEntries(
    Object.entries(production).map(([key, amount]) => [key, key !== "gold" && (amount ?? 0) > 0 ? (amount ?? 0) + 1 : amount]),
  );
}

export function applyWeekEventToGold(event: WeekEventId, gold: number): number {
  return event === "gold" ? Math.floor(gold * 1.25) : gold;
}

export function getWeekEventMovementPercent(event: WeekEventId): number {
  return event === "winds" ? 20 : 0;
}

export function getWeekEventManaRegen(event: WeekEventId): number {
  return event === "arcana" ? 3 : 0;
}
