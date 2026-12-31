"use client";

import { useSyncExternalStore } from "react";
import { FriendLinkRow, useFriendsAccess } from "@/app/dashboard/friendLinks";
import { InternetAccess } from "@/app/dashboard/InternetAccess";
import { OpenInApp } from "@/app/dashboard/OpenInApp";
import { localButtonClass } from "@/app/dashboard/localService";
import { isLocalFriend, isLocalMode } from "@/lib/config/supabaseEnv";
import { useI18n } from "@/lib/i18n/I18nProvider";

const smallButtonClass = "text-xs font-bold text-amber-200/70 underline underline-offset-2 transition hover:text-amber-100 disabled:opacity-50";

const noSubscription = () => () => {};

/** Lets the host of a Windows app game send the invitation link from the waiting room. */
export function LobbyInvite() {
  const isHostPc = useSyncExternalStore(noSubscription, () => isLocalMode() && !isLocalFriend(), () => false);
  return isHostPc ? <InvitePanel /> : <OpenInApp className="mt-3" />;
}

function InvitePanel() {
  const { t } = useI18n();
  const access = useFriendsAccess();
  const { open, mainLinks, busy, error, change } = access;
  return (
    <div className="mt-3 border-t border-amber-700/30 pt-3" data-testid="lobby-invite">
      {error && <div role="alert" className="mb-2 text-xs font-semibold text-red-200">{error}</div>}
      {open ? (
        <div className="text-left">
          <p className="text-xs leading-5 text-amber-100/70">{t("friends.lobbyOpen")}</p>
          {mainLinks.map((link) => <FriendLinkRow key={link.url} link={link} />)}
          {mainLinks.length === 0 && <p className="mt-2 text-xs font-semibold text-red-200">{t("friends.noNetwork")}</p>}
          <InternetAccess access={access} />
          <p className="mt-2 text-xs leading-5 text-amber-100/60">{t("friends.firewall")}</p>
          <div className="mt-2 flex flex-wrap justify-between gap-2">
            <button type="button" disabled={busy} onClick={() => void change("/renew")} className={smallButtonClass} title={t("friends.renewHint")}>{t("friends.renew")}</button>
            <button type="button" disabled={busy} onClick={() => void change("/close")} className={smallButtonClass}>{t("friends.close")}</button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={busy || open === null} onClick={() => void change("/open")} className={localButtonClass} title={t("friends.inviteHint")}>
          {t("friends.invite")}
        </button>
      )}
    </div>
  );
}
