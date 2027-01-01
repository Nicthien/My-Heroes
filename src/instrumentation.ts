// Runs once when the Next.js server boots. Used to seed the default admin
// account so a fresh install has admin access out of the box (see
// src/lib/auth/seedAdmin.ts). Fire-and-forget so it never delays startup.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // In the Windows app, the game and its database talk through 127.0.0.1 all the time.
  if (process.env.LOCAL_SESSION_URL) {
    const { varyLoopbackSource } = await import("@/lib/net/loopback-source.mjs");
    varyLoopbackSource();
  }
  // The public site alone has no database.
  if (process.env.SHOWCASE === "true") return;
  const { seedAdminOnBoot } = await import("@/lib/auth/seedAdmin");
  void seedAdminOnBoot();

  const globalState = globalThis as typeof globalThis & { __myHeroesGuestCleanupStarted?: boolean };
  if (globalState.__myHeroesGuestCleanupStarted) return;
  globalState.__myHeroesGuestCleanupStarted = true;

  const runCleanup = async () => {
    try {
      const [{ cleanupEphemeralGames }, { createAdminClient }] = await Promise.all([
        import("@/lib/game/server/guest-games"),
        import("@/lib/supabase/admin"),
      ]);
      await cleanupEphemeralGames(createAdminClient());
    } catch (error) {
      console.warn("guest game cleanup failed", error);
    }
  };

  const resumeAiTurns = async () => {
    try {
      const [{ resumeInterruptedAiTurns }, { createAdminClient }] = await Promise.all([
        import("@/lib/game/ai/resume-interrupted"),
        import("@/lib/supabase/admin"),
      ]);
      await resumeInterruptedAiTurns(createAdminClient());
    } catch (error) {
      console.warn("interrupted AI turns could not be resumed", error);
    }
  };

  void resumeAiTurns();
  void runCleanup();
  const interval = setInterval(() => void runCleanup(), 60_000);
  interval.unref();
}
