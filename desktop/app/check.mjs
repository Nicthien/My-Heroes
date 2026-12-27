// Plays with the packaged Windows app itself, in a folder with spaces, accents
// and other alphabets, as in some Windows user names:
//   node desktop/app/check.mjs [folder of My Heroes.exe]
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { _electron } from "@playwright/test";

const work = resolve(import.meta.dirname, "..", "..", ".desktop");
const appDir = resolve(process.argv[2] ?? join(work, "package", "My Heroes"));
const exe = join(appDir, "My Heroes.exe");
const baseDir = join(work, "Essai de José Игрок 日本");
const shots = join(work, "shots");
const step = (text) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
// A PC without any developer tool: only Windows itself is in PATH.
const { SystemRoot, TEMP, USERPROFILE, APPDATA, LOCALAPPDATA } = process.env;
const env = { SystemRoot, windir: SystemRoot, SystemDrive: "C:", TEMP, TMP: TEMP, USERPROFILE, APPDATA, LOCALAPPDATA, PATH: `${SystemRoot}\\System32;${SystemRoot}` };

/** Programs still running from the tested folder. */
const running = () => JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-Command",
  "$d = $env:APP_DIR + '\\'; ConvertTo-Json @(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($d) } | ForEach-Object { $_.Name })"],
{ encoding: "utf8", env: { ...process.env, APP_DIR: appDir } }) || "[]");

async function open() {
  const app = await _electron.launch({ executablePath: exe, args: [`--data-dir=${baseDir}`], env, timeout: 60_000 });
  const page = await app.firstWindow();
  return { app, page };
}
const dashboard = async (page) => {
  await page.waitForURL("**/dashboard", { timeout: 90_000 });
  await page.getByRole("button", { name: "Nouvelle partie" }).waitFor({ timeout: 30_000 });
};

const pidFile = join(baseDir, "donnees", "database", "postmaster.pid");
if (existsSync(pidFile)) {
  // An earlier failed run may have left its database running.
  spawnSync(join(appDir, "resources", "runtime", "pgsql", "bin", "pg_ctl.exe"), ["stop", "-D", join(baseDir, "donnees", "database"), "-m", "fast"], { stdio: "ignore" });
}
await rm(baseDir, { recursive: true, force: true });
await mkdir(shots, { recursive: true });

let { app, page } = await open();
await page.getByText("MY HEROES").waitFor();
await page.screenshot({ path: join(shots, "7-attente.png") });
step("waiting screen shown");
await dashboard(page);
step("first launch reached the dashboard");

const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const image = await page.evaluate(async () => {
  const response = await fetch("/_next/image?url=%2Flogo_nthstudio.png&w=64&q=75", { headers: { accept: "image/webp" } });
  return { status: response.status, type: response.headers.get("content-type") };
});
assert.deepEqual(image, { status: 200, type: "image/webp" }, "images must be resized by the packaged library");
assert.equal(await page.evaluate(() => typeof window.require + typeof window.process), "undefinedundefined", "pages get no access to the PC");

// External links go to the player's browser, never into the game window.
await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async (url) => { globalThis.opened.push(url); }; });
await page.evaluate(() => { window.open("https://example.com/"); window.open("file:///C:/Windows/win.ini"); });
await page.evaluate(() => { window.location.href = "https://example.org/"; });
await page.waitForTimeout(500);
assert.deepEqual(await app.evaluate(() => globalThis.opened), ["https://example.com/", "https://example.org/"]);
// The refused navigation would stay pending for the test tool.
await page.reload();
await dashboard(page);
assert.match(page.url(), /^http:\/\/127\.0\.0\.1:\d+\/dashboard$/);
assert.equal(app.windows().length, 1);
const guide = app.waitForEvent("window");
await page.evaluate(() => { window.open("/guide", "_blank", "noopener,noreferrer"); });
await (await guide).waitForURL("**/guide");
await (await guide).close();
step("images, isolation, external links and guide window");

// Joining a friend opens a second window; this PC plays both parts.
await page.getByRole("button", { name: "Options" }).click();
await page.getByRole("button", { name: "Ouvrir mon jeu" }).click();
const invitation = await page.getByTestId("friends-link-local").first().inputValue();
await page.getByRole("button", { name: "Annuler" }).click();
await page.getByRole("button", { name: "Rejoindre un ami" }).click();
await page.getByLabel("Lien d'invitation").fill(invitation);
const friendWindow = app.waitForEvent("window");
await page.getByRole("button", { name: "Rejoindre", exact: true }).click();
const friend = await friendWindow;
await friend.getByLabel("Pseudo").fill("Léa");
await friend.getByLabel("Code personnel").fill("1234");
await friend.getByRole("button", { name: "Entrer" }).click();
await dashboard(friend);
await friend.evaluate((url) => { window.location.href = url; }, page.url());
await friend.waitForTimeout(500);
assert.equal(new URL(friend.url()).origin, new URL(invitation).origin, "a friend's game must stay in its own window");
await friend.close();
await page.getByRole("button", { name: "Fermer", exact: true }).click();
await page.getByRole("button", { name: "Options" }).click();
await page.getByRole("button", { name: "Fermer aux amis" }).click();
await page.getByRole("button", { name: "Ouvrir mon jeu" }).waitFor();
await page.getByRole("button", { name: "Annuler" }).click();
step("friend's game in its own window");

