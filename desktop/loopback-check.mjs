// Proves that local connections survive a PC where Windows always gives the same port:
// opens and closes many in a row, in the three ways the local servers use. Takes seconds.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { varyLoopbackSource } from "../src/lib/net/loopback-source.mjs";

const sources = new Set();
const server = createServer((call, response) => call.resume().on("end", () => response.end("ok")));
server.on("connection", (socket) => sources.add(socket.remoteAddress));
server.listen(0, "127.0.0.1");
await once(server, "listening");
const { port } = server.address();
// This side closes first each time: that is what keeps the port busy.
const ways = {
  "net.connect": async () => {
    const socket = connect({ host: "127.0.0.1", port });
    await once(socket, "connect");
    socket.resume().end();
    await once(socket, "close");
  },
  "http.request": async () => {
    const call = request({ host: "127.0.0.1", port, method: "POST", agent: false }).end("body");
    const [reply] = await once(call, "response");
    const { socket } = reply;
    reply.resume();
    await once(reply, "end");
    socket.destroy();
  },
  fetch: async () => {
    const reply = await fetch(`http://127.0.0.1:${port}/`, { method: "POST", body: "body" });
    await reply.body.cancel();
  },
};
const ROUNDS = 30;
async function measure(label) {
  const failures = [];
  for (const [name, open] of Object.entries(ways)) {
    let failed = 0;
    for (let round = 0; round < ROUNDS; round += 1) await open().catch((error) => { failed += 1; assert.equal(error.code ?? error.cause?.code, "EADDRINUSE"); });
    failures.push(failed);
    console.log(`${label} ${name}: ${failed} failed out of ${ROUNDS}`);
  }
  return failures;
}
// Depends on the PC: zero everywhere means that Windows varies the ports here.
await measure("before,");
sources.clear();
varyLoopbackSource();
assert.deepEqual(await measure("after,"), [0, 0, 0]);
assert.ok(sources.size > ROUNDS, "each connection must have its own source address");
server.closeAllConnections();
server.close();
