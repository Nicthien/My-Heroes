// Proves that the Internet door lets invited friends play and shows nothing to anyone
// else. The router is replaced: nothing is opened to the real Internet.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { rm } from "node:fs/promises";
import { request as httpsRequest } from "node:https";
import { connect as connectPlain } from "node:net";
import { join, resolve } from "node:path";
import { connect as connectSecure } from "node:tls";
import { chromium } from "@playwright/test";
import { friendAddresses } from "./friends.mjs";
import { startStack } from "./stack.mjs";

const root = resolve(import.meta.dirname, "..");
const dataDir = join(root, ".desktop", "Par Internet é");
const step = (text) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
// This PC's own address stands for the public one; attacks come from 127.0.0.1.
const [{ address }] = friendAddresses();
const STRANGER = "127.0.0.1";
// Always the same address, since the door counts per address, and each time another port:
// a connection that Windows refuses here would pass for one that the door hung up on.
const comingFrom = (from) => ({ host: from, localAddress: from, localPort: randomInt(20_000, 47_000) });
const neverLeft = (error) => error.syscall === "connect" && ["EADDRINUSE", "EADDRNOTAVAIL"].includes(error.code);
const router = { opened: 0, closed: 0 };
const network = {
  openRouterPort: async (port) => {
    router.opened += 1;
    return { port, address: "", localAddress: address, close: async () => { router.closed += 1; } };
  },
  findPublicAddress: async () => address,
};
try {
  execFileSync(join(root, ".desktop", "runtime", "pgsql", "bin", "pg_ctl.exe"), ["stop", "-D", join(dataDir, "database"), "-m", "fast"], { stdio: "ignore" });
} catch { /* Nothing was running. */ }
await rm(dataDir, { recursive: true, force: true });
let stack = await startStack({ dataDir, network });
const browser = await chromium.launch();
try {
  const host = await (await browser.newContext({ locale: "fr-FR", viewport: { width: 1280, height: 900 } })).newPage();
  await host.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
  await host.goto(stack.startUrl);
  await host.getByRole("button", { name: "Nouvelle partie" }).click();
  await host.waitForLoadState("networkidle");
  await host.screenshot({ path: join(root, ".desktop", "shots", "13-choix.png") });
  await host.getByTestId("game-mode-internet").click();
  await host.getByRole("button", { name: "Suivant", exact: true }).click();
  await host.getByRole("button", { name: /^S\s*36/i }).click();
  await host.getByTestId("create-game-submit").click();
  const field = host.getByTestId("friends-link-direct");
  await field.waitFor({ timeout: 60_000 });
  const link = await field.inputValue();
  const [, port, code, fingerprint] = /^myheroes:\/\/[\d.]+:(\d+)\/([A-Z0-9]{10})\/([\w-]{43})$/.exec(link);
  await host.getByRole("progressbar").waitFor({ state: "detached", timeout: 30_000 }).catch(() => {});
  await host.getByTestId("start-game").click({ trial: true, timeout: 60_000 });
  await host.screenshot({ path: join(root, ".desktop", "shots", "14-attente-internet.png") });
  assert.equal(router.opened, 1);
  assert.equal(await host.getByTestId("internet-access").getByRole("alert").count(), 0, "a door that answers needs no warning");
  const game = new URL(host.url()).pathname.split("/").pop();
  step("host waiting, link shown");

  /** Status of the reply, or "hung up" when the door says nothing. */
  const knock = (path, { from = STRANGER, method = "GET", headers = {}, body } = {}) => new Promise((done, fail) => {
    const request = httpsRequest({ ...comingFrom(from), port, path, method, headers, rejectUnauthorized: false, agent: false }, (reply) => {
      reply.resume();
      done(reply.statusCode);
    });
    request.on("error", (error) => (neverLeft(error) ? fail(error) : done("hung up")));
    request.end(body);
  });
  for (const path of ["/", "/dashboard", "/invitation", "/invitation/", "/api/games", "/api/games/open", "/_next/image?url=%2Flogo_nthstudio.png&w=64&q=75", "/favicon.ico", "/assets/sprites/units/angel.webp", `/invitation/${code}/..`, `/invitation/x?code=${code}`]) {
    assert.equal(await knock(path), "hung up", path);
  }
  assert.equal(await knock(`/invitation/${code}`, { method: "POST" }), "hung up");
  assert.equal(await knock("/invitation/join", { method: "POST", headers: { "content-type": "application/json", origin: `https://${STRANGER}:${port}` }, body: JSON.stringify({ code, name: "Intrus", secret: "abcdef" }) }), "hung up");
  const plain = await new Promise((done, fail) => {
    const socket = connectPlain({ ...comingFrom(STRANGER), port }, () => socket.write(`GET /invitation/${code} HTTP/1.1\r\nHost: ${STRANGER}\r\n\r\n`));
    let text = "";
    socket.on("data", (chunk) => { text += chunk.toString("latin1"); }).on("error", (error) => neverLeft(error) && fail(error)).on("close", () => done(text));
  });
  assert.doesNotMatch(plain, /HTTP|invitation/, "nothing is ever sent in clear");
  const old = await new Promise((done, fail) => connectSecure({ ...comingFrom(STRANGER), port, rejectUnauthorized: false, maxVersion: "TLSv1.2" }, () => done("accepted")).on("error", (error) => (neverLeft(error) ? fail(error) : done("refused"))));
  assert.equal(old, "refused");
  step("strangers see nothing");

  const context = await browser.newContext({ locale: "fr-FR", ignoreHTTPSErrors: true });
  const friend = await context.newPage();
  const errors = [];
  friend.on("pageerror", (error) => errors.push(error.message));
  await friend.addInitScript(() => localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
  const origin = `https://${address}:${port}`;
  await friend.goto(`${origin}/invitation/${code}#${fingerprint}`);
  await friend.getByLabel("Pseudo").fill("Zoé");
  await friend.getByLabel("Code personnel").fill("1234");
  await friend.getByRole("button", { name: "Entrer" }).click();
  await friend.getByText("Bienvenue, Zoé").waitFor();
  assert.ok((await context.cookies()).filter(({ name }) => !name.startsWith("my-heroes-locale")).every(({ name, secure }) => secure || !/auth-token|invitation/.test(name)), "session cookies must stay encrypted");
  await friend.getByRole("button", { name: "Rejoindre" }).click();
  await friend.getByRole("button", { name: "Suivant" }).click();
  await friend.getByRole("button", { name: "Rejoindre" }).nth(1).click();
  await host.getByTestId("pending-lobby-panel").getByText("Zoé").waitFor({ timeout: 30_000 });
  await host.getByTestId("start-game").click();
  await host.getByTestId("end-turn").waitFor({ timeout: 60_000 });
  await friend.goto(`${origin}/game/${game}`);
  await friend.locator("canvas").first().waitFor({ timeout: 30_000 });
  await friend.getByTestId("end-turn").waitFor({ timeout: 30_000 });
  assert.equal(new URL(friend.url()).origin, origin);
  step("friend plays through the encrypted door");

  const invited = { cookie: (await context.cookies()).map(({ name, value }) => `${name}=${value}`).join("; ") };
  for (const path of ["/api/supabase/local/session", "/api/supabase/local/saves", "/api/supabase/auth/v1/%2e%2e/%2e%2e/local/session", "/api/supabase/auth/v1/admin/users", "/api/admin/users"]) {
    assert.equal(await knock(path, { from: address, headers: invited }), 404, path);
  }
  const huge = await knock(`/api/games/${game}/action`, { from: address, method: "POST", headers: { ...invited, "content-type": "application/json" }, body: "x".repeat(3 * 1024 * 1024) });
  assert.equal(huge, "hung up", "an oversized request must be cut");
  // Long requests once froze the whole door.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const long = await knock(`/api/games/${game}/action`, { from: address, method: "POST", headers: { ...invited, "content-type": "application/json" }, body: JSON.stringify({ type: "x".repeat(900_000) }) });
    // The game may refuse it before the end, which the door reports as 502.
    assert.ok(long >= 400 && long <= 502, `long request: ${long}`);
    assert.equal(await knock(`/api/games/${game}/sync`, { from: address, headers: invited }), 200, "the door must go on");
  }
  step("an invited friend cannot reach the host's session, saves or accounts");

  // A crowd of silent visitors: they are limited, then dropped, and the game goes on.
  let missing = 0;
  const crowd = Array.from({ length: 80 }, (_, index) => (index % 2
    ? connectPlain({ ...comingFrom(STRANGER), port })
    : connectSecure({ ...comingFrom(STRANGER), port, rejectUnauthorized: false })).on("error", (error) => { missing += neverLeft(error) ? 1 : 0; }).resume());
  const staying = () => crowd.filter((socket) => !socket.closed && !socket.destroyed).length;
  // Well before silence alone gets them dropped, after ten seconds.
  for (let wait = 0; wait < 28 && staying() > 41; wait += 1) await new Promise((done) => setTimeout(done, 250));
  // Two of them may pick the same port.
  assert.ok(missing <= 3, `visitors that never left: ${missing}`);
  assert.ok(staying() <= 41, `one address may not fill the door: ${staying()}`);
  assert.equal(await friend.evaluate(async (id) => (await fetch(`/api/games/${id}/sync`)).status, game), 200);
  await new Promise((done) => setTimeout(done, 13_000));
  assert.equal(staying(), 0, "silent visitors must be dropped");
  step("a crowd does not block the game");

  for (let attempt = 0; attempt < 10; attempt += 1) assert.equal(await knock(`/invitation/WRONG${attempt}`), "hung up");
  assert.equal(await knock(`/invitation/${code}`), "hung up", "guessing must lock the address out");
  assert.equal(await friend.evaluate(async (id) => (await fetch(`/api/games/${id}/sync`)).status, game), 200, "but only that address");
  step("guessing the code locks out");

  await stack.stop();
  assert.equal(router.closed, 1, "leaving the game must close the router");
  assert.equal(await knock(`/invitation/${code}`, { from: address }), "hung up");
  stack = await startStack({ dataDir, network });
  assert.equal(router.opened, 1, "a restart must not go online by itself");
  assert.equal(await knock(`/invitation/${code}`, { from: address }), "hung up");
  assert.deepEqual(errors, []);
  step("closed with the game, and still closed after a restart");
  console.log("Internet check passed.");
} finally {
  await browser.close();
  await stack.stop();
}
