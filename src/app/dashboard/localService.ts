import { fetchWithSupabaseAuth } from "@/lib/auth/client";
import { RUNTIME_CONFIG_GLOBAL } from "@/lib/config/supabaseEnv";

/** Saves and friends are served by the Windows app itself, next to the local database. */
export function fetchLocalService(path: string, init?: RequestInit) {
  const origin = window[RUNTIME_CONFIG_GLOBAL]?.supabaseUrl ?? "";
  return fetchWithSupabaseAuth(`${origin}/local${path}`, { ...init, cache: "no-store", credentials: "omit" });
}

export const localButtonClass =
  "rounded-md border border-amber-700/50 bg-stone-950/70 px-4 py-2 text-sm font-bold uppercase tracking-wider text-amber-200/80 transition hover:border-amber-400/60 hover:text-amber-100 disabled:cursor-not-allowed disabled:opacity-50";
