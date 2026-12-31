// Checks on the real local servers the rules that only live in the database:
// AI difficulty, hero specialties, Scholar, Learning and week events.
// Run with tsx, because it reuses the game's own rules.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import engine from "../src/lib/game/engine/index.ts";
import heroRoster from "../src/lib/game/heroes.ts";
import levelUp from "../src/lib/game/server/level-up.ts";
import specialties from "../src/lib/game/specialties.ts";
import weekEvents from "../src/lib/game/week-events.ts";
import { openCheckApi } from "./check-api.mjs";
import { startStack } from "./stack.mjs";

const { applyHeroExperienceGain } = levelUp;
const { findPathToAdjacent, normalizeMapMovement } = engine;
const { getWeekEvent } = weekEvents;
const { HERO_ROSTER } = heroRoster;
const { getSpecialtyStartingSpells } = specialties;
const dataDir = join(resolve(import.meta.dirname, ".."), ".desktop", "rules-check-data");
const started = Date.now();
const step = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);

await rm(dataDir, { recursive: true, force: true });
const stack = await startStack({ dataDir });
try {
  const { db, rows, api, must } = await openCheckApi(stack);

  const { id } = await must("/games", { name: "Règles", maxPlayers: 2, mapSize: "S", seed: "LOCAL1", faction: "castle", aiDifficulty: "hard" });
  await must(`/games/${id}/start`);
  const players = await rows(db.from("game_players").select("*").eq("game_id", id));
  const me = players.find((player) => !player.is_ai);
  const ai = players.find((player) => player.is_ai);
  assert.equal(ai.ai_difficulty, "hard");
  step("the chosen difficulty reaches the AI player");

  const player = async () => (await rows(db.from("game_players").select("*").eq("id", me.id)))[0];
  const heroes = async () => rows(db.from("heroes").select("*").eq("game_player_id", me.id));
  const setHero = (heroId, values) => rows(db.from("heroes").update(values).eq("id", heroId).select("id"));
  const endTurn = () => must(`/games/${id}/action`, { type: "END_TURN" });
  const [first] = await heroes();
  const [town] = await rows(db.from("towns").select("*").eq("game_player_id", me.id));

  // Tavern: a spell specialist arrives with its spell.
  await rows(db.from("game_players").update({ gold: 50000 }).eq("id", me.id).select("id"));
  const specialist = Object.values(HERO_ROSTER).flat().find((hero) => getSpecialtyStartingSpells(hero.specialty));
  const offer = [{ templateId: specialist.id, name: specialist.name, class: specialist.class, faction: specialist.faction, specialty: specialist.specialty }];
  await rows(db.from("towns").update({ tavern_offer: offer }).eq("id", town.id).select("id"));
  await must(`/games/${id}/action`, { type: "RECRUIT_HERO", townId: town.id, templateId: offer[0].templateId });
  const second = (await heroes()).find((hero) => hero.id !== first.id);
  assert.deepEqual(second.known_spells, getSpecialtyStartingSpells(specialist.specialty));
  step(`recruited ${second.name} (${second.specialty}), spells: ${JSON.stringify(second.known_spells)}`);

  // Scholar.
  const place = { x: town.x, y: town.y };
  await setHero(first.id, { ...place, skills: {}, known_spells: null });
  await setHero(second.id, { ...place, skills: {}, known_spells: ["magic_arrow", "chain_lightning"] });
  const exchange = { type: "SCHOLAR_EXCHANGE", heroId: first.id, otherHeroId: second.id };
  assert.equal((await api(`/games/${id}/action`, exchange)).status, 400, "nobody is a Scholar yet");
  await setHero(second.id, { skills: { scholar: "expert" } });
  await must(`/games/${id}/action`, exchange);
  assert.deepEqual((await heroes()).find((hero) => hero.id === first.id).known_spells, ["magic_arrow"], "Wisdom still limits the student");
  assert.equal((await api(`/games/${id}/action`, exchange)).status, 400, "nothing left to learn");
  step("Scholar exchange");

  // Learning, straight through the function every experience source uses.
  await setHero(first.id, { experience: 0, skills: { learning: "expert" }, specialty: "Éclaireurs" });
  await applyHeroExperienceGain(db, id, first.id, 400);
  assert.equal((await heroes()).find((hero) => hero.id === first.id).experience, 460);
  await setHero(first.id, { experience: 0, level: 1, skills: {} });
  step("Learning adds 15 % experience");

  // Resource specialty, inside the calm first week.
  const dailyGold = async () => {
    const before = (await player()).gold;
    await endTurn();
    return (await player()).gold - before;
  };
  await setHero(second.id, { specialty: "Éclaireurs", skills: {} });
  const plain = await dailyGold();
  await setHero(second.id, { specialty: "Or" });
  assert.equal((await dailyGold()) - plain, 350);
  step(`resource specialty (${plain} gold per day without it)`);

  // Week events: jump to the last day before each wanted week.
  const recruits = async () => (await rows(db.from("towns").select("available_recruits").eq("id", town.id)))[0].available_recruits;
  const total = (stock) => Object.values(stock ?? {}).reduce((sum, count) => sum + Number(count), 0);
  const neutralGuards = async () => {
    const armies = await rows(db.from("neutral_armies").select("neutral_army_stacks(id,count,health,max_health)").eq("game_id", id).eq("status", "ACTIVE"));
    const stacks = armies.flatMap((army) => army.neutral_army_stacks);
    for (const stack of stacks) assert.equal(stack.health, stack.count * stack.max_health);
    const mines = await rows(db.from("resource_buildings").select("id,guardian_power").eq("game_id", id).is("game_player_id", null).gt("guardian_power", 0));
    return new Map([...stacks.map((stack) => [`stack ${stack.id}`, stack.count]), ...mines.map((mine) => [`mine ${mine.id}`, mine.guardian_power])]);
  };
  let grownWeeks = 0;
  const growthOf = async (event) => {
    let week = 2;
    while (getWeekEvent(id, week * 7 + 1) !== event) week += 1;
    await rows(db.from("games").update({ turn_number: week * 7 }).eq("id", id).select("id"));
    // The AI must leave the guards alone: its heroes cannot move, and without gold it
    // cannot recruit another one, who would arrive with a full day of movement.
    await rows(db.from("heroes").update({ movement: 0 }).eq("game_player_id", ai.id).select("id"));
    await rows(db.from("game_players").update({ gold: 0 }).eq("id", ai.id).select("id"));
    const before = total(await recruits());
    const guardsBefore = await neutralGuards();
    await endTurn();
    // Neutral guards: +25 % per week, up to three times their first strength.
    const factor = Math.min(3, 1.25 ** week) / Math.min(3, 1.25 ** (week - 1));
    const grown = (value) => (factor <= 1.0001 ? value : Math.max(1, Math.round(value * factor)));
    const guardsAfter = await neutralGuards();
    assert.ok(guardsBefore.size > 10, "the map must have neutral guards");
    for (const [key, value] of guardsBefore) assert.equal(guardsAfter.get(key), grown(value), `${key} on week ${week}`);
    if (factor > 1.0001) grownWeeks += 1;
    const hero = (await heroes()).find((entry) => entry.id === second.id);
    const log = await rows(db.from("game_action_logs").select("summary").eq("game_id", id).eq("action_type", "WEEK_EVENT").eq("turn_number", week * 7 + 1));
    assert.equal(log.length, event === "calm" ? 0 : 1);
    return { growth: total(await recruits()) - before, movement: hero.max_movement, summary: log[0]?.summary };
  };
  // Guards stop growing after week 4 and events are drawn per game: always include week 2.
  const weeks = {};
  for (const event of new Set([getWeekEvent(id, 15), "calm", "abundance", "winds"])) weeks[event] = await growthOf(event);
  const { calm, abundance, winds } = weeks;
  assert.ok(grownWeeks > 0, "at least one week must strengthen the neutral guards");
  assert.ok(calm.growth > 0 && abundance.growth > calm.growth, `${calm.growth} ${abundance.growth}`);
  assert.equal(winds.growth, calm.growth);
  assert.equal(winds.movement, calm.movement + Math.floor(calm.movement * 0.2));
  step(`week events: growth ${calm.growth} -> ${abundance.growth}, movement ${calm.movement} -> ${winds.movement}; "${winds.summary}"`);

  // Creature specialty on a real battle board.
  const state = await must(`/games/${id}`, undefined, "GET");
  const map = normalizeMapMovement(state.mapData);
  await setHero(first.id, { specialty: "Archers", level: 6, movement: 3000, x: town.x, y: town.y });
  const targets = map.tiles.flat()
    .filter((tile) => tile.object?.type === "monster" && state.neutralArmies.some((army) => army.id === tile.object.id && army.status === "ACTIVE"))
    .map((tile) => ({ tile, path: findPathToAdjacent(map, { position: place, x: town.x, y: town.y, movement: 1e6 }, { x: tile.x, y: tile.y }, 1e6) }))
    .filter(({ path }) => path.length > 1)
    .sort((a, b) => a.path.length - b.path.length);
  assert.ok(targets.length, "a neutral army must be reachable");
  const { tile, path } = targets[0];
  // Start one step away from the last tile of the route.
  const [from, to] = path.slice(-2);
  await setHero(first.id, { x: from.x, y: from.y });
  await rows(db.from("armies").delete().eq("hero_id", first.id).select("id"));
  await rows(db.from("armies").insert({ hero_id: first.id, unit_type: "archer", count: 50, health: 500, max_health: 10, position: 0 }).select("id"));
  const combat = await must(`/games/${id}/combats`, {
    mode: "MANUAL", attackerHeroId: first.id, targetType: "monster", targetId: tile.object.id,
    targetPosition: { x: tile.x, y: tile.y }, path: [from, to].map(({ x, y }) => ({ x, y })),
  });
  const { units } = (combat.combat ?? combat).boardState;
  assert.equal(units.find((unit) => unit.heroId === first.id || unit.side === "attacker").specialtyBonus, 3);
  assert.ok(units.filter((unit) => unit.side === "defender").every((unit) => !unit.specialtyBonus));
  step("creature specialty is on the battle board");
  console.log("Rules check passed.");
} finally {
  await stack.stop();
}
