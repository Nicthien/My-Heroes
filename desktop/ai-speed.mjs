// Measures AI turns on the real local database: total time, deliberate pauses and
// database time. Run with tsx. Usage: npx tsx desktop/ai-speed.mjs [turns] [mapSize] [seed]
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import simpleAi from "../src/lib/game/ai/simple-ai.ts";
import turnsModule from "../src/lib/game/server/turns.ts";
import { startStack } from "./stack.mjs";

const { completePlayerTurn } = turnsModule;
const AI_PAUSES = new Set([450, 500, 1200, 2300]);
const turns = Number(process.argv[2] ?? 4);
const dataDir = join(resolve(import.meta.dirname, ".."), ".desktop", "ai-speed-data");
await rm(dataDir, { recursive: true, force: true });
const stack = await startStack({ dataDir });
try {
  const cookies = new Map();
  let next = stack.startUrl;
  const cookieHeader = () => [...cookies].map((pair) => pair.join("=")).join("; ");
  for (let hop = 0; hop < 5 && next; hop += 1) {
    const response = await fetch(next, { redirect: "manual", headers: { cookie: cookieHeader() } });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    const location = response.headers.get("location");
    next = location ? new URL(location, next).href : null;
  }
  const post = async (path, body) => {
    const response = await fetch(`${stack.url}/api${path}`, { method: "POST", headers: { "content-type": "application/json", origin: stack.url, cookie: cookieHeader() }, body: JSON.stringify(body ?? {}) });
    if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
    return response.json();
  };
  const { id } = await post("/games", { name: "Vitesse", maxPlayers: 2, mapSize: process.argv[3] ?? "M", seed: process.argv[4] ?? "SPEED1", faction: "castle", aiDifficulty: "normal" });
  await post(`/games/${id}/start`);

  // Every database call of the AI goes through this fetch.
  const stats = { calls: 0, ms: 0, loads: 0, loadMs: 0, bytes: 0 };
  const db = createClient(stack.supabaseUrl, stack.serviceRoleKey, {
    auth: { persistSession: false },
    global: {
      fetch: async (url, init) => {
        const started = performance.now();
        const response = await fetch(url, init);
        const text = await response.text();
        const took = performance.now() - started;
        stats.calls += 1;
        stats.ms += took;
        if (/\/games\?select=.{200}/.test(String(url))) { stats.loads += 1; stats.loadMs += took; stats.bytes += text.length; }
        return new Response([204, 304].includes(response.status) ? null : text, { status: response.status, headers: response.headers });
      },
    },
  });
  const { data: players } = await db.from("game_players").select("id,is_ai").eq("game_id", id);
  const human = players.find((player) => !player.is_ai);
  const countMoves = async () => (await db.from("game_action_logs").select("id", { count: "exact", head: true }).eq("game_id", id).eq("action_type", "MOVE_HERO")).count;
  // The deliberate pauses are the only long timers of the AI.
  let paused = 0;
  let aiPlaying = false;
  const realTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (run, ms, ...args) => { if (aiPlaying && AI_PAUSES.has(ms)) paused += ms; return realTimeout(run, ms, ...args); };
  for (let turn = 1; turn <= turns; turn += 1) {
    // The human skips every day.
    const { data: game } = await db.from("games").select("turn_number,current_turn_player_id").eq("id", id).single();
    if (game.current_turn_player_id === human.id) await completePlayerTurn(db, id, game.turn_number, human.id);
    const movesBefore = await countMoves();
    Object.assign(stats, { calls: 0, ms: 0, loads: 0, loadMs: 0, bytes: 0 });
    paused = 0;
    aiPlaying = true;
    const started = performance.now();
    await simpleAi.runAiTurnsUntilHuman(db, id);
    const total = performance.now() - started;
    aiPlaying = false;
    const { calls, ms, loads, loadMs, bytes } = stats;
    console.log(`day ${game.turn_number}: ${Math.round(total)} ms = pauses ${paused} + database ${Math.round(ms)} (${calls} calls; ${loads} game loads, ${Math.round(loadMs)} ms, ${Math.round(bytes / 1024)} KB) + rest ${Math.round(total - paused - ms)}; ${(await countMoves()) - movesBefore} moves`);
  }
} finally {
  await stack.stop();
}
