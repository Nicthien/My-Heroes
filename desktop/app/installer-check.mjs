// Installs, updates and uninstalls the game for the current Windows user:
//   node desktop/app/installer-check.mjs
// Uses the player's real folders, so it refuses to run where the game is installed.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, readdirSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { _electron } from "@playwright/test";

const work = resolve(import.meta.dirname, "..", "..", ".desktop");
const { version } = JSON.parse(execFileSync(process.execPath, ["-p", "JSON.stringify(require('./package.json'))"], { cwd: resolve(work, ".."), encoding: "utf8" }));
const setup = join(work, "package", `My-Heroes-${version}-Setup.exe`);
const installDir = join(work, "Jeu de José Игрок 日本");
const exe = join(installDir, "My Heroes.exe");
const dataDir = join(process.env.LOCALAPPDATA, "My Heroes");
const shortcut = join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "My Heroes.lnk");
const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\MyHeroes";
const step = (text) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
const isRegistered = () => {
  try { execFileSync("reg.exe", ["query", key], { stdio: "ignore" }); return true; } catch { return false; }
};
async function run(command, args) {
  const child = spawn(command, args, { windowsVerbatimArguments: true, stdio: "ignore" });
  return (await once(child, "exit"))[0];
}
const install = () => run(setup, ["/S", `/D=${installDir}`]);

// The uninstaller goes on in a temporary copy, so that it can delete itself.
async function uninstall() {
  await run(join(installDir, "Uninstall.exe"), ["/S"]);
  for (let wait = 0; wait < 120 && (isRegistered() || existsSync(join(installDir, "Uninstall.exe"))); wait += 1) {
    await new Promise((done) => setTimeout(done, 500));
  }
  assert.ok(!isRegistered(), "the uninstaller must finish");
}
const stopGame = () => execFileSync("powershell.exe", ["-NoProfile", "-Command",
  "$d = $env:APP_DIR + '\\'; Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($d) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"],
{ env: { ...process.env, APP_DIR: installDir } });

async function openGame() {
  const app = await _electron.launch({ executablePath: exe, timeout: 60_000 });
  const page = await app.firstWindow();
  await page.waitForURL("**/dashboard", { timeout: 60_000 });
  await page.getByRole("button", { name: "Nouvelle partie" }).waitFor();
  return { app, page };
}
const request = (page, method, path, data) => page.evaluate(async ([verb, url, body]) => {
  const response = await fetch(url, { method: verb, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error(`${verb} ${url}: ${response.status} ${await response.text()}`);
  return response.json();
}, [method, path, data]);

assert.ok(!existsSync(dataDir) && !existsSync(shortcut) && !isRegistered(), "My Heroes is installed for this Windows user: nothing was touched");
await rm(installDir, { recursive: true, force: true });
try {
  assert.equal(await install(), 0);
  assert.ok(existsSync(exe) && existsSync(shortcut) && isRegistered());
  step("installed");

  let { app, page } = await openGame();
  await request(page, "POST", "/api/games", { name: "Partie gardée", maxPlayers: 2, mapSize: "S", seed: "SETUP1", faction: "castle" });
  step("first launch, game created");
  assert.equal(await install(), 2, "the setup must refuse to replace an open game");
  assert.ok(existsSync(exe));
  process.kill(await app.evaluate(() => process.pid));
  await new Promise((done) => setTimeout(done, 1500));
  step("update refused while the game is open, then game killed");

  const old = join(installDir, "resources", "app", "from-the-player.txt");
  await writeFile(old, "kept");
  assert.equal(await install(), 0, "the update must stop the database left by the killed game");
  assert.ok(existsSync(exe) && existsSync(old));
  step("updated");
  ({ app, page } = await openGame());
  await page.getByText("Partie gardée").first().waitFor();
  await app.close();
  step("the game is still there after the update");

  await uninstall();
  assert.deepEqual(readdirSync(installDir, { recursive: true }), ["resources", "resources\\app", "resources\\app\\from-the-player.txt"], "only the player's own file may remain");
  assert.ok(!existsSync(shortcut) && !isRegistered());
  assert.ok(existsSync(join(dataDir, "donnees", "database", "PG_VERSION")), "uninstalling must keep the games");
  await rm(installDir, { recursive: true });
  step("uninstalled, games kept");

  assert.equal(await install(), 0);
  ({ app, page } = await openGame());
  await page.getByText("Partie gardée").first().waitFor();
  await app.close();
  step("reinstalled: the game is back");
  console.log("Installer check passed.");
} finally {
  // The folders did not exist before this check.
  stopGame();
  await new Promise((done) => setTimeout(done, 1000));
  if (existsSync(join(installDir, "Uninstall.exe"))) await uninstall();
  await rm(installDir, { recursive: true, force: true }).catch((error) => console.error(error.message));
  await rm(dataDir, { recursive: true, force: true }).catch((error) => console.error(error.message));
}
