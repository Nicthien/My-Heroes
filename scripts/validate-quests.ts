// Validates quests, artifact sets and the campaign missions with their fixed maps.
// Run: npm run validate:quests
import assert from "node:assert/strict";
import { ARTIFACT_SETS } from "../src/lib/game/artifact-sets";
import { getArtifact, getArtifactSetPieces, getEffectiveHeroStats, getHeroArtifactSets } from "../src/lib/game/artifacts";
import { CAMPAIGN_MISSIONS, campaignGameSettings, isMissionUnlocked } from "../src/lib/game/campaign";
import { FACTION_UNITS } from "../src/lib/game/economy";
import { generateMap } from "../src/lib/game/engine";
import { isPlayableFaction } from "../src/lib/game/playable-factions";
import {
  createQuest,
  describeQuestGoal,
  describeQuestReward,
  isQuestGoalMet,
  pickQuestArtifact,
  type QuestProgress,
} from "../src/lib/game/quests";

const zeroStats = { attack: 0, defense: 0, spellPower: 0, knowledge: 0, morale: 0, luck: 0 };

function wear(ids: string[]) {
  const equipment: Record<string, string> = {};
  for (const id of ids) {
    const slot = getArtifact(id)!.slots.find((item) => !equipment[item]);
    assert.ok(slot, `${id} has no free slot`);
    equipment[slot] = id;
  }
  return { stats: { ...zeroStats }, artifacts: { inventory: [], equipment } };
}

// --- Artifact sets -----------------------------------------------------------
for (const set of ARTIFACT_SETS) {
  const pieces = getArtifactSetPieces(set.id);
  assert.equal(set.tiers.at(-1)!.pieces, pieces.length, `${set.id}: the last tier is the full set`);
  let previous = 0;
  for (let count = 1; count <= pieces.length; count += 1) {
    const worn = pieces.slice(0, count);
    const hero = wear(worn.map((piece) => piece.id));
    const sum = (key: "attack" | "defense" | "morale") =>
      worn.reduce((total, piece) => total + (piece.bonus[key] ?? 0), 0)
      + set.tiers.filter((tier) => count >= tier.pieces).reduce((total, tier) => total + (tier.bonus[key] ?? 0), 0);
    const stats = getEffectiveHeroStats(hero as never);
    assert.equal(stats.attack, Math.max(0, sum("attack")), `${set.id} x${count} attack`);
    assert.equal(stats.defense, Math.max(0, sum("defense")), `${set.id} x${count} defense`);
    assert.equal(stats.morale, sum("morale"), `${set.id} x${count} morale`);
    assert.equal(getHeroArtifactSets(hero)[0].worn, count);
    const reached = set.tiers.filter((tier) => count >= tier.pieces).length;
    assert.ok(reached >= previous);
    previous = reached;
  }
}
// The same ring on both hands is still one piece.
assert.equal(getHeroArtifactSets(wear(["quiet_eye_dragon", "quiet_eye_dragon"]))[0].worn, 1);
assert.deepEqual(getHeroArtifactSets({}), []);
console.log(`sets: ${ARTIFACT_SETS.length} checked`);

// --- Quests ------------------------------------------------------------------
const progress = (change: Partial<QuestProgress> = {}): QuestProgress => ({
  heroLevel: 1,
  resources: { gold: 0, wood: 0, ore: 0, mercury: 0, crystals: 0, gems: 0, sulfur: 0 },
  heroArtifacts: { inventory: [], equipment: {} },
  mineCount: 1,
  defeatedMonsterIds: new Set(),
  ...change,
});

