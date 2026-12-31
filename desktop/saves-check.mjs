// Proves that a player's games survive: automatic session, save files, a crash
// of the app during the AI's turn and a sudden stop of the database.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { gunzipSync, gzipSync } from "node:zlib";
import { chromium } from "@playwright/test";
import { snapshot } from "./snapshot.mjs";
import { startStack } from "./stack.mjs";

const root = resolve(import.meta.dirname, "..");
const dataDir = join(root, ".desktop", "Sauvegardes é");
const shots = join(root, ".desktop", "shots");
const started = Date.now();
const step = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);
const processAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

// A failed run can leave its database running.
try {
  execFileSync(join(root, ".desktop", "runtime", "pgsql", "bin", "pg_ctl.exe"), ["stop", "-D", join(dataDir, "database"), "-m", "fast"], { stdio: "ignore" });
} catch { /* Nothing was running. */ }
await rm(dataDir, { recursive: true, force: true });
let stack = await startStack({ dataDir });
step("first launch");
const browser = await chromium.launch();
const context = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
await page.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));

const api = async (method, path, body) => {
  const response = await page.request.fetch(`${stack.url}/api${path}`, { method, data: body });
  assert.ok(response.ok(), `${method} ${path}: ${response.status()} ${(await response.text()).slice(0, 300)}`);
  return response.json();
};
const openDashboard = async (url = stack.startUrl) => {
  await page.goto(url);
  await page.waitForURL(/\/dashboard/);
  await page.getByRole("button", { name: "Nouvelle partie" }).waitFor();
};
const gameNames = async () => (await api("GET", "/games")).map((game) => game.name).sort();
const openOptions = async () => {
  await page.getByRole("button", { name: "Options" }).click();
  await page.getByTestId("local-saves").waitFor();
};
const restoreFile = async (file) => {
  await page.getByTestId("saves-file").setInputFiles(file);
  await page.getByTestId("saves-confirm").click();
};

// The page opens the session again once the games are replaced.
const restoreAndReload = async (file) => {
  const reopened = page.waitForRequest((request) => request.url().endsWith("/local/session"), { timeout: 40_000 });
  await restoreFile(file);
  await reopened;
  await page.waitForURL(/\/dashboard/);
  await page.getByText("Ma campagne").first().waitFor();
};

