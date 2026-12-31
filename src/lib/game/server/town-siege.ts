import { getTownCenterLevel } from "@/lib/game/town-buildings";
import { normalizeMapLevel } from "@/lib/game/map-levels";
import { BuildingType, type UnitStack } from "@/lib/game/types";
import type { SupabaseAdmin } from "@/lib/supabase/game-db";
import { recordTownCaptureFromCombat } from "./action-log";
import { applyScoreDelta } from "./score-stats";

type SiegeCombatLike = {
  status?: unknown;
  defenderPlayerId?: unknown;
  defenderHeroId?: unknown;
  neutralArmyId?: unknown;
  gateId?: unknown;
  x?: unknown;
  y?: unknown;
  mapLevel?: unknown;
};

type OwnedTownLike = { x: number; y: number; mapLevel?: unknown; gamePlayerId?: string | null };

/** True while the garrison of a player's town is fighting on a battlefield. */
export function isTownGarrisonInCombat(combats: unknown, town: OwnedTownLike, ownerPlayerId: string): boolean {
  if (!Array.isArray(combats)) return false;
  return (combats as SiegeCombatLike[]).some((combat) =>
    combat.status === "ACTIVE" &&
    combat.defenderPlayerId === ownerPlayerId &&
    !combat.defenderHeroId &&
    !combat.neutralArmyId &&
    !combat.gateId &&
    combat.x === town.x &&
    combat.y === town.y &&
    normalizeMapLevel(combat.mapLevel) === normalizeMapLevel(town.mapLevel)
  );
}

/** Columns to write when a town changes hands. The beaten garrison never joins its new owner. */
export function buildTownCaptureUpdate(
  capturedBuildings: string[],
  newOwnerId: string,
  newOwnerTowns: Array<{ buildings?: string[] | null }>,
): Record<string, unknown> {
  const update: Record<string, unknown> = {
    game_player_id: newOwnerId,
    is_neutral: false,
    neutral_garrison: [],
    garrison: [],
  };
  const hasAnotherCapitol = newOwnerTowns.some((town) => (town.buildings ?? []).includes(BuildingType.CAPITOL));
  if (hasAnotherCapitol && capturedBuildings.includes(BuildingType.CAPITOL)) {
    const demoted = capturedBuildings
      .filter((item) => item !== BuildingType.CAPITOL)
      .concat(capturedBuildings.includes(BuildingType.CITY_HALL) ? [] : [BuildingType.CITY_HALL]);
    update.buildings = demoted;
    update.level = getTownCenterLevel(demoted);
  }
  return update;
}

/** Garrison as it goes on the battlefield: every stack needs an id to find it back afterwards. */
export function getGarrisonCombatStacks(townId: string, garrison: UnitStack[] | null | undefined): UnitStack[] {
  return (garrison ?? [])
    .map((stack, index) => ({ ...stack, id: stack.id || `${townId}-garrison-${index}` }))
    .filter((stack) => Number(stack.count ?? 0) > 0);
}

type CombatOutcomeUnit = Pick<UnitStack, "id" | "count" | "health">;

/** Keeps what is left of a garrison after a battle. Never adds units. */
export function getGarrisonSurvivors(garrison: UnitStack[], after: CombatOutcomeUnit[]): UnitStack[] {
  const afterById = new Map(after.map((unit) => [unit.id, unit]));
  return garrison
    .map((stack) => {
      const unit = afterById.get(stack.id);
      if (!unit) return stack;
      return { ...stack, count: Math.min(stack.count, unit.count), health: Math.min(stack.health, unit.health) };
    })
    .filter((stack) => stack.count > 0)
    .map((stack, position) => ({ ...stack, position }));
}

/**
 * Writes the outcome of a battle against the garrison of a player's town:
 * captured when the attacker wins, losses kept otherwise. Does nothing for any
 * other battle.
 */
export async function persistTownSiegeOutcome(
  supabase: SupabaseAdmin,
  combat: {
    game_id: string;
    attacker_player_id: string;
    defender_player_id?: string | null;
    defender_hero_id?: string | null;
    neutral_army_id?: string | null;
    gate_id?: string | null;
    x: number;
    y: number;
    map_level?: string | null;
  },
  after: CombatOutcomeUnit[],
  attackerWon: boolean,
): Promise<void> {
  if (!combat.defender_player_id || combat.defender_hero_id || combat.neutral_army_id || combat.gate_id) return;
  const { data: town, error } = await supabase
    .from("towns")
    .select("id,buildings,garrison")
    .eq("game_id", combat.game_id)
    .eq("game_player_id", combat.defender_player_id)
    .eq("x", combat.x)
    .eq("y", combat.y)
    .eq("map_level", normalizeMapLevel(combat.map_level))
    .maybeSingle();
  if (error) throw error;
  if (!town) return;

  if (!attackerWon) {
    const garrison = getGarrisonSurvivors(getGarrisonCombatStacks(town.id, town.garrison as UnitStack[]), after);
    const { error: updateError } = await supabase.from("towns").update({ garrison }).eq("id", town.id);
    if (updateError) throw updateError;
    return;
  }

  await captureEnemyTown(supabase, town, combat.attacker_player_id);
  await applyScoreDelta(supabase, combat.attacker_player_id, { townsCaptured: 1 });
  await recordTownCaptureFromCombat(supabase, combat.game_id, combat.attacker_player_id);
}

export async function captureEnemyTown(
  supabase: SupabaseAdmin,
  town: { id: string; buildings?: string[] | null },
  newOwnerId: string,
): Promise<void> {
  const { data: ownTowns } = await supabase.from("towns").select("buildings").eq("game_player_id", newOwnerId);
  const { error } = await supabase
    .from("towns")
    .update(buildTownCaptureUpdate(town.buildings ?? [], newOwnerId, ownTowns ?? []))
    .eq("id", town.id);
  if (error) throw error;
}
