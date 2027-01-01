import { randomInt } from "node:crypto";
import net from "node:net";

/**
 * Gives every connection from this process to 127.0.0.1 its own source address.
 *
 * Some Windows PCs always hand out the lowest free port. A new connection then gets the
 * port of one that this process just closed towards the same server, and fails with
 * EADDRINUSE for a minute or more. All of 127.0.0.0/8 is this PC: with another source
 * address the pair is new, so the port no longer matters. Nothing is ever sent twice.
 */
export function varyLoopbackSource() {
  const { connect } = net.Socket.prototype;
  if (process.platform !== "win32" || connect.varied) return;
  /** @this {net.Socket} @param {any[]} args */
  function variedConnect(...args) {
    // `net.connect` and `fetch` pass an array already prepared by Node, others the options.
    const holder = Array.isArray(args[0]) ? args[0] : args;
    const options = holder[0];
    if (options && typeof options === "object" && options.host === "127.0.0.1" && !options.path && !options.localAddress) {
      holder[0] = { ...options, localAddress: `127.${randomInt(1, 255)}.${randomInt(0, 255)}.${randomInt(1, 255)}` };
    }
    return connect.apply(this, args);
  }
  variedConnect.varied = true;
  net.Socket.prototype.connect = variedConnect;
}
