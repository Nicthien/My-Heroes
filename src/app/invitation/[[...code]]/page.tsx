import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isLocalMode } from "@/lib/config/supabaseEnv";
import { privatePageMetadata } from "@/lib/seo/metadata";
import { InvitationForm } from "./InvitationForm";

export const metadata = privatePageMetadata;

/** Where a friend enters a game hosted by the Windows app. Absent from the web. */
export default async function InvitationPage({ params }: { params: Promise<{ code?: string[] }> }) {
  await connection();
  if (!isLocalMode()) notFound();
  const { code } = await params;
  return <InvitationForm invitationCode={code?.[0] ?? ""} />;
}
