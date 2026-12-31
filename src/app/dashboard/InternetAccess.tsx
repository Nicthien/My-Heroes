"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { FriendLinkRow, type useFriendsAccess } from "./friendLinks";
import { localButtonClass } from "./localService";

/** Online play from this PC: the gateway's link, and the direct one when the gateway is absent or the player prefers it. */
export function InternetAccess({ access: { internet, busy, change } }: { access: ReturnType<typeof useFriendsAccess> }) {
  const { t } = useI18n();
  if (!internet) return null;
  if (internet.status === "closed") {
    return (
      <button type="button" disabled={busy} onClick={() => void change("/internet/open")} className={`mt-3 ${localButtonClass}`} title={t("friends.internetHint")}>
        {t("friends.internetOpen")}
      </button>
    );
  }
  if (internet.status === "opening") {
    return <p role="status" className="mt-3 text-sm font-semibold text-amber-200">{t("friends.internetOpening")}</p>;
  }
  const { relayLink, relayLost, direct, link, reason, port, localAddress } = internet;
  const isBlocked = reason === "shared" || !link;
  return (
    <div data-testid="internet-access">
      {relayLink && <FriendLinkRow key={relayLink} link={{ kind: "internet", name: "", url: relayLink }} />}
      {relayLink && !relayLost && <p className="mt-2 text-xs leading-5 text-amber-100/70">{t("friends.internetBrowser")}</p>}
      {(relayLost || !relayLink) && <p role="status" className="mt-2 text-xs font-semibold leading-5 text-orange-200">{t("friends.relayLost")}</p>}
      {link && reason !== "shared" && <FriendLinkRow key={link} link={{ kind: "direct", name: "", url: link }} />}
      {link && !isBlocked && <p className="mt-2 text-xs leading-5 text-amber-100/70">{t("friends.internetApp")}</p>}
      {direct && reason && (
        <p role="alert" className="mt-2 text-xs font-semibold leading-5 text-orange-200">
          {t(reason === "shared" ? "friends.internetShared" : !link ? "friends.internetOffline"
            : reason === "second_router" ? "friends.internetSecondRouter" : "friends.internetManual", { port, address: localAddress ?? "" })}
        </p>
      )}
      {!direct && (
        <button type="button" disabled={busy} onClick={() => void change("/internet/direct")} title={t("friends.useDirectHint")} className="mr-4 mt-2 text-xs font-bold text-amber-200/70 underline underline-offset-2 transition hover:text-amber-100 disabled:opacity-50">
          {t("friends.useDirect")}
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => void change("/internet/close")} className="mt-2 text-xs font-bold text-amber-200/70 underline underline-offset-2 transition hover:text-amber-100 disabled:opacity-50">
        {t("friends.internetClose")}
      </button>
    </div>
  );
}
