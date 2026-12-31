// The host's side of the gateway (see passerelle/): this PC calls it and waits for the
// friends' requests, so nothing has to be opened on the router.
import { Agent as HttpAgent, request as httpRequest } from "node:http";
import { Agent as HttpsAgent, request as httpsRequest } from "node:https";

export const RELAY_URL = process.env.MY_HEROES_GATEWAY || "https://myheroes.nthstudio.eu";
const WAITING = 6;
const MAX_ANSWER_BYTES = 32 * 1024 * 1024;

/**
 * @param {{ url: string, key: string, answer: (message: object) => Promise<{ status: number, headers: object, body: Buffer }>,
 *   onLost?: () => void, lostAfterMs?: number }} options `onLost` is told once the gateway stays silent for `lostAfterMs`.
 */
export async function connectRelay({ url, key, answer, onLost, lostAfterMs = 45_000 }) {
  const secure = url.startsWith("https:");
  const agent = new (secure ? HttpsAgent : HttpAgent)({ keepAlive: true, maxSockets: 64 });
  const open = new Set();
  let closed = false;
  let failingSince = 0;
  let isLost = false;

  const call = (method, path, body, timeout = 40_000) => new Promise((done, fail) => {
    const request = (secure ? httpsRequest : httpRequest)(url + path, {
      method, agent, timeout, headers: { authorization: `Bearer ${key}`, "user-agent": "MyHeroes", "content-length": body?.length ?? 0 },
    }, async (reply) => {
      try {
        const chunks = [];
        for await (const chunk of reply) chunks.push(chunk);
        done({ status: reply.statusCode, body: Buffer.concat(chunks) });
      } catch (error) {
        fail(error);
      }
    });
    open.add(request);
    request.on("close", () => open.delete(request));
    request.on("timeout", () => request.destroy(new Error("gateway timeout")));
    request.on("error", fail);
    request.end(body);
  });

  async function serve(message) {
    let reply;
    try {
      reply = await answer(message);
      if (reply.body.length > MAX_ANSWER_BYTES) throw new Error("answer too long");
    } catch (error) {
      console.error("[relay]", error.message);
      reply = { status: 502, headers: {}, body: Buffer.alloc(0) };
    }
    const content = Buffer.concat([Buffer.from(`${JSON.stringify({ status: reply.status, headers: reply.headers })}\n`), reply.body]);
    await call("POST", `/passerelle/reponse/${message.id}`, content, 60_000).catch((error) => { if (!closed) console.error("[relay]", error.message || error.code); });
  }

  async function wait() {
    while (!closed) {
      try {
        const { status, body } = await call("POST", "/passerelle/attente");
        if (status !== 200 && status !== 204) throw new Error(`gateway answered ${status}`);
        failingSince = 0;
        isLost = false;
        // Not awaited: this call goes back to waiting at once.
        if (status === 200) void serve(JSON.parse(body.toString()));
      } catch (error) {
        if (closed) return;
        failingSince ||= Date.now();
        if (!isLost && Date.now() - failingSince >= lostAfterMs) {
          isLost = true;
          console.error("[relay] lost:", error.message || error.code);
          onLost?.();
        }
        await new Promise((done) => setTimeout(done, 1500 + Math.random() * 1000));
      }
    }
  }

  // Any web server may answer at this address: only the gateway knows this reply.
  try {
    const hello = await call("GET", "/passerelle", undefined, 6000);
    if (hello.status !== 200 || JSON.parse(hello.body.toString()).service !== "my-heroes-passerelle") throw new Error(`no gateway: ${hello.status}`);
    const first = await call("POST", "/passerelle/attente?first", undefined, 6000);
    if (first.status !== 200) throw new Error(`gateway refused: ${first.status}`);
    const { room } = JSON.parse(first.body.toString());
    for (let index = 0; index < WAITING; index += 1) void wait();
    return {
      room,
      link: `${url}/rejoindre/${room}`,
      isLost: () => isLost,
      close: async () => {
        closed = true;
        await call("DELETE", "/passerelle", undefined, 3000).catch(() => {});
        for (const request of open) request.destroy();
        agent.destroy();
      },
    };
  } catch (error) {
    closed = true;
    agent.destroy();
    throw error;
  }
}
