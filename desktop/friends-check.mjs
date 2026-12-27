// Proves that two people can play from two browsers: invitation, closed doors,
// a whole game to its end, then a restart of the host's PC.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { connect } from "node:net";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { friendAddresses } from "./friends.mjs";
import { startStack } from "./stack.mjs";

const root = resolve(import.meta.dirname, "..");
const dataDir = join(root, ".desktop", "Entre amis é");
const shots = join(root, ".desktop", "shots");
const step = (text) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
const [{ address }] = friendAddresses();
assert.ok(address, "this check needs a network");

try {
  execFileSync(join(root, ".desktop", "runtime", "pgsql", "bin", "pg_ctl.exe"), ["stop", "-D", join(dataDir, "database"), "-m", "fast"], { stdio: "ignore" });
} catch { /* Nothing was running. */ }
await rm(dataDir, { recursive: true, force: true });
let stack = await startStack({ dataDir });
const browser = await chromium.launch();
const errors = [];
async function newPlayer() {
  const context = await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}
/** Sends the path exactly as written, unlike a browser. */
const raw = (url, path, headers = {}) => new Promise((done, fail) => {
  const { hostname, port } = new URL(url);
  httpRequest({ host: hostname, port, path, headers: { host: `${hostname}:${port}`, ...headers } }, (reply) => {
    let body = "";
    reply.on("data", (chunk) => { body += chunk; }).on("end", () => done({ status: reply.statusCode, headers: reply.headers, body }));
  }).on("error", fail).end();
});
const canConnect = (port) => new Promise((done) => {
  const socket = connect({ host: address, port: Number(port), timeout: 2000 });
  socket.on("connect", () => { socket.destroy(); done(true); }).on("error", () => done(false)).on("timeout", () => { socket.destroy(); done(false); });
});
const newGameButton = (page) => page.getByRole("button", { name: "Nouvelle partie" });

