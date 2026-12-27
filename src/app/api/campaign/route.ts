import { NextResponse } from "next/server";
import { requireCurrentUser } from "@/lib/auth";
import { getGameCampaignMission } from "@/lib/game/campaign";
import { getCompletedMissions } from "@/lib/game/server/campaign";
import { createAdminClient } from "@/lib/supabase/admin";

/** The player's campaign: missions won, and the running game of each mission. */
export async function GET(request: Request) {
  const { user, response } = await requireCurrentUser(request);
  if (!user) return response;

  try {
    const supabase = createAdminClient();
    const [completed, seats] = await Promise.all([
      getCompletedMissions(supabase, user.id),
      supabase
        .from("game_players")
        .select("games!game_players_game_id_fkey(id,status,created_at,game_config)")
        .eq("user_id", user.id)
        .eq("is_alive", true),
    ]);
    if (seats.error) throw seats.error;

    const games = (seats.data ?? [])
      .map((seat) => seat.games as unknown as { id: string; status: string; created_at: string; game_config: unknown } | null)
      .filter((game) => game !== null && (game.status === "ACTIVE" || game.status === "PENDING"))
      .sort((a, b) => a!.created_at.localeCompare(b!.created_at));
    const running: Record<string, string> = {};
    for (const game of games) {
      const mission = getGameCampaignMission(game!.game_config);
      if (mission) running[mission.id] = game!.id;
    }
    return NextResponse.json({ completed, running });
  } catch (error) {
    console.error("api/campaign GET", error);
    return NextResponse.json({ error: "Impossible de charger la campagne." }, { status: 500 });
  }
}
