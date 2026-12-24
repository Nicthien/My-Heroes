import type { SupabaseAdmin } from "@/lib/supabase/game-db";
import { AI_RUNNER_LOCK_STALE_MS, resumeAiActivityUntilHuman } from "./simple-ai";

type AiSeat = {
  id: string;
  games: { id: string; current_turn_player_id: string | null; ai_runner_locked_at: string | null };
};

/**
 * AI turns run inside the server process, so a crash or restart in the middle of
 * one leaves the game waiting for the AI forever. Called at boot to finish them.
 * A game whose lock is still fresh may belong to another server: it is retried
 * once that lock has expired.
 */
export async function resumeInterruptedAiTurns(supabase: SupabaseAdmin, isRetry = false) {
  const { data, error } = await supabase
    .from("game_players")
    .select("id, games!game_players_game_id_fkey!inner(id, current_turn_player_id, ai_runner_locked_at)")
    .eq("is_ai", true)
    .eq("is_alive", true)
    .eq("games.status", "ACTIVE");
  if (error) throw error;

  const staleBefore = Date.now() - AI_RUNNER_LOCK_STALE_MS;
  let hasFreshLock = false;
  for (const { id, games: game } of (data ?? []) as unknown as AiSeat[]) {
    if (game.current_turn_player_id !== id) continue;
    if (game.ai_runner_locked_at && Date.parse(game.ai_runner_locked_at) > staleBefore) {
      hasFreshLock = true;
      continue;
    }
    await resumeAiActivityUntilHuman(supabase, game.id).catch((resumeError) => {
      console.error("interrupted AI turn could not be resumed", game.id, resumeError);
    });
  }

  if (hasFreshLock && !isRetry) {
    await new Promise((resolve) => setTimeout(resolve, AI_RUNNER_LOCK_STALE_MS + 1_000));
    await resumeInterruptedAiTurns(supabase, true);
  }
}
