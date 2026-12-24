import { fetchWithSupabaseAuth } from "@/lib/auth/client";

const PRESENCE_SESSION_PREFIX = "myheroes:game-presence:";
export const GAME_PRESENCE_HEARTBEAT_MS = 30_000;

export function getGamePresenceSessionId(gameId: string) {
  if (typeof window === "undefined") return "";
  const key = `${PRESENCE_SESSION_PREFIX}${gameId}`;
  const existing = window.sessionStorage.getItem(key);
  if (existing) return existing;
  // randomUUID() only exists on https and localhost, not on a home network address.
  const sessionId = crypto.randomUUID?.()
    ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) =>
      (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(digit) / 4)))).toString(16));
  window.sessionStorage.setItem(key, sessionId);
  return sessionId;
}

export async function sendGamePresence(gameId: string, state: "heartbeat" | "leave") {
  const sessionId = getGamePresenceSessionId(gameId);
  if (!sessionId) return null;
  return fetchWithSupabaseAuth(`/api/games/${gameId}/presence`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, state }),
    keepalive: state === "leave",
  });
}

export function sendGamePresenceOnPageHide(gameId: string) {
  const sessionId = getGamePresenceSessionId(gameId);
  if (!sessionId) return;
  void fetch(`/api/games/${gameId}/presence`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Record a final timestamp, but do not mark an explicit leave: pagehide also
    // fires on reload, where immediate deletion would race the next page load.
    body: JSON.stringify({ sessionId, state: "heartbeat" }),
    credentials: "include",
    keepalive: true,
  });
}
