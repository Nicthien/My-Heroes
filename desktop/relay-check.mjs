// Proves that friends can play through the gateway, what a stranger can do there, and
// what happens when it stops. Everything runs on this PC; prints what the gateway uses.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { createPasserelle, roomOf } from "../passerelle/server.mjs";
import { DOWNLOAD_PAGE } from "../src/lib/seo/site.ts";
import { friendAddresses } from "./friends.mjs";
import { startStack } from "./stack.mjs";

const root = resolve(import.meta.dirname, "..");
const dataDir = join(root, ".desktop", "Passerelle é");
const shots = join(root, ".desktop", "shots");
const step = (text) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => done(port)); });
});
const [port, sitePort] = [await freePort(), await freePort()];
const url = `http://localhost:${port}`;
let gateway = null;
async function startGateway() {
  const { SystemRoot, TEMP, PATH } = process.env;
  gateway = spawn(process.execPath, [join(root, "passerelle", "start.mjs")], {
    stdio: ["ignore", "ignore", "inherit"],
    env: { SystemRoot, TEMP, PATH, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", SITE_DIR: join(root, ".next", "standalone"), PORT: String(port), SITE_PORT: String(sitePort), HOST: "localhost", TRUSTED_PROXIES: "0" },
  });
  for (let wait = 0; wait < 120; wait += 1) {
    if (await fetch(`${url}/robots.txt`).then(({ ok }) => ok, () => false)) return;
    await pause(250);
  }
  throw new Error("the gateway did not start");
}
const stopGateway = () => { if (gateway) execFileSync("taskkill.exe", ["/PID", String(gateway.pid), "/T", "/F"], { stdio: "ignore" }); gateway = null; };
const memory = () => JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-Command",
  `ConvertTo-Json @(Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -eq ${gateway.pid} -or $_.ParentProcessId -eq ${gateway.pid} } | Where-Object Name -eq 'node.exe' | ForEach-Object { [math]::Round((Get-Process -Id $_.ProcessId).PrivateMemorySize64 / 1MB) })`], { encoding: "utf8" }));

