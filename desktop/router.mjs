// Asks the home router to let friends in from the Internet (UPnP), and finds the
// address they must use. Nothing here runs until the player chooses to play online.
import { randomBytes } from "node:crypto";
import { createSocket } from "node:dgram";
import { isIPv4 } from "node:net";

const SEARCH_MS = 3000;
const CALL_MS = 6000;
const LEASE_SECONDS = 3600;
const RENEW_MS = 20 * 60_000;
const MAX_REPLY = 256 * 1024;
const PORT_TRIES = 5;
const DESCRIPTION = "My Heroes";
const DEVICES = ["urn:schemas-upnp-org:device:InternetGatewayDevice:1", "urn:schemas-upnp-org:device:InternetGatewayDevice:2"];
// Public servers that answer one question: which address does this request come from?
const ADDRESS_SERVERS = [["stun.l.google.com", 19302], ["stun.nextcloud.com", 3478], ["stun.sipgate.net", 3478]];
const STUN_COOKIE = 0x2112a442;

/** "public", "shared" by several customers of the provider, or "private" to a home. */
export function addressKind(address) {
  if (!isIPv4(address ?? "")) return "unknown";
  const [first, second] = address.split(".").map(Number);
  if (first === 100 && second >= 64 && second < 128) return "shared";
  const isPrivate = first === 10 || first === 0 || first === 127 || first >= 224 || (first === 172 && second >= 16 && second < 32)
    || (first === 192 && second === 168) || (first === 169 && second === 254);
  return isPrivate ? "private" : "public";
}

async function readText(response) {
  let text = "";
  const decoder = new TextDecoder();
  for await (const chunk of response.body ?? []) {
    text += decoder.decode(chunk, { stream: true });
    if (text.length > MAX_REPLY) throw new Error("router reply too long");
  }
  return text;
}

const tag = (xml, name) => new RegExp(`<(?:\\w+:)?${name}[^>]*>([^<]*)<`).exec(xml)?.[1].trim() ?? "";

/** Devices on the network that say they are the router, with this PC's address next to them. */
function search(localAddress, { host = "239.255.255.250", port = 1900 } = {}) {
  return new Promise((done) => {
    const found = new Set();
    const socket = createSocket("udp4");
    const finish = () => {
      clearTimeout(timer);
      try { socket.close(); } catch { /* Already closed by an error. */ }
      done([...found].map((location) => ({ location, localAddress })));
    };
    const timer = setTimeout(finish, SEARCH_MS);
    socket.on("error", finish);
    socket.on("message", (message, sender) => {
      const location = URL.parse(/^location:\s*(\S+)/im.exec(message.toString("latin1"))?.[1] ?? "");
      // A device may only speak for itself.
      if (location?.protocol !== "http:" || location.hostname !== sender.address) return;
      found.add(location.href);
      setTimeout(finish, 200);
    });
    socket.bind(0, localAddress, () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        for (const device of DEVICES) {
          socket.send(`M-SEARCH * HTTP/1.1\r\nHOST: ${host}:${port}\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ${device}\r\n\r\n`, port, host);
        }
      }
    });
  });
}

async function connectService({ location, localAddress }) {
  const xml = await readText(await fetch(location, { signal: AbortSignal.timeout(CALL_MS), redirect: "error" }));
  for (const [, service] of xml.matchAll(/<service>([\s\S]*?)<\/service>/g)) {
    const type = tag(service, "serviceType");
    if (!/^urn:schemas-upnp-org:service:WAN(IP|PPP)Connection:\d$/.test(type)) continue;
    const url = new URL(tag(service, "controlURL"), location);
    if (url.host !== new URL(location).host) continue;
    const call = async (action, values = {}) => {
      const fields = Object.entries(values).map(([name, value]) => `<${name}>${value}</${name}>`).join("");
      const response = await fetch(url, {
        method: "POST", signal: AbortSignal.timeout(CALL_MS), redirect: "error",
        headers: { "content-type": 'text/xml; charset="utf-8"', soapaction: `"${type}#${action}"` },
        body: `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${type}">${fields}</u:${action}></s:Body></s:Envelope>`,
      });
      const reply = await readText(response);
      return { ok: response.ok, code: Number(tag(reply, "errorCode")) || response.status, value: (name) => tag(reply, name) };
    };
    return { call, localAddress };
  }
  return null;
}

