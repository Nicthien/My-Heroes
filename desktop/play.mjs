// Plays the real game against its AI on the local stack with every external host
// unreachable: automatic sign-in, building, a manual battle, several days, restart.
// Run with tsx, because it reuses the game's own pathfinding and combat choices.
import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import combatTactics from "../src/lib/game/ai/combat-tactics.ts";
import engine from "../src/lib/game/engine/index.ts";
import { startStack } from "./stack.mjs";

const { chooseAiCombatAction } = combatTactics;
const { findPathToAdjacent, normalizeMapMovement } = engine;
const root = resolve(import.meta.dirname, "..");
const dataDir = join(root, ".desktop", "Données de jeu é");
const shots = join(root, ".desktop", "shots");
const step = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);
const started = Date.now();

await rm(dataDir, { recursive: true, force: true });
await mkdir(shots, { recursive: true });
let stack = await startStack({ dataDir });
step("stack ready in a folder with spaces and accents");
const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"] });
const external = new Set();
// Injected into every page by the AdGuard Windows app, not requested by the game.
const injectedHosts = new Set(["local.adguard.org"]);

async function openPage() {
  const context = await browser.newContext({ locale: "fr-FR", viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("request", (request) => {
    const { hostname, protocol } = new URL(request.url());
    if (protocol.startsWith("http") && hostname !== "127.0.0.1" && !injectedHosts.has(hostname)) external.add(hostname);
  });
  await page.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
  await page.goto(stack.startUrl);
  await page.waitForURL(/\/dashboard/);
  const api = async (method, path, body) => {
    const response = await page.request.fetch(`${stack.url}/api${path}`, { method, data: body });
    return { ok: response.ok(), status: response.status(), data: await response.json() };
  };
  const must = async (...args) => {
    const result = await api(...args);
    assert.ok(result.ok, `${args[0]} ${args[1]} ${JSON.stringify(args[2] ?? {}).slice(0, 200)}: ${result.status} ${JSON.stringify(result.data).slice(0, 300)}`);
    return result.data;
  };
  return { page, api, must };
}

async function closeOverlays(page) {
  for (const id of ["game-rules-dismiss", "tutorial-skip"]) {
    const button = page.getByTestId(id);
    if (await button.isVisible().catch(() => false)) await button.click();
  }
}

try {
  let { page, api, must } = await openPage();
  step("signed in automatically");

  const { id } = await must("POST", "/games", { name: "Partie hors ligne", maxPlayers: 2, mapSize: "S", seed: "LOCAL1", faction: "castle" });
  await must("POST", `/games/${id}/start`);
  const load = async () => {
    const game = await must("GET", `/games/${id}`);
    return { game, me: game.players.find((player) => player.userId), ai: game.players.find((player) => player.isAi) };
  };
  let { game, me, ai } = await load();
  assert.ok(ai, "the empty seat must be played by the AI");
  await page.goto(`${stack.url}/game/${id}`);
  await page.getByTestId("end-turn").waitFor({ timeout: 40_000 });
  await page.waitForTimeout(1500);
  await closeOverlays(page);
  await page.screenshot({ path: join(shots, "1-aventure.png") });

  const [town] = me.towns;
  const goldBefore = me.gold;
  let built = null;
  for (const building of ["TOWN_HALL", "town_hall", "MARKET", "market", "BLACKSMITH", "blacksmith"]) {
    if ((await api("POST", `/games/${id}/action`, { type: "BUILD", townId: town.id, building })).ok) { built = building; break; }
  }
  ({ game, me } = await load());
  assert.ok(built && me.gold < goldBefore, "a building must be built and paid for");
  step(`built ${built}`);

  let result = null;
  for (let day = 1; day <= 8 && !result; day += 1) {
    ({ game, me } = await load());
    const hero = me.heroes[0];
    const map = normalizeMapMovement(game.mapData);
    const monsters = map.tiles.flat().filter((tile) => tile.object?.type === "monster" && game.neutralArmies.some((army) => army.id === tile.object.id && army.status === "ACTIVE"));
    const reachable = (movement) => monsters.map((tile) => ({ tile, path: findPathToAdjacent(map, hero, { x: tile.x, y: tile.y }, movement) }))
      .filter(({ path }) => path.length).sort((a, b) => a.path.length - b.path.length);
    let combat = null;
    for (const { tile, path } of reachable(hero.movement)) {
      const attempt = await api("POST", `/games/${id}/combats`, {
        mode: "MANUAL", attackerHeroId: hero.id, targetType: "monster", targetId: tile.object.id, targetPosition: { x: tile.x, y: tile.y }, path: path.map(({ x, y }) => ({ x, y })),
      });
      if (attempt.ok) { combat = attempt.data.combat ?? attempt.data; break; }
      step(`combat refused: ${attempt.data.error}`);
    }
    if (combat) {
      await page.reload();
      await page.locator('[data-testid^="combat-unit-"]').first().waitFor({ timeout: 30_000 });
      await page.getByText("Chargement des graphismes").waitFor({ state: "hidden", timeout: 30_000 });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: join(shots, "2-combat.png") });
      // The battle screen stays open: it is what plays the neutral units.
      const deadline = Date.now() + 60_000;
      while (Date.now() < deadline) {
        const current = await must("GET", `/games/${id}/combats/${combat.id}`);
        if (current.status !== "ACTIVE") { result = current.result; break; }
        const board = current.boardState;
        const actor = board.units.find((unit) => unit.id === current.currentUnitId);
        if (actor?.ownerPlayerId !== me.id) { await page.waitForTimeout(150); continue; }
        const stats = board.sideStats ?? { attacker: { attack: 1, defense: 1 }, defender: { attack: 1, defense: 1 } };
        await api("POST", `/games/${id}/combats/${combat.id}/action`, {
          ...chooseAiCombatAction(actor, board.units, board.terrain ?? [], stats, board.siege),
          expectedCurrentUnitId: current.currentUnitId, expectedRound: current.round, expectedActionLogLength: current.actionLog.length,
        });
      }
      assert.ok(result, "the manual battle must finish");
      step(`manual battle finished on day ${game.turnNumber}`);
    } else {
      const path = reachable(1e6)[0]?.path ?? [];
      for (let length = path.length; length > 1; length -= 1) {
        if ((await api("POST", `/games/${id}/action`, { type: "MOVE_HERO", heroId: hero.id, path: path.slice(0, length).map(({ x, y }) => ({ x, y })) })).ok) break;
      }
      await must("POST", `/games/${id}/action`, { type: "END_TURN" });
    }
  }
  assert.ok(result, "a neutral army must be reachable within eight days");

  // Headless Chromium draws on the CPU; leave the game page so timings reflect the server.
  await page.goto("about:blank");
  const dayBefore = (await load()).game.turnNumber;
  for (let index = 0; index < 3; index += 1) {
    const turnStarted = Date.now();
    await must("POST", `/games/${id}/action`, { type: "END_TURN" });
    step(`AI turn: ${Date.now() - turnStarted} ms`);
  }
  ({ game, me, ai } = await load());
  assert.equal(game.turnNumber, dayBefore + 3, "the AI must hand the turn back every day");
  const { default: postgres } = await import("postgres");
  const sql = postgres(stack.databaseUrl, { max: 1 });
  const actions = await sql`select action_type, count(*)::int from game_action_logs where actor_kind = 'ai' group by 1 order by 2 desc`;
  await sql.end();
  assert.ok(actions.length, "the AI must act");
  step(`day ${game.turnNumber}, AI: ${actions.map((row) => `${row.action_type} x${row.count}`).join(", ")}`);
  await page.goto(`${stack.url}/game/${id}`);
  await page.getByTestId("end-turn").waitFor({ timeout: 40_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, "3-apres.png") });

  const saved = JSON.stringify((await load()).me);
  await page.context().close();
  await stack.stop();
  stack = await startStack({ dataDir });
  ({ page, api, must } = await openPage());
  await page.goto(`${stack.url}/game/${id}`);
  await page.getByTestId("end-turn").waitFor({ timeout: 40_000 });
  assert.equal(JSON.stringify((await load()).me), saved);
  step("game resumed unchanged after a full restart");
  assert.deepEqual([...external], [], "no external host may be contacted");
  console.log("Offline game check passed.");
} finally {
  await browser.close();
  await stack.stop();
}
