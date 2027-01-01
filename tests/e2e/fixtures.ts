import { randomInt } from "node:crypto";
import { once } from "node:events";
import { connect, createServer, type Socket } from "node:net";
import { expect, test as base } from "@playwright/test";
import { varyLoopbackSource } from "../../src/lib/net/loopback-source.mjs";

/**
 * Gives each test its own port in front of the dev server.
 *
 * Each test closes its browser's connections and the next one opens new ones to the same
 * address. Where Windows always gives the same local port, Chromium then fails with
 * ERR_ADDRESS_IN_USE: a page, or one of its scripts, does not load. With another port in
 * front, the address is new. Everything still goes to the real dev server, unchanged.
 */
varyLoopbackSource();

export const test = base.extend({
  baseURL: async ({ baseURL }, provide) => {
    const target = new URL(baseURL!);
    const sockets = new Set<Socket>();
    const door = createServer((browser) => {
      const site = connect({ host: target.hostname, port: Number(target.port) });
      for (const [socket, other] of [[browser, site], [site, browser]]) {
        sockets.add(socket);
        socket.on("error", () => other.destroy());
        socket.on("close", () => { sockets.delete(socket); other.destroy(); });
        socket.pipe(other);
      }
    });
    // Not port 0: Windows would give the same one to every test.
    let port = 0;
    for (let attempt = 0; !door.listening; attempt += 1) {
      port = randomInt(20_000, 47_000);
      door.listen(port, target.hostname);
      await once(door, "listening").catch((error) => { if (attempt === 20) throw error; });
    }
    await provide(`http://${target.hostname}:${port}`);
    for (const socket of sockets) socket.destroy();
    await new Promise((done) => door.close(done));
  },
  // A script that never loaded makes a test fail far from its cause: say it.
  page: async ({ page }, provide, testInfo) => {
    const refused: string[] = [];
    page.on("requestfailed", (request) => {
      if (request.failure()?.errorText === "net::ERR_ADDRESS_IN_USE") refused.push(request.url());
    });
    await provide(page);
    if (refused.length) console.warn(`[local port in use] ${testInfo.title}: ${refused.length} request(s) never left`);
  },
});
export { expect };
