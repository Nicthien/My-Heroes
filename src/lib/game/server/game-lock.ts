import { AsyncLocalStorage } from "node:async_hooks";

type HeldLock = { gameId: string; active: boolean };
type LockRegistry = { tails: Map<string, Promise<void>>; held: AsyncLocalStorage<HeldLock> };

// Route handlers are bundled separately: the registry must be shared by the whole process.
const globalForLock = globalThis as typeof globalThis & { __myHeroesGameLock?: LockRegistry };
const registry = (globalForLock.__myHeroesGameLock ??= { tails: new Map(), held: new AsyncLocalStorage() });

/** A stuck request must not freeze the game for everyone. */
const MAX_WAIT_MS = 30_000;

/**
 * Runs `task` alone among the changes made to one game. Handlers read the game,
 * then write whole columns back (map_state, resources, garrisons), so two of
 * them running together would erase each other's result.
 *
 * Read the state inside `task`, never before. Nested calls for the same game run
 * directly. The lock lives in this process: the game runs a single Next.js server.
 */
export async function withGameLock<T>(gameId: string, task: () => Promise<T>, maxWaitMs = MAX_WAIT_MS): Promise<T> {
  const current = registry.held.getStore();
  if (current?.active && current.gameId === gameId) return task();

  const previous = registry.tails.get(gameId) ?? Promise.resolve();
  let release = () => {};
  const done = new Promise<void>((resolve) => { release = resolve; });
  const tail = previous.then(() => done);
  registry.tails.set(gameId, tail);

  const lock: HeldLock = { gameId, active: true };
  try {
    await waitAtMost(previous, maxWaitMs, gameId);
    return await registry.held.run(lock, task);
  } finally {
    lock.active = false;
    release();
    if (registry.tails.get(gameId) === tail) registry.tails.delete(gameId);
  }
}

async function waitAtMost(previous: Promise<void>, maxWaitMs: number, gameId: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      console.error("game lock: previous change still running, going ahead", { gameId });
      resolve();
    }, maxWaitMs);
  });
  await Promise.race([previous, timeout]);
  clearTimeout(timer);
}