try {
  const host = await newPlayer();
  await host.goto(stack.startUrl);
  await newGameButton(host).waitFor();
  assert.equal(await host.getByRole("button", { name: "Rejoindre", exact: true }).count(), 0);
  await host.getByRole("button", { name: "Options" }).click();
  await host.getByRole("button", { name: "Ouvrir mon jeu" }).click();
  const link = await host.getByTestId("friends-link-local").first().inputValue();
  assert.match(link, new RegExp(`^http://${address.replaceAll(".", "\\.")}:\\d+/invitation/[A-Z0-9]{10}$`));
  await host.screenshot({ path: join(shots, "11-entre-amis.png") });
  const friendsUrl = new URL(link).origin;
  step(`opened: ${friendsUrl}`);

  // Nothing but the door is reachable from the network.
  for (const url of [stack.url, stack.supabaseUrl, stack.databaseUrl]) assert.equal(await canConnect(new URL(url).port), false, `${new URL(url).port} must stay private`);
  for (const path of ["/", "/dashboard", "/auth/login", "/guide"]) {
    const reply = await raw(friendsUrl, path);
    assert.deepEqual([reply.status, reply.headers.location], [302, "/invitation"], path);
  }
  assert.equal((await raw(friendsUrl, "/api/games")).status, 403);
  assert.equal((await raw(friendsUrl, "/api/supabase/auth/v1/settings")).status, 403);
  assert.equal((await raw(friendsUrl, link.slice(friendsUrl.length), { host: "evil.example" })).status, 403);
  const refused = await fetch(`${friendsUrl}/invitation/join`, {
    method: "POST", headers: { "content-type": "application/json", origin: friendsUrl }, body: JSON.stringify({ code: "WRONG", name: "Intrus", secret: "abcdef" }),
  });
  assert.deepEqual([refused.status, await refused.json()], [403, { error: "code" }]);
  step("strangers stay outside");

  const friend = await newPlayer();
  const enter = async (page, url, name, secret) => {
    await page.goto(url);
    await page.getByLabel("Pseudo").fill(name);
    await page.getByLabel("Code personnel").fill(secret);
    await page.getByRole("button", { name: "Entrer" }).click();
  };
  await enter(friend, link, "Joueur", "1234");
  await friend.getByRole("alert").filter({ hasText: "déjà pris" }).waitFor();
  await friend.screenshot({ path: join(shots, "12-invitation.png") });
  await enter(friend, link, "Zoé", "1234");
  await newGameButton(friend).waitFor();
  await friend.getByText("Bienvenue, Zoé").waitFor();
  assert.equal(await friend.evaluate(() => window.isSecureContext), false, "must be tested like a home network address");
  for (const name of ["Rejoindre un ami", "Signaler un bug"]) assert.equal(await friend.getByRole("button", { name }).count(), 0, name);
  await friend.getByRole("button", { name: "Options" }).click();
  await friend.getByLabel("Pseudo").waitFor();
  assert.equal(await friend.getByTestId("local-saves").count(), 0);
  assert.equal(await friend.getByTestId("local-friends").count(), 0);
  await friend.getByRole("button", { name: "Annuler" }).click();
  const short = await friend.request.post(`${friendsUrl}/invitation/join`, { headers: { origin: friendsUrl }, data: { name: "Court", secret: "123" } });
  assert.deepEqual([short.status(), await short.json()], [400, { error: "secret" }]);
  step("friend signed in");

  // An invited friend can only be themself.
  const cookie = (await friend.context().cookies()).map(({ name, value }) => `${name}=${value}`).join("; ");
  const token = await friend.evaluate(async () => (await (await fetch("/api/auth/profile")).json()).email);
  assert.match(token, /^ami-/);
  for (const path of [
    "/api/supabase/local/session", "/api/supabase/local/saves", "/api/supabase/auth/v1/../../local/session", "/api/supabase/auth/v1/%2e%2e/%2e%2e/local/session",
    "/api/supabase/auth/v1/%252e%252e/local/session", "/api/supabase/auth/v1/..%2f..%2flocal/session", "/api/supabase//local/session", "/API/supabase/local/session",
    "/api/supabase/auth/v1/admin/users", "/api/admin/users",
  ]) {
    const reply = await raw(friendsUrl, path, { cookie });
    assert.equal(reply.status, 404, path);
    assert.equal(reply.headers["set-cookie"], undefined, path);
  }
  // Second lock: even past the door, the gateway refuses relayed requests.
  const relayed = await raw(stack.url, "/api/supabase/local/session");
  assert.deepEqual([relayed.status, relayed.headers["set-cookie"]], [403, undefined]);
  step("the host's session and saves stay out of reach");

  const api = async (page, method, path, body) => {
    const response = await page.request.fetch(`${new URL(page.url()).origin}/api${path}`, { method, data: body, maxRetries: 1 }); // A connection from before the restart is dead.
    assert.ok(response.ok(), `${method} ${path}: ${response.status()} ${(await response.text()).slice(0, 300)}`);
    return response.json();
  };
  const { id } = await api(host, "POST", "/games", {
    name: "Duel", maxPlayers: 2, mapSize: "S", seed: "FRIENDS1", faction: "castle", victory: { type: "TURN_LIMIT", turnLimit: 10 },
  });
  await friend.getByRole("button", { name: "Rejoindre" }).click();
  await friend.getByRole("button", { name: "Suivant" }).click();
  await friend.getByText("Duel").waitFor();
  await friend.getByRole("button", { name: "Rejoindre" }).last().click();
  await friend.getByRole("button", { name: "Rejoindre" }).last().waitFor({ state: "detached", timeout: 15_000 }).catch(() => {});
  await assert.doesNotReject(async () => {
    for (let wait = 0; wait < 30 && (await api(host, "GET", `/games/${id}`)).players.length < 2; wait += 1) await host.waitForTimeout(500);
  });
  const joined = await api(host, "GET", `/games/${id}`);
  assert.equal(joined.players.length, 2, "the friend must be in the game");
  assert.ok(joined.players.every((player) => !player.isAi));
  await api(host, "POST", `/games/${id}/start`, {});
  await Promise.all([host, friend].map(async (page) => {
    await page.goto(`${new URL(page.url()).origin}/game/${id}`);
    await page.locator("canvas").first().waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /Compris/ }).click();
  }));
  const turnOf = async (page) => (await api(page, "GET", `/games/${id}/sync`));
  step("both see the map");

  // Friends play at the same time; the day changes when everyone has finished.
  const canPlay = (page, expected) => page.waitForFunction((value) => document.title.startsWith("À vous de jouer") === value, expected, { timeout: 20_000 });
  await Promise.all([canPlay(host, true), canPlay(friend, true)]);
  await api(host, "POST", `/games/${id}/action`, { type: "END_TURN" });
  await canPlay(host, false);
  await friend.screenshot({ path: join(shots, "13-tour-de-zoe.png") });
  await api(friend, "POST", `/games/${id}/action`, { type: "END_TURN" });
  await canPlay(host, true);
  step("the host's page saw the friend's turn end by itself");

  const { port } = new URL(friendsUrl);
  const hostOrigin = stack.url;
  await stack.stop();
  stack = await startStack({ dataDir });
  assert.equal(stack.url, hostOrigin);
  await friend.goto(link);
  await newGameButton(friend).waitFor();
  assert.equal(new URL(friend.url()).port, port, "the link must survive a restart");
  await friend.goto(`${friendsUrl}/game/${id}`);
  await friend.locator("canvas").first().waitFor({ timeout: 30_000 });
  await host.goto(stack.startUrl);
  await newGameButton(host).waitFor();
  step("both are back after a restart");

  let status = "ACTIVE";
  for (let turn = 0; turn < 24 && status !== "COMPLETED"; turn += 1) {
    await api(turn % 2 ? host : friend, "POST", `/games/${id}/action`, { type: "END_TURN" });
    ({ status } = await turnOf(host));
  }
  assert.equal(status, "COMPLETED", "the game must reach its end");
  assert.equal((await turnOf(friend)).status, "COMPLETED");
  step("game finished");

  // Another device, or a new address of the host: name and personal code are enough.
  const phone = await newPlayer();
  await enter(phone, link, "zoé", "4321");
  await phone.getByRole("alert").waitFor();
  await enter(phone, link, "zoé", "1234");
  await phone.getByText("Duel").first().waitFor();
  step("friend recognised on another device");

  await host.getByRole("button", { name: "Options" }).click();
  await host.getByRole("button", { name: "Nouveau lien" }).click();
  await host.waitForFunction((old) => document.querySelector("[data-testid=friends-link-local]")?.value !== old, link);
  await friend.goto(link);
  await friend.getByLabel("Pseudo").waitFor();
  await host.getByRole("button", { name: "Fermer aux amis" }).click();
  await host.getByRole("button", { name: "Ouvrir mon jeu" }).waitFor();
  assert.equal(await canConnect(port), false, "closing must close the door");
  step("new link and closing");
  assert.deepEqual(errors, []);
  console.log("Friends check passed.");
} finally {
  await browser.close();
  await stack.stop();
}
