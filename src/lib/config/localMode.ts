import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocalSessionUrl } from "@/lib/config/supabaseEnv";

/**
 * For the public home page and sign-in forms, which the Windows app does not
 * have: opens the local player's session instead. Does nothing on the web.
 */
export async function redirectToLocalSession() {
  await connection();
  const localSessionUrl = getLocalSessionUrl();
  if (localSessionUrl) redirect(localSessionUrl);
}
