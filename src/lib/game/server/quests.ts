import type { SupabaseAdmin } from "@/lib/supabase/game-db";
import { addVisit } from "@/lib/game/adventure-buildings";
import { normalizeArtifactBag } from "@/lib/game/artifacts";
import {
  createQuest,
  isQuestGoalMet,
  pickQuestArtifact,
  questNeedsConfirmation,
  readQuestLogs,
  type Quest,
  type QuestProgress,
} from "@/lib/game/quests";
import type { GameMap, Resources } from "@/lib/game/types";
import { applyHeroExperienceGain } from "./level-up";

export type SeerHutVisit =
  | { status: "new" | "active" | "confirm"; quest: Quest; heroArtifacts: unknown }
  | { status: "done"; quest: Quest };

/**
 * One visit to a Seer's Hut, for humans and AI alike: hands out the quest, or
 * pays the reward when its goal is met. `confirmed` allows the exchanges that
 * cost resources or an artifact.
 */
export async function visitSeerHut(params: {
  supabase: SupabaseAdmin;
  gameId: string;
  map: GameMap;
  playerId: string;
  heroId: string;
  hut: { id: string; x: number; y: number; mapLevel: string };
  confirmed: boolean;
}): Promise<SeerHutVisit> {
  const { supabase, gameId, map, playerId, heroId, hut, confirmed } = params;
  const mapState = await readMapState(supabase, gameId);
  const progress = await loadProgress(supabase, gameId, mapState, playerId, heroId);
  const known = readQuestLogs(mapState)[playerId]?.[hut.id];
  const quest = known ?? createQuest({ gameId, playerId, buildingId: hut.id, x: hut.x, y: hut.y, mapLevel: hut.mapLevel, map, progress });
  if (quest.done) return { status: "done", quest };

  const met = isQuestGoalMet(quest.goal, progress);
  if (!met || (questNeedsConfirmation(quest) && !confirmed)) {
    if (!known) await saveQuest(supabase, gameId, mapState, playerId, quest);
    return { status: met ? "confirm" : known ? "active" : "new", quest, heroArtifacts: progress.heroArtifacts };
  }

  // Close the quest before paying, so a double click cannot pay twice.
  const done = { ...quest, done: true };
  await saveQuest(supabase, gameId, {
    ...mapState,
    playerAdventureVisits: addVisit(mapState.playerAdventureVisits as Record<string, string[]> | undefined, playerId, hut.id),
  }, playerId, done);
  await exchange(supabase, gameId, playerId, heroId, done, progress);
  return { status: "done", quest: done };
}

async function exchange(supabase: SupabaseAdmin, gameId: string, playerId: string, heroId: string, quest: Quest, progress: QuestProgress) {
  const { goal, reward } = quest;
  const resources: Partial<Resources> = {};
  if (goal.kind === "resources") resources[goal.resource] = Number(progress.resources[goal.resource] ?? 0) - goal.amount;
  if (reward.kind === "gold") resources.gold = Number(progress.resources.gold ?? 0) + reward.amount;
  if (Object.keys(resources).length > 0) await check(supabase.from("game_players").update(resources).eq("id", playerId));

  if (goal.kind === "artifact" || reward.kind === "artifact") {
    const bag = normalizeArtifactBag(progress.heroArtifacts);
    const inventory = [...bag.inventory];
    if (goal.kind === "artifact") {
      const given = pickQuestArtifact(progress.heroArtifacts);
      if (given) inventory.splice(inventory.indexOf(given), 1);
    }
    if (reward.kind === "artifact") inventory.push(reward.artifactId);
    await check(supabase.from("heroes").update({ artifacts: { ...bag, inventory } }).eq("id", heroId));
  }

  if (reward.kind === "experience") {
    const { data: hero } = await supabase.from("heroes").select("experience").eq("id", heroId).single();
    await applyHeroExperienceGain(supabase, gameId, heroId, Number(hero?.experience ?? 0) + reward.amount);
  }
}

async function check(query: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await query;
  if (error) throw new Error(error.message);
}

async function readMapState(supabase: SupabaseAdmin, gameId: string) {
  const { data, error } = await supabase.from("games").select("map_state").eq("id", gameId).single();
  if (error) throw new Error(error.message);
  return (data.map_state as Record<string, unknown> | null) ?? {};
}

async function saveQuest(supabase: SupabaseAdmin, gameId: string, mapState: Record<string, unknown>, playerId: string, quest: Quest) {
  const logs = readQuestLogs(mapState);
  await check(supabase.from("games").update({
    map_state: { ...mapState, quests: { ...logs, [playerId]: { ...logs[playerId], [quest.buildingId]: quest } } },
  }).eq("id", gameId));
}

async function loadProgress(
  supabase: SupabaseAdmin,
  gameId: string,
  mapState: Record<string, unknown>,
  playerId: string,
  heroId: string,
): Promise<QuestProgress> {
  const [player, hero, mines, armies] = await Promise.all([
    supabase.from("game_players").select("gold,wood,ore,mercury,crystals,gems,sulfur").eq("id", playerId).single(),
    supabase.from("heroes").select("level,artifacts").eq("id", heroId).single(),
    supabase.from("resource_buildings").select("id", { count: "exact", head: true }).eq("game_player_id", playerId),
    supabase.from("neutral_armies").select("id").eq("game_id", gameId).neq("status", "ACTIVE"),
  ]);
  const error = player.error ?? hero.error ?? mines.error ?? armies.error;
  if (error) throw new Error(error.message);
  return {
    heroLevel: Number(hero.data?.level ?? 1),
    heroArtifacts: hero.data?.artifacts,
    resources: player.data as Partial<Resources>,
    mineCount: mines.count ?? 0,
    defeatedMonsterIds: new Set([
      ...((mapState.killed as string[] | undefined) ?? []),
      ...(armies.data ?? []).map((army) => String(army.id)),
    ]),
  };
}
