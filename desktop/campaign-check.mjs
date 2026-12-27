// Plays the campaign and the quests through the real local servers.
// Run with tsx, because it reuses the game's own rules.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import campaign from "../src/lib/game/campaign.ts";
import { openCheckApi } from "./check-api.mjs";
import { startStack } from "./stack.mjs";

const { CAMPAIGN_MISSIONS } = campaign;
const dataDir = join(resolve(import.meta.dirname, ".."), ".desktop", "campaign-check-data");
const started = Date.now();
const step = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);

await rm(dataDir, { recursive: true, force: true });
const stack = await startStack({ dataDir });
try {
  const { db, rows, api, must } = await openCheckApi(stack);
  const progress = () => must("/campaign", undefined, "GET");
  const [oath, freeCity, warChest] = CAMPAIGN_MISSIONS;

  assert.deepEqual(await progress(), { completed: [], running: {} });
  assert.equal((await api("/games", { campaignMission: freeCity.id })).status, 403, "the second mission is locked");
  assert.equal((await api("/games", { campaignMission: "nope" })).status, 400);
  step("missions are locked in order");

  // The three kinds of bonus, on the first mission. Its own settings win over the request.
  const seat = async (gameId, isAi) => (await rows(db.from("game_players").select("*,heroes(*,armies(*)),towns(*)").eq("game_id", gameId).eq("is_ai", isAi)))[0];
  const games = {};
  for (const bonus of oath.bonuses) {
    games[bonus.id] = (await must("/games", { campaignMission: oath.id, campaignBonus: bonus.id, faction: "inferno", mapSize: "M" })).id;
  }
  const withTroops = await seat(games.troops, false);
  const withGold = await seat(games.gold, false);
  const withArtifact = await seat(games.artifact, false);
  const pikes = (player) => player.heroes[0].armies.find((stack) => stack.position === 0);
  assert.equal(pikes(withTroops).count, pikes(withGold).count + 20);
  assert.equal(pikes(withTroops).health, pikes(withTroops).count * pikes(withTroops).max_health);
  assert.equal(withGold.gold, withTroops.gold + 5000);
  assert.deepEqual(withArtifact.heroes[0].artifacts.inventory, ["centaurs_axe"]);
  assert.equal(withGold.faction, oath.faction);
  step("starting bonuses");

  // The campaign resumes the newest game of a mission: the last one created above.
  const id = games.artifact;
  await must(`/games/${id}/start`);
  const enemy = await seat(id, true);
  assert.equal(enemy.ai_name, oath.enemies[0].name);
  assert.equal(enemy.faction, oath.enemies[0].faction);
  assert.equal((await progress()).running[oath.id], id);
  const state = await must(`/games/${id}`, undefined, "GET");
  assert.equal(state.gameConfig.campaign.missionId, oath.id);
  step("the mission starts against its own opponent");

  // --- Quests: put the hero next to a hut and give it every kind of goal in turn.
  const me = await seat(id, false);
  const hero = me.heroes[0];
  const huts = state.mapData.tiles.flat().filter((tile) => tile.object?.subtype === "seer_hut");
  assert.ok(huts.length > 0);
  const [hut] = huts;
  await rows(db.from("heroes").update({ x: hut.x, y: hut.y }).eq("id", hero.id).select("id"));
  const visit = async (choice) => (await must(`/games/${id}/action`, { type: "VISIT_ADVENTURE_BUILDING", heroId: hero.id, buildingId: hut.object.id, choice })).interaction;
  const mapState = async () => (await rows(db.from("games").select("map_state").eq("id", id).single())).map_state;
  const setQuest = async (goal, reward) => {
    const current = await mapState();
    const quest = { buildingId: hut.object.id, x: hut.x, y: hut.y, mapLevel: "surface", goal, reward, done: false };
    const visits = { ...current.playerAdventureVisits, [me.id]: [] };
    await rows(db.from("games").update({ map_state: { ...current, playerAdventureVisits: visits, quests: { ...current.quests, [me.id]: { [hut.object.id]: quest } } } }).eq("id", id).select("id"));
  };
  const heroNow = async () => rows(db.from("heroes").select("*").eq("id", hero.id).single());
  const playerNow = async () => rows(db.from("game_players").select("*").eq("id", me.id).single());

  // A hero already carrying what is asked is offered the exchange at once.
  const first = await visit();
  assert.ok(["new", "confirm"].includes(first.questStatus), first.questStatus);
  assert.ok((await mapState()).quests[me.id][hut.object.id]);
  step(`first visit: ${first.message}`);

  await setQuest({ kind: "resources", resource: "wood", amount: 7 }, { kind: "gold", amount: 2500 });
  const rich = await playerNow();
  assert.equal((await visit()).questStatus, "confirm");
  assert.equal((await playerNow()).wood, rich.wood, "nothing is taken without a yes");
  assert.equal((await visit("quest")).questStatus, "done");
  assert.deepEqual([(await playerNow()).wood, (await playerNow()).gold], [rich.wood - 7, rich.gold + 2500]);
  assert.equal((await visit("quest")).alreadyVisited, true);
  assert.equal((await playerNow()).gold, rich.gold + 2500, "a quest pays once");

  await setQuest({ kind: "artifact" }, { kind: "artifact", artifactId: "helm_chaos" });
  await rows(db.from("heroes").update({ artifacts: { inventory: ["clover_fortune"], equipment: { weapon: "centaurs_axe" } } }).eq("id", hero.id).select("id"));
  assert.equal((await visit("quest")).questStatus, "done");
  assert.deepEqual((await heroNow()).artifacts, { inventory: ["helm_chaos"], equipment: { weapon: "centaurs_axe" } });

  await setQuest({ kind: "level", level: 3 }, { kind: "experience", amount: 1500 });
  await rows(db.from("heroes").update({ level: 1, experience: 0, skills: {} }).eq("id", hero.id).select("id"));
  assert.equal((await visit()).questStatus, "active");
  await rows(db.from("heroes").update({ level: 3, experience: 2000 }).eq("id", hero.id).select("id"));
  assert.equal((await visit()).questStatus, "done");
  assert.equal((await heroNow()).experience, 3500);

  const [army] = await rows(db.from("neutral_armies").select("id,x,y").eq("game_id", id).eq("status", "ACTIVE").limit(1));
  await setQuest({ kind: "monster", monsterId: army.id, x: army.x, y: army.y, mapLevel: "surface" }, { kind: "gold", amount: 4000 });
  assert.equal((await visit()).questStatus, "active");
  await rows(db.from("neutral_armies").update({ status: "DEFEATED" }).eq("id", army.id).select("id"));
  assert.equal((await visit()).questStatus, "done");

  await setQuest({ kind: "mines", count: 1 }, { kind: "gold", amount: 4000 });
  assert.equal((await visit()).questStatus, "active");
  const [mine] = await rows(db.from("resource_buildings").select("id").eq("game_id", id).limit(1));
  await rows(db.from("resource_buildings").update({ game_player_id: me.id }).eq("id", mine.id).select("id"));
  assert.equal((await visit()).questStatus, "done");
  step("the five kinds of quest pay their reward, once");

  // Another player's quests must not reach this one.
  const secret = await mapState();
  await rows(db.from("games").update({ map_state: { ...secret, quests: { ...secret.quests, [enemy.id]: secret.quests[me.id] } } }).eq("id", id).select("id"));
  for (const path of [`/games/${id}`, `/games/${id}/sync`]) {
    assert.deepEqual(Object.keys((await must(path, undefined, "GET")).mapState.quests), [me.id], path);
  }
  step("a player only receives their own quests");

  // --- Winning: the enemy loses everything, and the mission is remembered.
  await rows(db.from("heroes").delete().eq("game_player_id", enemy.id).select("id"));
  await rows(db.from("towns").delete().eq("game_player_id", enemy.id).select("id"));
  await must(`/games/${id}/action`, { type: "END_TURN" });
  const [over] = await rows(db.from("games").select("status,winner_id").eq("id", id));
  assert.deepEqual(over, { status: "COMPLETED", winner_id: me.id });
  const won = (await progress()).completed;
  assert.equal(won.length, 1);
  assert.equal(won[0].missionId, oath.id);
  await must(`/games/${id}/leave`);
  assert.deepEqual((await progress()).completed, won, "progress outlives the game");
  step(`mission won on turn ${won[0].bestTurn}, and remembered once the game is gone`);

  const second = await must("/games", { campaignMission: freeCity.id });
  const [row] = await rows(db.from("games").select("game_config").eq("id", second.id));
  assert.equal(row.game_config.victory.type, "CAPTURE_TOWN");
  assert.ok(row.game_config.victory.targetTown);
  assert.equal((await api("/games", { campaignMission: warChest.id })).status, 403);
  step("the next mission opens, with a town to capture");
  console.log("Campaign check passed.");
} finally {
  await stack.stop();
}
