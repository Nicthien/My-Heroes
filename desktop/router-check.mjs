// Proves how the game talks to a home router, with a pretend one: no real router is touched.
import assert from "node:assert/strict";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { createServer } from "node:http";
import { openRouterPort } from "./router.mjs";

const HOST = "127.0.0.1";
const TYPE = "urn:schemas-upnp-org:service:WANIPConnection:1";
async function pretendRouter({ refuse = 0, permanentOnly = false, taken = {}, address = "203.0.113.7", lie = false } = {}) {
  const ports = new Map(Object.entries(taken).map(([port, owner]) => [Number(port), owner]));
  const calls = [];
  const web = createServer(async (request, response) => {
    if (request.method === "GET") return response.end(`<root><service><serviceType>${TYPE}</serviceType><controlURL>/control</controlURL></service></root>`);
    let body = "";
    for await (const chunk of request) body += chunk;
    const value = (name) => new RegExp(`<${name}>([^<]*)<`).exec(body)?.[1];
    const action = /#(\w+)/.exec(request.headers.soapaction)[1], port = Number(value("NewExternalPort"));
    calls.push(action);
    const fail = (code) => response.writeHead(500).end(`<errorCode>${code}</errorCode>`);
    if (action === "GetExternalIPAddress") return response.end(`<NewExternalIPAddress>${address}</NewExternalIPAddress>`);
    if (action === "GetSpecificPortMappingEntry") {
      const entry = ports.get(port);
      return entry ? response.end(`<NewInternalClient>${entry.client}</NewInternalClient><NewPortMappingDescription>${entry.name}</NewPortMappingDescription>`) : fail(714);
    }
    if (action === "DeletePortMapping") return ports.delete(port) ? response.end("<ok/>") : fail(714);
    if (refuse) return fail(refuse);
    if (permanentOnly && value("NewLeaseDuration") !== "0") return fail(725);
    ports.set(port, { client: value("NewInternalClient"), name: value("NewPortMappingDescription"), lease: value("NewLeaseDuration"), inside: value("NewInternalPort") });
    return response.end("<ok/>");
  }).listen(0, HOST);
  await once(web, "listening");
  const radio = createSocket("udp4");
  radio.on("message", (_message, sender) => radio.send(`HTTP/1.1 200 OK\r\nLOCATION: http://${lie ? "192.0.2.1" : HOST}:${web.address().port}/desc.xml\r\n\r\n`, sender.port, sender.address));
  radio.bind(0, HOST);
  await once(radio, "listening");
  return { ports, calls, target: { host: HOST, port: radio.address().port }, stop: () => { radio.close(); web.closeAllConnections(); web.close(); } };
}
async function withRouter(options, check) {
  const router = await pretendRouter(options);
  try {
    await check(await openRouterPort(47601, [HOST], router.target), router);
  } finally {
    router.stop();
  }
}

await Promise.all([
  withRouter({}, async (opened, { ports }) => {
    assert.deepEqual([opened.port, opened.address, opened.localAddress], [47601, "203.0.113.7", HOST]);
    assert.deepEqual(ports.get(47601), { client: HOST, name: "My Heroes", lease: "3600", inside: "47601" });
    await opened.close();
    assert.equal(ports.size, 0, "closing must remove the opening");
    await opened.close();
  }),
  withRouter({ refuse: 606 }, (opened) => assert.deepEqual(opened, { error: "refused" })),
  withRouter({ permanentOnly: true }, async (opened, { ports }) => {
    assert.equal(ports.get(47601).lease, "0");
    await opened.close();
    assert.equal(ports.size, 0);
  }),
  withRouter({ taken: { 47601: { client: "192.168.1.9", name: "Console" } } }, async (opened, { ports }) => {
    assert.equal(opened.port, 47602);
    assert.equal(ports.get(47601).name, "Console", "another program's opening must stay");
    await opened.close();
    assert.deepEqual([...ports.keys()], [47601]);
  }),
  withRouter({ taken: { 47601: { client: HOST, name: "My Heroes" } } }, async (opened) => {
    assert.equal(opened.port, 47601, "an opening left by a crash is taken back");
    await opened.close();
  }),
  withRouter({ lie: true }, (opened, { calls }) => {
    assert.deepEqual(opened, { error: "no_router" });
    assert.deepEqual(calls, [], "a device that names another one is ignored");
  }),
]);
console.log("Router check passed.");