try {
  await openDashboard(`${stack.url}/`);
  step("the home page opens the dashboard without any form");
  for (const name of ["Rejoindre", "Déconnexion", "Signaler un bug"]) assert.equal(await page.getByRole("button", { name, exact: true }).count(), 0, `${name} must be hidden`);
  assert.equal(await page.getByText("Classement").count(), 0, "the online leaderboard must be hidden");
  assert.equal(await page.getByText("@myheroes.local").count(), 0, "no technical address on screen");
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: join(shots, "5-tableau-de-bord.png") });

  const { id } = await api("POST", "/games", { name: "Ma campagne", maxPlayers: 2, mapSize: "S", seed: "SAVE1", faction: "castle" });
  await api("POST", `/games/${id}/start`);
  await openDashboard();
  await openOptions();
  assert.equal(await page.locator("#profile-email, #profile-password").count(), 0, "no e-mail or password in the options");
  await page.locator("#profile-name").fill("Élodie");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByText("Profil mis à jour.").waitFor();
  await page.screenshot({ path: join(shots, "6-options.png") });

  const exported = join(dataDir, "export.mhsave");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("saves-export").click()]);
  await download.saveAs(exported);
  const saved = await snapshot(stack.databaseUrl);
  step(`exported ${(await readFile(exported)).length} bytes`);

  // Files that must be refused without touching the games.
  const text = gunzipSync(await readFile(exported)).toString("utf8");
  const [firstLine] = text.split("\n", 1);
  const header = JSON.parse(firstLine);
  const withMigrations = (migrations) => gzipSync(JSON.stringify({ ...header, migrations }) + text.slice(firstLine.length));
  const refused = {
    "cut.mhsave": [(await readFile(exported)).subarray(0, -2000), /illisible ou incomplet|Impossible/],
    "other.mhsave": [Buffer.from("hello"), /pas une sauvegarde/],
    "newer.mhsave": [withMigrations([...header.migrations, "99999999999999"]), /plus récente/],
  };
  for (const [name, [content, message]] of Object.entries(refused)) {
    await writeFile(join(dataDir, name), content);
    await restoreFile(join(dataDir, name));
    await page.getByRole("alert").filter({ hasText: message }).waitFor();
  }
  assert.deepEqual(await snapshot(stack.databaseUrl), saved, "a refused file must change nothing");
  assert.equal(await page.getByTestId("local-saves").locator("option").count(), 0, "a refused file must not use up the automatic saves");
  assert.deepEqual(await readdir(join(dataDir, "sauvegardes")), []);
  step("damaged, foreign and newer files refused");

  await api("DELETE", `/games/${id}`);
  assert.deepEqual(await gameNames(), []);
  await restoreAndReload(exported);
  const restored = await snapshot(stack.databaseUrl);
  assert.deepEqual(restored, saved, "a restored save must be identical");
  await page.getByText(/Élodie/).first().waitFor();
  step("restored from a file through the options");

  await writeFile(join(dataDir, "older.mhsave"), withMigrations(header.migrations.slice(0, -3)));
  await openOptions();
  await restoreAndReload(join(dataDir, "older.mhsave"));
  assert.equal((await api("GET", `/games/${id}`)).status, "ACTIVE");
  step("restored a save made by an older version");

  const foreign = await fetch(`${stack.supabaseUrl}/local/saves`, { headers: { origin: "https://example.com" } });
  assert.equal(foreign.status, 403, "another site must not reach the saves");
  assert.equal((await fetch(`${stack.supabaseUrl}/local/saves`, { headers: { origin: stack.url } })).status, 403, "the saves need the player's session");
  await assert.rejects(startStack({ dataDir }), /already running/);
  const firstUrl = stack.url;
  await stack.stop();
  step("second instance refused, clean stop");

  // The app runs in its own process, killed while the AI is playing.
  const launch = async () => {
    const child = spawn(process.execPath, [join(root, "desktop", "stack.mjs"), dataDir], { stdio: ["ignore", "pipe", "inherit"] });
    for await (const line of createInterface({ input: child.stdout })) {
      const match = line.match(/^My Heroes: (\S+)/);
      if (match) return { child, startUrl: match[1] };
    }
    throw new Error("the app did not start");
  };
  const { child, startUrl } = await launch();
  stack = { ...stack, startUrl, stop: async () => {} };
  await openDashboard();
  assert.equal(new URL(page.url()).origin, firstUrl, "the address must not change between launches");
  const endTurn = page.request.post(`${stack.url}/api/games/${id}/action`, { data: { type: "END_TURN" } }).catch(() => null);
  await page.waitForTimeout(1500);
  child.kill("SIGKILL");
  await endTurn;
  step("app killed during the AI's turn");

  // Then the database itself, as a power cut would do.
  const databasePid = Number((await readFile(join(dataDir, "database", "postmaster.pid"), "utf8")).split("\n")[0]);
  execFileSync("taskkill", ["/F", "/T", "/PID", String(databasePid)], { stdio: "ignore" });
  while (processAlive(databasePid)) await page.waitForTimeout(100);

  // One day later: a daily save is due.
  for (const name of await readdir(join(dataDir, "sauvegardes"))) {
    const past = new Date(Date.now() - 2 * 86_400_000);
    await utimes(join(dataDir, "sauvegardes", name), past, past);
  }
  stack = await startStack({ dataDir });
  await openDashboard();
  assert.deepEqual(await gameNames(), ["Ma campagne"]);
  assert.ok((await readdir(join(dataDir, "sauvegardes"))).some((name) => name.startsWith("quotidienne_")), "a daily save must exist");
  step("restarted after the crash");

  await page.goto(`${stack.url}/game/${id}`);
  const deadline = Date.now() + 40_000;
  let game;
  let me;
  do {
    await page.waitForTimeout(1000);
    game = await api("GET", `/games/${id}`);
    me = game.players.find((player) => player.userId);
  } while (game.turnNumber < 2 && Date.now() < deadline);
  step(`after the crash: day ${game.turnNumber}, ${game.currentTurnPlayerId === me.id ? "player" : "AI"} to play`);
  assert.equal(game.turnNumber, 2, "the interrupted AI turn must resume");
  await api("POST", `/games/${id}/action`, { type: "END_TURN" });
  assert.equal((await api("GET", `/games/${id}`)).turnNumber, 3);
  console.log("Saves check passed.");
} finally {
  await browser.close();
  await stack.stop();
}
