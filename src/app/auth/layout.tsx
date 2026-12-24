import { redirectToLocalSession } from "@/lib/config/localMode";
import { privatePageMetadata } from "@/lib/seo/metadata";

export const metadata = privatePageMetadata;

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  await redirectToLocalSession();
  return children;
}
