import type { SupabaseAdmin } from "@/lib/supabase/game-db";
import { normalizeArtifactBag } from "@/lib/game/artifacts";
import { getGameCampaignMission, isMissionUnlocked, type CampaignBonus } from "@/lib/game/campaign";
import type { Resources } from "@/lib/game/types";

export interface CompletedMission {
  missionId: string;
  bestTurn: number;
}

export async function getCompletedMissions(supabase: SupabaseAdmin, userId: string): Promise<CompletedMission[]> {
  const { data, error } = await supabase.from("campaign_progress").select("mission_id,best_turn").eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).map((row) => ({ missionId: String(row.mission_id), bestTurn: Number(row.best_turn) }));
}

export function isCampaignMissionUnlocked(missionId: string, completed: CompletedMission[]) {
  return isMissionUnlocked(missionId, new Set(completed.map((mission) => mission.missionId)));
}

/** Remember a won mission, keeping the fastest victory. Does nothing for other games. */
export async function recordCampaignVictory(
  supabase: SupabaseAdmin,
  gameConfig: unknown,
  winnerUserId: string | null | undefined,
  turnNumber: number,
) {
  const mission = getGameCampaignMission(gameConfig);
  if (!mission || !winnerUserId) return;
  const previous = (await getCompletedMissions(supabase, winnerUserId)).find((item) => item.missionId === mission.id);
  if (previous && previous.bestTurn <= turnNumber) return;
  const { error } = await supabase
    .from("campaign_progress")
    .upsert({ user_id: winnerUserId, mission_id: mission.id, best_turn: turnNumber }, { onConflict: "user_id,mission_id" });
  if (error) throw error;
}

/** Give the chosen starting bonus to a freshly created player and their first hero. */
export async function applyCampaignBonus(supabase: SupabaseAdmin, playerId: string, bonus: CampaignBonus) {
  if (bonus.kind === "resources") {
    const { data: player, error } = await supabase
      .from("game_players")
      .select("gold,wood,ore,mercury,crystals,gems,sulfur")
      .eq("id", playerId)
      .single();
    if (error) throw error;
    const owned = player as unknown as Resources;
    const next = Object.fromEntries(
      Object.entries(bonus.resources).map(([key, amount]) => [key, Number(owned[key as keyof Resources] ?? 0) + Number(amount)]),
    );
    const update = await supabase.from("game_players").update(next).eq("id", playerId);
    if (update.error) throw update.error;
    return;
  }

  const { data: hero, error } = await supabase
    .from("heroes")
    .select("id,artifacts,armies(id,position,count,health,max_health)")
    .eq("game_player_id", playerId)
    .limit(1)
    .single();
  if (error) throw error;

  if (bonus.kind === "artifact") {
    const bag = normalizeArtifactBag(hero.artifacts);
    const update = await supabase
      .from("heroes")
      .update({ artifacts: { ...bag, inventory: [...bag.inventory, bonus.artifactId] } })
      .eq("id", hero.id);
    if (update.error) throw update.error;
    return;
  }

  const stacks = hero.armies as Array<{ id: string; position: number; count: number; health: number; max_health: number }>;
  const stack = stacks.find((item) => Number(item.position) === bonus.tier - 1);
  if (!stack) return;
  const update = await supabase
    .from("armies")
    .update({ count: stack.count + bonus.count, health: stack.health + bonus.count * stack.max_health })
    .eq("id", stack.id);
  if (update.error) throw update.error;
}
