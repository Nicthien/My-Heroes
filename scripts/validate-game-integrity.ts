import assert from "node:assert/strict";
import { findBattleConflict } from "../src/app/api/games/[id]/action/battleGuard";
import { withGameLock } from "../src/lib/game/server/game-lock";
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

async function main() {
  await validateLock();
  validateSiege();
  validateBattleGuard();
  console.log("Game integrity validation passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
