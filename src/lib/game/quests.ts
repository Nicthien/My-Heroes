import { ARTIFACT_POOLS, getArtifact, normalizeArtifactBag, type ArtifactClass } from "./artifacts";
import { resourceLabel, UNIT_RULES } from "./economy";
import { makeRng } from "./engine/rng";
import { mapLevels, normalizeMapLevel } from "./map-levels";
import { localizedLabelFromId } from "@/lib/i18n/gameLabels";
import type { Locale } from "@/lib/i18n/types";
import type { GameMap, Resources, UnitType } from "./types";

/**
 * Quests handed out by the Seer's Hut. The first visit stores the quest in
 * `map_state.quests[playerId][buildingId]`; coming back once the goal is met
 * pays the reward, once per player.
 */
export type QuestResource = Exclude<keyof Resources, "gold">;

export type QuestGoal =
  | { kind: "level"; level: number }
  | { kind: "resources"; resource: QuestResource; amount: number }
  | { kind: "artifact" }
  | { kind: "monster"; monsterId: string; unitType?: string; x: number; y: number; mapLevel: string }
  | { kind: "mines"; count: number };

export type QuestReward =
  | { kind: "experience"; amount: number }
  | { kind: "gold"; amount: number }
  | { kind: "artifact"; artifactId: string };

export interface Quest {
  buildingId: string;
  x: number;
  y: number;
  mapLevel: string;
  goal: QuestGoal;
  reward: QuestReward;
  done: boolean;
}

export type QuestLog = Record<string, Quest>;
export type QuestLogs = Record<string, QuestLog>;

export function readQuestLogs(mapState: unknown): QuestLogs {
  return ((mapState as { quests?: QuestLogs } | null | undefined)?.quests) ?? {};
}

/** Goals that cost the player something need an explicit yes before the exchange. */
export function questNeedsConfirmation(quest: Quest) {
  return quest.goal.kind === "resources" || quest.goal.kind === "artifact";
}

export interface QuestProgress {
  heroLevel: number;
  resources: Partial<Resources>;
  heroArtifacts: unknown;
  mineCount: number;
  defeatedMonsterIds: ReadonlySet<string>;
}

const MONSTER_CANDIDATES = 5;
const MONSTER_MAX_POWER = 6000;
const CLASS_ORDER: readonly ArtifactClass[] = ["treasure", "minor", "major", "relic"];
const RARE_RESOURCES: readonly QuestResource[] = ["mercury", "crystals", "gems", "sulfur"];

export function createQuest(params: {
  gameId: string;
  playerId: string;
  buildingId: string;
  x: number;
  y: number;
  mapLevel: string;
  map: GameMap;
  progress: QuestProgress;
}): Quest {
  const { gameId, playerId, buildingId, x, y, map, progress } = params;
  const mapLevel = normalizeMapLevel(params.mapLevel);
  const rng = makeRng(`${gameId}:${buildingId}:${playerId}:quest`);
  const int = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

  const candidates: QuestGoal[] = [
    { kind: "level", level: Math.max(int(4, 6), progress.heroLevel + 2) },
    rng() < 0.5
      ? { kind: "resources", resource: rng() < 0.5 ? "wood" : "ore", amount: int(12, 20) }
      : { kind: "resources", resource: RARE_RESOURCES[int(0, RARE_RESOURCES.length - 1)], amount: int(6, 10) },
    { kind: "artifact" },
  ];
  const monster = pickMonster(map, { x, y, mapLevel }, progress.defeatedMonsterIds, rng);
  if (monster) candidates.push(monster);
  const mineGoal = Math.max(3, progress.mineCount + 2);
  if (mineGoal <= countMines(map)) candidates.push({ kind: "mines", count: mineGoal });

  const goal = candidates[int(0, candidates.length - 1)];
  return { buildingId, x, y, mapLevel, goal, reward: pickReward(goal, rng, int), done: false };
}

function pickReward(goal: QuestGoal, rng: () => number, int: (min: number, max: number) => number): QuestReward {
  const hard = goal.kind === "monster" || goal.kind === "mines" || goal.kind === "artifact";
  const roll = rng();
  if (roll < 0.35) return { kind: "experience", amount: hard ? 2500 : 1500 };
  if (roll < 0.65) return { kind: "gold", amount: hard ? 4000 : 2500 };
  const pool = ARTIFACT_POOLS[hard ? "minor" : "treasure"];
  return { kind: "artifact", artifactId: pool[int(0, pool.length - 1)] };
}

