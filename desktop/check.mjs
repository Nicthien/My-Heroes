// End-to-end proof: plays the web gameplay test on the local stack, restarts
// everything and checks that no game data changed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { snapshot } from "./snapshot.mjs";
import { startStack } from "./stack.mjs";

const root = resolve(import.meta.dirname, "..");
const dataDir = join(root, ".desktop", "check-data");
const email = "e2e-player-a@myheroes.local";
const password = "ChangeMe123!";

async function start(label) {
  const started = Date.now();
  const stack = await startStack({ dataDir });
  console.log(`${label}: ${Date.now() - started} ms`);
  return stack;
}

await rm(dataDir, { recursive: true, force: true });
let stack = await start("first launch");
try {
  const admin = createClient(stack.supabaseUrl, stack.serviceRoleKey, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "E2E Player" } });
  if (error) throw error;
  const profile = await admin.from("profiles").upsert({ id: data.user.id, email, name: "E2E Player", role: "user", must_change_password: false });
  if (profile.error) throw profile.error;

  const outsider = createClient(stack.supabaseUrl, stack.anonKey, { auth: { persistSession: false } });
  assert.ok((await outsider.auth.admin.listUsers()).error, "the public key must not reach account administration");
  assert.ok((await outsider.auth.signInWithPassword({ email, password: "wrong-password" })).error, "a wrong password must be refused");
  const signedIn = await outsider.auth.signInWithPassword({ email, password });
  assert.equal(signedIn.error, null);
  assert.equal((await outsider.auth.refreshSession()).error, null);

  const test = spawn(process.execPath, [
    join(root, "node_modules", "@playwright", "test", "cli.js"), "test", "tests/e2e/gameplay.spec.ts",
    "-g", "creates, starts, renders, moves", "--output", join(root, ".desktop", "check-results"),
  ], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      PLAYWRIGHT_PORT: new URL(stack.url).port,
      NEXT_PUBLIC_SUPABASE_URL: stack.supabaseUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: stack.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: stack.serviceRoleKey,
      E2E_GAMEPLAY_EMAIL: email,
      E2E_GAMEPLAY_PASSWORD: password,
    },
  });
  const [code] = await once(test, "exit");
  assert.equal(code, 0, "gameplay test failed");

  const { data: games } = await outsider.from("games").select("id");
  assert.deepEqual(games ?? [], [], "players must not read raw game tables");

  // The test ends while the AI is playing, and a restart would finish that turn.
  for (let wait = 0; ; wait += 1) {
    const { data: games, error: gamesError } = await admin.from("games").select("current_turn_player_id,ai_runner_locked_at");
    if (gamesError) throw gamesError;
    const { data: aiPlayers, error: playersError } = await admin.from("game_players").select("id").eq("is_ai", true);
    if (playersError) throw playersError;
    // The AI may be about to play without holding its lock yet.
    if (games.every((game) => !game.ai_runner_locked_at && !aiPlayers.some(({ id }) => id === game.current_turn_player_id))) break;
    assert.ok(wait < 60, "the AI turn must end");
    await new Promise((done) => setTimeout(done, 500));
  }
  const before = await snapshot(stack.databaseUrl);
  await stack.stop();
  stack = await start("restart");
  assert.deepEqual(await snapshot(stack.databaseUrl), before);
  console.log("Local stack check passed.");
} finally {
  await stack.stop();
}
