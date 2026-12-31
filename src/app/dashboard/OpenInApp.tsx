"use client";

import { useState, useSyncExternalStore } from "react";
import { isLocalFriend } from "@/lib/config/supabaseEnv";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { DOWNLOAD_PAGE } from "@/lib/seo/site";

const noSubscription = () => () => {};

/** The host's room when this page came through the gateway, on a PC that could run the Windows app. */
function roomOnWindows() {
  if (!isLocalFriend() || !/Windows/.test(navigator.userAgent) || /Electron/.test(navigator.userAgent)) return "";
  return /(?:^|;\s*)my-heroes-room=([a-z2-7]{16})/.exec(document.cookie)?.[1] ?? "";
}

/** Lets a friend who plays in a browser carry on in the Windows app. */
export function OpenInApp({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const room = useSyncExternalStore(noSubscription, roomOnWindows, () => "");
  const [clicked, setClicked] = useState(false);
  if (!room) return null;
  return (
    <div className={className} data-testid="open-in-app">
      <a href={`myheroes://rejoindre/${room}`} onClick={() => setClicked(true)} className="text-xs font-bold text-amber-200/70 underline underline-offset-2 transition hover:text-amber-100" title={t("friends.openInAppHint")}>
        {t("friends.openInApp")}
      </a>
      {clicked && (
        <p role="status" className="mt-2 text-xs leading-5 text-amber-100/70">
          {t("friends.openInAppHint")}{" "}
          <a href={DOWNLOAD_PAGE} target="_blank" rel="noopener noreferrer" className="font-bold text-amber-200 underline underline-offset-2">{t("friends.openInAppDownload")}</a>
        </p>
      )}
    </div>
  );
}
