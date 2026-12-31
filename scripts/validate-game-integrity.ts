import assert from "node:assert/strict";
import { findBattleConflict } from "../src/app/api/games/[id]/action/battleGuard";
import { withGameLock } from "../src/lib/game/server/game-lock";
import { completePlayerTurn } from "../src/lib/game/server/turns";
import {
  buildTownCaptureUpdate,
  getGarrisonCombatStacks,
  getGarrisonSurvivors,
  isTownGarrisonInCombat,
} from "../src/lib/game/server/town-siege";
import type { UnitStack } from "../src/lib/game/types";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const stack = (id: string, count: number) =>
  ({ id, unitType: "pikeman", count, health: count * 10, maxHealth: 10, position: 0 }) as UnitStack;

async function validateLock() {
  let value = 0;
  const addOne = async () => {
    const read = value;
    await wait(2);
    value = read + 1;
  };
  await Promise.all(Array.from({ length: 10 }, () => withGameLock("a", addOne)));
  assert.equal(value, 10, "changes to one game must not erase each other");

  const order: string[] = [];
  await Promise.all([
    withGameLock("a", async () => { await wait(20); order.push("a"); }),
    withGameLock("b", async () => { order.push("b"); }),
  ]);
  assert.deepEqual(order, ["b", "a"], "games must not wait for each other");

  assert.equal(await withGameLock("a", () => withGameLock("a", async () => "nested")), "nested");
  await assert.rejects(withGameLock("a", async () => { throw new Error("boom"); }), /boom/);
  assert.equal(await withGameLock("a", async () => "free"), "free", "a failure must release the game");

  // A stuck change must not freeze the game.
  const originalError = console.error;
  console.error = () => {};
  let finish = () => {};
  const stuck = withGameLock("c", () => new Promise<void>((resolve) => { finish = resolve; }));
  assert.equal(await withGameLock("c", async () => "late", 10), "late");
  finish();
  await stuck;
  console.error = originalError;
}

function validateSiege() {
  const garrison = getGarrisonCombatStacks("t", [stack("", 5), stack("x", 8), stack("y", 0)]);
  assert.deepEqual(garrison.map((item) => item.id), ["t-garrison-0", "x"]);
  const survivors = getGarrisonSurvivors(garrison, [{ ...stack("t-garrison-0", 0) }, { ...stack("x", 30) }]);
  assert.deepEqual(survivors.map((item) => [item.id, item.count, item.position]), [["x", 8, 0]], "a battle never adds units");

  const capture = buildTownCaptureUpdate(["capitol", "tavern"], "me", [{ buildings: ["capitol"] }]);
  assert.deepEqual(capture.garrison, []);
  assert.deepEqual(capture.buildings, ["tavern", "city_hall"], "one Capitol per player");
  assert.equal(buildTownCaptureUpdate(["capitol"], "me", []).buildings, undefined);
}

function validateBattleGuard() {
  const town = { id: "town", x: 3, y: 4, mapLevel: "surface" };
  const player = { id: "me", heroes: [], towns: [town] } as unknown as Parameters<typeof findBattleConflict>[1];
  const siege = { id: "c", status: "ACTIVE", defenderPlayerId: "me", attackerHeroId: "enemy", x: 3, y: 4, mapLevel: "surface" };
  assert.equal(isTownGarrisonInCombat([siege], town, "me"), true);
  assert.equal(isTownGarrisonInCombat([{ ...siege, status: "RESOLVED" }], town, "me"), false);
  assert.equal(isTownGarrisonInCombat([{ ...siege, mapLevel: "underground" }], town, "me"), false);
  assert.equal(findBattleConflict([siege], player, { type: "RECRUIT_UNIT", townId: "town" }), "garrison");
  assert.equal(findBattleConflict([siege], player, { type: "BUILD", townId: "town" }), null);
  const fight = { id: "d", status: "ACTIVE", attackerHeroId: "hero", attackerPlayerId: "me", x: 0, y: 0 };
  assert.equal(findBattleConflict([fight], player, { type: "TRANSFER_HERO_TO_HERO", fromHeroId: "hero", toHeroId: "other" }), "hero");
  assert.equal(findBattleConflict([fight], player, { type: "TRANSFER_HERO_TO_HERO", fromHeroId: "one", toHeroId: "two" }), null);
}

/** The new day is saved in a single request; if it fails, the turn is given back. */
async function validateDayChange() {
  const day = 7; // the next one starts a week: guards grow
  const player = { id: "p", game_id: "g", is_alive: true, turn_order: 0, faction: "castle", gold: 0, wood: 0, ore: 0, mercury: 0, crystals: 0, gems: 0, sulfur: 0 };
  const town = { id: "t", game_player_id: "p", town_type: "castle", buildings: [], available_recruits: {} };
  const game = { id: "g", status: "ACTIVE", turn_number: day, map_state: {}, map_data: { tiles: [] }, game_config: {}, game_players: ["p", "q"].map((id) => ({ ...player, id, heroes: [], towns: [{ ...town, id: `t-${id}`, game_player_id: id }] })), turns: ["p", "q"].map((id) => ({ game_player_id: id, turn_number: day, is_completed: true })) };
  const run = async (dayError: Error | null) => {
    const writes: Array<{ table: string; values: Record<string, unknown> }> = [];
    const saves: Array<{ p_changes: Array<{ table: string; row: Record<string, unknown> }> }> = [];
    const from = (table: string) => {
      const data = table === "games" ? game : table === "resource_buildings" ? [{ id: "mine", guardian_power: 220 }] : [];
      const query: Record<string, unknown> = { then: (done: (result: unknown) => unknown) => Promise.resolve({ data, error: null }).then(done) };
      for (const step of ["select", "eq", "is", "gt", "maybeSingle"]) query[step] = () => query;
      for (const step of ["update", "upsert", "insert"]) query[step] = (values: Record<string, unknown>) => { writes.push({ table, values }); return query; };
      return query;
    };
    const rpc = async (_name: string, args: (typeof saves)[number]) => { saves.push(args); return { data: true, error: dayError }; };
    const supabase = { from, rpc } as unknown as Parameters<typeof completePlayerTurn>[0];
    const error = await completePlayerTurn(supabase, "g", day, "p").then(() => null, (reason) => reason);
    return { writes, saves, error };
  };

  const saved = await run(null);
  assert.equal(saved.error, null);
  assert.equal(saved.saves.length, 1);
  const row = (table: string) => saved.saves[0].p_changes.find((change) => change.table === table)?.row;
  assert.equal(row("resource_buildings")?.guardian_power, 275);
  assert.equal(row("games")?.turn_number, day + 1);
  assert.ok(row("game_players") && row("towns"));

  const failed = await run(new Error("fetch failed"));
  assert.match(String(failed.error), /fetch failed/, "a failed save must not be silent");
  assert.deepEqual(failed.writes.at(-1), { table: "turns", values: { is_completed: false } });
  for (const { writes } of [saved, failed]) {
    assert.deepEqual(writes.filter(({ table }) => !["turns", "score_snapshots", "game_action_logs"].includes(table)), [], "the day must be saved in one request");
  }
}

async function main() {
  await validateLock();
  await validateDayChange();
  validateSiege();
  validateBattleGuard();
  console.log("Game integrity validation passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