const questMap = generateMap({ width: 36, height: 36, seed: "QUETES", templateId: "duel", playerCount: 2 });
const kinds = new Map<string, number>();
for (let index = 0; index < 300; index += 1) {
  const params = { gameId: `game-${index}`, playerId: "p1", buildingId: "hut", x: 10, y: 10, mapLevel: "surface", map: questMap, progress: progress() };
  const quest = createQuest(params);
  assert.deepEqual(createQuest(params), quest, "a quest is stable");
  assert.equal(isQuestGoalMet(quest.goal, progress()), false, `a new quest is never already done: ${JSON.stringify(quest.goal)}`);
  const goal = quest.goal;
  kinds.set(goal.kind, (kinds.get(goal.kind) ?? 0) + 1);
  const solved = goal.kind === "level" ? { heroLevel: goal.level }
    : goal.kind === "resources" ? { resources: { [goal.resource]: goal.amount } }
    : goal.kind === "artifact" ? { heroArtifacts: { inventory: ["clover_fortune"], equipment: {} } }
    : goal.kind === "monster" ? { defeatedMonsterIds: new Set([goal.monsterId]) }
    : { mineCount: goal.count };
  assert.equal(isQuestGoalMet(goal, progress(solved)), true, `can be solved: ${JSON.stringify(goal)}`);
  if (goal.kind === "monster") {
    assert.equal(questMap.tiles[goal.y][goal.x].object?.id, goal.monsterId, "the target is where the journal says");
  }
  if (quest.reward.kind === "artifact") assert.ok(getArtifact(quest.reward.artifactId));
  for (const locale of ["fr", "en"] as const) {
    for (const text of [describeQuestGoal(goal, locale), describeQuestReward(quest.reward, locale)]) {
      assert.ok(text && !text.includes("undefined"), text);
    }
  }
}
assert.equal(kinds.size, 5, `every kind of quest appears: ${[...kinds.keys()]}`);
// The least precious carried artifact goes; worn ones and the Grail never do.
assert.equal(pickQuestArtifact({ inventory: ["armor_wonder", "clover_fortune", "grail"], equipment: {} }), "clover_fortune");
assert.equal(pickQuestArtifact({ inventory: ["grail"], equipment: { misc1: "clover_fortune" } }), null);
console.log(`quests: ${[...kinds].map(([kind, count]) => `${kind} ${count}`).join(", ")}`);

// --- Campaign ----------------------------------------------------------------
const sizes = { S: 36, M: 72 };
assert.equal(new Set(CAMPAIGN_MISSIONS.map((mission) => mission.id)).size, CAMPAIGN_MISSIONS.length);
CAMPAIGN_MISSIONS.forEach((mission, index) => {
  const before = new Set(CAMPAIGN_MISSIONS.slice(0, index).map((item) => item.id));
  assert.equal(isMissionUnlocked(mission.id, before), true);
  assert.equal(isMissionUnlocked(mission.id, new Set()), index === 0);

  assert.equal(new Set(mission.bonuses.map((bonus) => bonus.id)).size, 3);
  for (const bonus of mission.bonuses) {
    if (bonus.kind === "artifact") assert.ok(getArtifact(bonus.artifactId)?.slots.length, bonus.artifactId);
    if (bonus.kind === "troops") assert.ok(FACTION_UNITS[mission.faction][bonus.tier - 1]);
  }
  for (const faction of [mission.faction, ...mission.enemies.map((enemy) => enemy.faction)]) assert.ok(isPlayableFaction(faction));

  const settings = campaignGameSettings(mission);
  const map = generateMap({
    width: sizes[mission.mapSize],
    height: sizes[mission.mapSize],
    seed: settings.seed,
    templateId: settings.templateId,
    playerCount: settings.maxPlayers,
    undergroundEnabled: settings.undergroundEnabled,
  });
  assert.equal(map.templateId, mission.templateId, `${mission.id}: the template accepts ${settings.maxPlayers} players`);
  const objects = map.tiles.flat().flatMap((tile) => (tile.object ? [tile.object] : []));
  const neutralTowns = objects.filter((object) => object.type === "town" && object.id.startsWith("neutral-town-")).length;
  const huts = objects.filter((object) => object.subtype === "seer_hut").length;
  if (mission.victory.type === "CAPTURE_TOWN") assert.ok(neutralTowns > 0, `${mission.id}: a town to capture`);
  assert.ok(huts >= 1, `${mission.id}: at least one quest`);
  console.log(`mission ${index + 1} (${mission.id}): ${neutralTowns} neutral towns, ${huts} seer huts`);
});

console.log("Quest, set and campaign validation passed.");
