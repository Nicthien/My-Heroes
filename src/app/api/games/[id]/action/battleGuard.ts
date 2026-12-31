import { isHeroInActiveCombat } from "@/lib/game/combat/active-heroes";
import { isTownGarrisonInCombat } from "@/lib/game/server/town-siege";
import type { MinimalPlayer } from "./types";

/**
 * Actions that change an army or a garrison. A battle keeps its own copy of the
 * troops and writes it back at the end: moving them meanwhile duplicates units.
 */
const TROOP_ACTIONS = new Set([
  "BUY_WAR_MACHINE",
  "CASTLE_GATE_TRANSFER",
  "RECRUIT_UNIT",
  "SELL_CREATURES",
  "TRANSFER_GARRISON_TO_HERO",
  "TRANSFER_GATE_GARRISON_TO_HERO",
  "TRANSFER_HERO_TO_GARRISON",
  "TRANSFER_HERO_TO_GATE_GARRISON",
  "TRANSFER_HERO_TO_HERO",
  "UPGRADE_TROOPS",
]);

type CombatList = Parameters<typeof isHeroInActiveCombat>[0];

export function findBattleConflict(
  combats: unknown,
  gamePlayer: MinimalPlayer,
  action: Record<string, unknown>,
): "hero" | "garrison" | null {
  if (typeof action.type !== "string" || !TROOP_ACTIONS.has(action.type)) return null;

  const heroIds = [action.heroId, action.fromHeroId, action.toHeroId].filter((id): id is string => typeof id === "string");
  if (heroIds.some((id) => isHeroInActiveCombat(combats as CombatList, id))) return "hero";

  const townIds = [action.townId, action.fromTownId, action.toTownId];
  const besieged = gamePlayer.towns.some((town) =>
    townIds.includes(town.id) && isTownGarrisonInCombat(combats, town, gamePlayer.id)
  );
  if (besieged) return "garrison";

  const gateFights = action.gateId
    ? ((combats ?? []) as Array<{ status?: unknown; gateId?: unknown }>).some((combat) => combat.status === "ACTIVE" && combat.gateId === action.gateId)
    : false;
  return gateFights ? "garrison" : null;
}