try {
  execFileSync(join(root, ".desktop", "runtime", "pgsql", "bin", "pg_ctl.exe"), ["stop", "-D", join(dataDir, "database"), "-m", "fast"], { stdio: "ignore" });
} catch { /* Nothing was running. */ }
await rm(dataDir, { recursive: true, force: true });
const [{ address }] = friendAddresses();
const network = {
  relayUrl: url, lostAfterMs: 4000, findPublicAddress: async () => address,
  openRouterPort: async (opened) => ({ port: opened, address: "", localAddress: address, close: async () => {} }),
};
let stack = null;
const browser = await chromium.launch();
try {
  [stack] = await Promise.all([startStack({ dataDir, network }), startGateway()]);
  step("gateway and host started");

  const visit = async (path, options = {}) => fetch(url + path, { redirect: "manual", ...options });
  const site = await (await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } })).newPage();
  // An ad blocker on this PC may add its own scripts to every page.
  const isAdded = (text) => text.includes("adguard.org");
  const outside = [];
  site.on("request", (request) => { if (!request.url().startsWith(url) && !request.url().startsWith("data:") && !isAdded(request.url())) outside.push(request.url()); });
  await site.goto(url);
  const download = site.getByRole("link", { name: "Télécharger pour Windows" });
  assert.equal(await download.getAttribute("href"), DOWNLOAD_PAGE);
  assert.equal(await site.getByRole("link", { name: "Jouer gratuitement" }).count(), 0);
  await site.waitForTimeout(1000);
  await site.screenshot({ path: join(shots, "15-vitrine.png") });
  await site.goto(`${url}/guide/combat`);
  await site.getByRole("heading").first().waitFor();
  assert.deepEqual(outside, [], "the site needs no other server");
  for (const path of ["/auth/login", "/auth/register", "/dashboard", "/game/x", "/dev/hud", "/invitation"]) assert.equal((await visit(path)).headers.get("location"), "/", path);
  for (const path of ["/api/games", "/api/supabase/auth/v1/user", "/api/admin/users"]) assert.equal((await visit(path)).status, 404, path);
  step("the site only offers the download");

  const host = await (await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } })).newPage();
  await host.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
  await host.goto(stack.startUrl);
  await host.getByRole("button", { name: "Nouvelle partie" }).click();
  await host.getByTestId("game-mode-internet").click();
  await host.getByRole("button", { name: "Suivant", exact: true }).click();
  await host.getByRole("button", { name: /^S\s*36/i }).click();
  await host.getByTestId("create-game-submit").click();
  const field = host.getByTestId("friends-link-internet");
  await field.waitFor({ timeout: 60_000 });
  const link = await field.inputValue();
  const room = /\/rejoindre\/([a-z2-7]{16})$/.exec(link)?.[1];
  assert.ok(link.startsWith(url) && room, link);
  assert.equal(await host.getByTestId("friends-link-direct").count(), 0, "no direct link while the gateway answers");
  await host.getByTestId("start-game").click({ trial: true, timeout: 60_000 });
  await host.screenshot({ path: join(shots, "16-attente-passerelle.png") });
  const game = new URL(host.url()).pathname.split("/").pop();
  step("host has a web link");

  const stranger = randomBytes(32).toString("base64url");
  const as = (key) => ({ authorization: `Bearer ${key}` });
  assert.equal((await visit("/passerelle/attente", { method: "POST" })).status, 401);
  assert.equal((await visit(`/passerelle/reponse/${crypto.randomUUID()}`, { method: "POST", headers: as(stranger), body: "{}\n" })).status, 404);
  assert.equal((await visit("/passerelle", { method: "DELETE", headers: as(stranger) })).status, 200);
  assert.equal((await visit(`/rejoindre/${room}`)).status, 302, "a stranger may not close someone else's game");
  assert.equal((await visit(`/rejoindre/${roomOf(stranger)}`)).status, 503);
  const moved = await visit(`/rejoindre/${room}`, { headers: { cookie: "my-heroes-room=aaaaaaaaaaaaaaaa; sb-localhost-auth-token.0=other" } });
  assert.match(moved.headers.getSetCookie().join("\n"), /sb-localhost-auth-token\.0=; Path=\/; Max-Age=0/, "nothing stays from another host");
  assert.equal(moved.headers.get("clear-site-data"), '"storage"');
  const invited = { cookie: `my-heroes-room=${room}` };
  for (const path of ["/api/supabase/local/session", "/api/supabase/local/saves", "/api/supabase/local/friends", "/api/supabase/auth/v1/%2e%2e/%2e%2e/local/session", "/api/supabase/auth/v1/admin/users", "/api/admin/users"]) {
    assert.equal((await visit(path, { headers: invited })).status, 404, path);
  }
  // Announced, never sent: the refusal may not wait for the body. Sending it for real
  // with fetch can freeze Node on a PC whose ad blocker or antivirus filters connections.
  const announced = await new Promise((done, fail) => {
    const request = httpRequest(`${url}/api/games`, { method: "POST", timeout: 10_000, headers: { ...invited, "content-length": 3 * 1024 * 1024 } }, (reply) => {
      done(reply.statusCode);
      request.destroy();
    });
    request.on("timeout", () => request.destroy(new Error("a long request must be refused at once")));
    request.on("error", fail);
    request.flushHeaders();
  });
  assert.equal(announced, 413);
  assert.equal((await visit("/sw.js", { headers: { ...invited, "service-worker": "script" } })).status, 403);
  step("strangers and curious friends stay out");

  const context = await browser.newContext({ locale: "fr-FR", userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", viewport: { width: 1280, height: 900 } });
  const friend = await context.newPage();
  const errors = [];
  friend.on("pageerror", (error) => errors.push(error.message));
  friend.on("console", (message) => { if (/Content Security Policy/i.test(message.text()) && !isAdded(message.text())) errors.push(message.text()); });
  const traffic = { site: 0, host: 0 };
  const cdp = await context.newCDPSession(friend);
  await cdp.send("Network.enable");
  const origins = new Map();
  cdp.on("Network.responseReceived", ({ requestId, response }) => origins.set(requestId, response.headers["x-robots-tag"] ?? response.headers["X-Robots-Tag"] ? "host" : "site"));
  cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => { traffic[origins.get(requestId) ?? "site"] += encodedDataLength; });
  const measure = () => { const now = { ...traffic }; traffic.site = 0; traffic.host = 0; return `${(now.site / 1e6).toFixed(2)} MB of pictures and sounds from the gateway, ${(now.host / 1e6).toFixed(2)} MB from the host's PC`; };
  await friend.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
  await friend.goto(link);
  await friend.getByLabel("Pseudo").fill("Zoé");
  assert.equal(await friend.getByLabel("Code", { exact: true }).count(), 0, "the link is enough");
  await friend.getByLabel("Code personnel").fill("1234");
  await friend.getByRole("button", { name: "Entrer" }).click();
  await friend.getByText("Bienvenue, Zoé").waitFor();
  assert.equal(await friend.getByTestId("open-in-app").getByRole("link").getAttribute("href"), `myheroes://rejoindre/${room}`);
  await friend.screenshot({ path: join(shots, "17-ami-navigateur.png") });
  await friend.getByRole("button", { name: "Rejoindre" }).click();
  await friend.getByRole("button", { name: "Suivant" }).click();
  await friend.getByRole("button", { name: "Rejoindre" }).nth(1).click();
  await host.getByTestId("pending-lobby-panel").getByText("Zoé").waitFor({ timeout: 30_000 });
  await host.getByTestId("start-game").click();
  await host.getByTestId("end-turn").waitFor({ timeout: 60_000 });
  await friend.goto(`${url}/game/${game}`);
  await friend.getByTestId("end-turn").waitFor({ timeout: 60_000 });
  await friend.waitForTimeout(6000);
  step(`friend plays in a browser. Arrival: ${measure()}`);
  await friend.waitForTimeout(15_000);
  step(`15 seconds of play: ${measure()}. Memory: ${memory().join(" + ")} MB`);

  const sync = () => friend.evaluate(async (id) => (await fetch(`/api/games/${id}/sync`)).status, game);
  assert.equal(await sync(), 200);
  stopGateway();
  await host.goto(`${new URL(host.url()).origin}/dashboard`);
  await host.getByRole("button", { name: "Options" }).click();
  await host.getByTestId("friends-link-direct").waitFor({ timeout: 40_000 });
  assert.match(await host.getByTestId("friends-link-direct").inputValue(), /^myheroes:\/\//);
  await host.getByText("La passerelle ne répond pas").waitFor();
  await host.screenshot({ path: join(shots, "18-secours.png") });
  step("gateway stopped: the direct link takes over");

  await startGateway();
  for (let wait = 0; wait < 40 && await sync() !== 200; wait += 1) await pause(250);
  assert.equal(await sync(), 200, "the same link must work again");
  step("gateway back: the friend carries on");

  // Another gateway with small limits, so that the speed of this PC does not matter.
  const small = createPasserelle({ sitePort: 1, siteDir: root, proxies: 1, limits: { burst: 20, perSecond: 0.1, roomsPerAddress: 2, waitMs: 500 } });
  await new Promise((done) => small.listen(0, "127.0.0.1", done));
  const smallUrl = `http://127.0.0.1:${small.address().port}`;
  const from = (visitor, path, options = {}) => fetch(smallUrl + path, { ...options, redirect: "manual", headers: { "x-forwarded-for": `1.2.3.4, ${visitor}`, ...options.headers } }).then(({ status }) => status);
  const flood = await Promise.all(Array.from({ length: 60 }, () => from("198.51.100.1", "/api/x")));
  assert.equal(flood.filter((status) => status === 404).length, 20, "one visitor may not flood the gateway");
  assert.equal(await from("198.51.100.2", "/api/x"), 404, "but the others go on");
  const newRoom = (visitor) => from(visitor, "/passerelle/attente?first", { method: "POST", headers: as(randomBytes(32).toString("base64url")) });
  assert.deepEqual([await newRoom("198.51.100.3"), await newRoom("198.51.100.3"), await newRoom("198.51.100.3"), await newRoom("198.51.100.4")], [200, 200, 503, 200]);
  small.closeAllConnections();
  small.close();
  await stack.stop();
  stack = null;
  await friend.goto(link);
  await friend.getByText("Cette partie n'est pas ouverte").waitFor();
  await friend.screenshot({ path: join(shots, "19-ferme.png") });
  assert.deepEqual(errors, []);
  step("flood limited; closed with the host's game");
  console.log("Gateway check passed.");
} finally {
  await browser.close();
  await stack?.stop();
  stopGateway();
}
