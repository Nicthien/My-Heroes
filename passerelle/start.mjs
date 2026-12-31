// Starts the public site and the gateway in front of it, in the same container:
//   SHOWCASE=true node passerelle/start.mjs
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { createPasserelle } from "./server.mjs";

const siteDir = resolve(process.env.SITE_DIR ?? join(import.meta.dirname, ".."));
const port = Number(process.env.PORT) || 3000;
const sitePort = Number(process.env.SITE_PORT) || 3100;
const site = spawn(process.execPath, ["server.js"], {
  cwd: siteDir, stdio: "inherit", env: { ...process.env, SHOWCASE: "true", HOSTNAME: "127.0.0.1", PORT: String(sitePort) },
});
const server = createPasserelle({ sitePort, siteDir, proxies: Number(process.env.TRUSTED_PROXIES ?? 1) });
server.listen(port, process.env.HOST ?? "0.0.0.0", () => console.log(`[passerelle] ready on port ${port}`));
const report = setInterval(() => console.log(`[passerelle] ${server.rooms.size} game(s), ${(server.stats.bytes / 1e6).toFixed(1)} MB passed on, ${server.stats.requests} requests`), 3600_000);
report.unref();
site.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { site.kill(signal); server.closeAllConnections(); });