function pickMonster(
  map: GameMap,
  from: { x: number; y: number; mapLevel: string },
  defeated: ReadonlySet<string>,
  rng: () => number,
): QuestGoal | null {
  const layer = mapLevels(map).find((item) => item.id === from.mapLevel);
  if (!layer) return null;
  const monsters = layer.tiles
    .flat()
    .filter(({ object }) => object?.type === "monster" && !defeated.has(object.id) && Number(object.guardianPower ?? 0) <= MONSTER_MAX_POWER)
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
    .slice(0, MONSTER_CANDIDATES);
  const tile = monsters[Math.floor(rng() * monsters.length)];
  if (!tile?.object) return null;
  return { kind: "monster", monsterId: tile.object.id, unitType: tile.object.subtype, x: tile.x, y: tile.y, mapLevel: from.mapLevel };
}

function countMines(map: GameMap) {
  return mapLevels(map).reduce((sum, layer) => sum + layer.tiles.flat().filter((tile) => tile.object?.type === "building").length, 0);
}

/** The carried (never the worn) artifact a hero would hand over: the least precious one. */
export function pickQuestArtifact(heroArtifacts: unknown): string | null {
  const rank = (id: string) => {
    const artifact = getArtifact(id);
    return artifact ? CLASS_ORDER.indexOf(artifact.class) * 1_000_000 + artifact.cost : Infinity;
  };
  return normalizeArtifactBag(heroArtifacts).inventory
    // No slot means the Grail, which is far too precious to be traded.
    .filter((id) => (getArtifact(id)?.slots.length ?? 0) > 0)
    .sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

export function isQuestGoalMet(goal: QuestGoal, progress: QuestProgress): boolean {
  switch (goal.kind) {
    case "level":
      return progress.heroLevel >= goal.level;
    case "resources":
      return Number(progress.resources[goal.resource] ?? 0) >= goal.amount;
    case "artifact":
      return pickQuestArtifact(progress.heroArtifacts) !== null;
    case "monster":
      return progress.defeatedMonsterIds.has(goal.monsterId);
    case "mines":
      return progress.mineCount >= goal.count;
  }
}

export function describeQuestGoal(goal: QuestGoal, locale: Locale = "fr"): string {
  const en = locale === "en";
  switch (goal.kind) {
    case "level":
      return en ? `Return with a hero of level ${goal.level}.` : `Revenez avec un héros de niveau ${goal.level}.`;
    case "resources": {
      const name = resourceLabel(goal.resource, locale);
      return en ? `Bring ${goal.amount} ${name}.` : `Apportez ${goal.amount} ${name}.`;
    }
    case "artifact":
      return en
        ? "Bring an artifact of your choice, carried in the hero's bag."
        : "Apportez un artefact au choix, porté dans le sac du héros.";
    case "monster": {
      const rule = goal.unitType ? UNIT_RULES[goal.unitType as UnitType] : undefined;
      if (!rule || !goal.unitType) return en ? "Clear out the marked monsters." : "Éliminez les monstres indiqués.";
      const label = localizedLabelFromId(goal.unitType, rule.label, locale);
      return en ? `Clear out the marked monsters (${label}).` : `Éliminez les monstres indiqués (${label}).`;
    }
    case "mines":
      return en ? `Own ${goal.count} mines at the same time.` : `Possédez ${goal.count} mines en même temps.`;
  }
}

export function describeQuestReward(reward: QuestReward, locale: Locale = "fr"): string {
  const en = locale === "en";
  if (reward.kind === "experience") return en ? `${reward.amount} experience` : `${reward.amount} points d'expérience`;
  if (reward.kind === "gold") return en ? `${reward.amount} gold` : `${reward.amount} pièces d'or`;
  const artifact = getArtifact(reward.artifactId);
  return (en ? artifact?.originalName : artifact?.name) ?? reward.artifactId;
}

export function describeQuestHandover(quest: Quest, heroArtifacts: unknown, locale: Locale = "fr"): string {
  const en = locale === "en";
  if (quest.goal.kind === "resources") {
    const name = resourceLabel(quest.goal.resource, locale);
    return en ? `Hand over ${quest.goal.amount} ${name}` : `Donner ${quest.goal.amount} ${name}`;
  }
  const artifact = getArtifact(pickQuestArtifact(heroArtifacts));
  const name = en ? artifact?.originalName : artifact?.name;
  return en ? `Hand over: ${name ?? "artifact"}` : `Donner : ${name ?? "artefact"}`;
}