// The waiting room shows the same link, and a friend who follows it finds the game.
/** Goes through the real screens, on the smallest map. */
const newGame = async (mode) => {
  await page.getByRole("button", { name: "Nouvelle partie" }).click();
  await page.getByTestId(`game-mode-${mode}`).click();
  await page.getByRole("button", { name: "Suivant", exact: true }).click();
  await page.getByRole("button", { name: /^S\s*36/i }).click();
  await page.getByTestId("create-game-submit").click();
  await page.waitForURL("**/game/*", { timeout: 60_000 });
  return new URL(page.url()).pathname.split("/").pop();
};
const lobby = await newGame("multi");
await page.getByTestId("friends-link-local").first().waitFor({ timeout: 30_000 });
assert.equal(await page.getByTestId("friends-link-local").first().inputValue(), invitation, "the waiting room must give the same link");
await page.screenshot({ path: join(shots, "8-appli-salle-attente.png") });
const guestWindow = app.waitForEvent("window");
await page.evaluate((url) => { window.open(url, "_blank", "noopener,noreferrer"); }, invitation);
const guest = await guestWindow;
// Léa came before: this device is recognised, no form this time.
await dashboard(guest);
const joined = await guest.evaluate(async (game) => {
  const open = await (await fetch("/api/games/open")).json();
  const response = await fetch(`/api/games/${game}/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ faction: "castle" }) });
  return { listed: JSON.stringify(open).includes(game), status: response.status };
}, lobby);
assert.ok(joined.listed && joined.status < 300, `the friend must find and join the game: ${JSON.stringify(joined)}`);
await page.getByTestId("pending-lobby-panel").getByText("Léa").waitFor({ timeout: 20_000 });
await page.getByTestId("lobby-invite").waitFor({ state: "detached" });
await guest.close();
await page.evaluate(() => { window.location.href = "/dashboard"; });
await dashboard(page);
step("friend invited from the waiting room");

const solo = await newGame("solo");
await page.getByTestId("end-turn").waitFor({ timeout: 60_000 });
assert.equal(await page.evaluate(async (game) => (await (await fetch(`/api/games/${game}`)).json()).status, solo), "ACTIVE", "a solo game starts by itself");
await page.evaluate(() => { window.location.href = "/dashboard"; });
await dashboard(page);
step("solo game started without a waiting room");

await page.getByRole("button", { name: "Nouvelle partie" }).click();
await page.screenshot({ path: join(shots, "8-appli-nouvelle-partie.png") });
step("new game screen");

const id = await page.evaluate(async () => {
  const post = async (path, body) => {
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  };
  const game = await post("/api/games", { name: "Essai", maxPlayers: 2, mapSize: "S", seed: "APP1", faction: "castle" });
  await post(`/api/games/${game.id}/start`, {});
  return game.id;
});
await page.evaluate((game) => { window.location.href = `/game/${game}`; }, id);
await page.locator("canvas").first().waitFor({ timeout: 30_000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: join(shots, "9-appli-carte.png") });
step(`map shown, graphics: ${await app.evaluate(({ app: electron }) => electron.getGPUFeatureStatus().webgl)}`);

await app.close();
assert.deepEqual(running(), [], "closing the window must stop every server");
step("closed: nothing left running");

({ app, page } = await open());
await dashboard(page);
step("second launch");
const second = spawn(exe, [`--data-dir=${baseDir}`], { env, stdio: "ignore" });
const [code] = await once(second, "exit");
assert.equal(code, 0, "a second launch must hand over to the open window");
await dashboard(page);
step("second instance handed over");

const pid = await app.evaluate(() => process.pid);
process.kill(pid);
await new Promise((done) => setTimeout(done, 1500));
assert.ok(!running().some((name) => name !== "postgres.exe"), `only the database may outlive a killed app: ${running()}`);
step(`app killed, left running: ${[...new Set(running())].join(", ") || "nothing"}`);
assert.ok(await readFile(pidFile, "utf8"));
({ app, page } = await open());
await dashboard(page);
step("restarted after being killed");
await app.close();
assert.deepEqual(running(), []);
assert.deepEqual(errors, []);
console.log("App check passed.");