async function findRouter(localAddresses, target) {
  const devices = (await Promise.all(localAddresses.map((address) => search(address, target)))).flat();
  for (const device of devices) {
    const router = await connectService(device).catch(() => null);
    if (router) return router;
  }
  return null;
}

/**
 * Opens `port` on the router towards this PC, and keeps it open until `close`.
 * After a crash the router forgets it within the hour, if it knows how to.
 * @returns {Promise<{ port: number, address: string, localAddress: string, close: () => Promise<void> } | { error: "no_router" | "refused" }>}
 */
export async function openRouterPort(port, localAddresses, target) {
  const router = await findRouter(localAddresses, target);
  if (!router) return { error: "no_router" };
  const { call, localAddress } = router;
  let external = port, lease = LEASE_SECONDS;
  const key = () => ({ NewRemoteHost: "", NewExternalPort: external, NewProtocol: "TCP" });
  const map = () => call("AddPortMapping", {
    ...key(), NewInternalPort: port, NewInternalClient: localAddress, NewEnabled: 1, NewPortMappingDescription: DESCRIPTION, NewLeaseDuration: lease,
  });
  let opened = false;
  for (let attempt = 0; attempt < PORT_TRIES && !opened; attempt += 1, external += opened ? 0 : 1) {
    // Someone else's opening is never replaced; ours may remain from a crash.
    const current = await call("GetSpecificPortMappingEntry", key()).catch(() => null);
    if (current?.ok && (current.value("NewInternalClient") !== localAddress || current.value("NewPortMappingDescription") !== DESCRIPTION)) continue;
    let reply = await map().catch(() => null);
    if (reply?.code === 725 && !reply.ok) {
      lease = 0;
      reply = await map().catch(() => null);
    }
    if (reply?.ok) opened = true;
    else if (reply?.code !== 718) return { error: "refused" };
  }
  if (!opened) return { error: "refused" };
  const timer = setInterval(() => { map().catch((error) => console.error("[router]", error.message)); }, RENEW_MS);
  timer.unref();
  const address = await call("GetExternalIPAddress").then((reply) => reply.value("NewExternalIPAddress"), () => "");
  return {
    port: external, address, localAddress,
    close: async () => {
      clearInterval(timer);
      const reply = await call("DeletePortMapping", key());
      if (!reply.ok && reply.code !== 714) throw new Error(`the router kept port ${external} open: ${reply.code}`);
    },
  };
}

function askAddress([host, port]) {
  return new Promise((done, fail) => {
    const id = randomBytes(12);
    const question = Buffer.alloc(20);
    question.writeUInt16BE(1, 0);
    question.writeUInt32BE(STUN_COOKIE, 4);
    id.copy(question, 8);
    const socket = createSocket("udp4");
    const end = (action, value) => {
      clearTimeout(timer);
      clearInterval(again);
      try { socket.close(); } catch { /* Already closed. */ }
      action(value);
    };
    const timer = setTimeout(() => end(fail, new Error(`${host} did not answer`)), 3000);
    const send = () => socket.send(question, port, host, (error) => { if (error) end(fail, error); });
    const again = setInterval(send, 700);
    socket.on("error", (error) => end(fail, error));
    socket.on("message", (reply) => {
      if (reply.length < 20 || reply.readUInt16BE(0) !== 0x0101 || !reply.subarray(8, 20).equals(id)) return;
      for (let at = 20; at + 12 <= reply.length;) {
        const type = reply.readUInt16BE(at), size = reply.readUInt16BE(at + 2);
        // XOR-MAPPED-ADDRESS, IPv4.
        if (type === 0x0020 && size === 8 && reply[at + 5] === 1) {
          const number = (reply.readUInt32BE(at + 8) ^ STUN_COOKIE) >>> 0;
          return end(done, [24, 16, 8, 0].map((shift) => (number >>> shift) & 255).join("."));
        }
        at += 4 + Math.ceil(size / 4) * 4;
      }
    });
    send();
  });
}

/** This home's address on the Internet, or null. */
export async function findPublicAddress(servers = ADDRESS_SERVERS) {
  for (const server of servers) {
    const address = await askAddress(server).catch(() => null);
    if (addressKind(address) === "public") return address;
  }
  return null;
}
