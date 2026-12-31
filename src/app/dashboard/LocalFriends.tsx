"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";
import { FriendLinkRow, useFriendsAccess } from "./friendLinks";
import { InternetAccess } from "./InternetAccess";
import { localButtonClass } from "./localService";

/** Options of the Windows app: who may reach the games of this PC. */
export function LocalFriends({ onShowOpenGames }: { onShowOpenGames: () => void }) {
  const { t } = useI18n();
  const access = useFriendsAccess();
  const { open, mainLinks, otherLinks, busy, error, change } = access;
  return (
    <section className="mt-6 border-t border-amber-700/30 pt-4" aria-labelledby="local-friends-title" data-testid="local-friends">
      <h3 id="local-friends-title" className="mb-1 text-sm font-black uppercase tracking-wider text-amber-200">{t("friends.hostTitle")}</h3>
      {error && <div role="alert" className="mb-3 rounded-md border border-red-400/50 bg-red-950/45 px-4 py-3 text-sm font-semibold text-red-100">{error}</div>}
      <p className="text-sm leading-6 text-amber-100/70">{open ? t("friends.hostOpen") : t("friends.hostIntro")}</p>
      {open && mainLinks.map((link) => <FriendLinkRow key={link.url} link={link} />)}
      {open && mainLinks.length === 0 && <p className="mt-3 text-sm font-semibold text-red-200">{t("friends.noNetwork")}</p>}
      {open && <InternetAccess access={access} />}
      {open && otherLinks.length > 0 && (
        <details className="mt-3 text-sm text-amber-100/70">
          <summary className="cursor-pointer">{t("friends.otherLinks")}</summary>
          {otherLinks.map((link) => <FriendLinkRow key={link.url} link={link} />)}
        </details>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {open === false && (
          <button type="button" disabled={busy} onClick={() => void change("/open")} className={localButtonClass}>{t("friends.open")}</button>
        )}
        {open && (
          <>
            <button type="button" onClick={onShowOpenGames} className={localButtonClass}>{t("friends.showGames")}</button>
            <button type="button" disabled={busy} onClick={() => void change("/renew")} className={localButtonClass} title={t("friends.renewHint")}>{t("friends.renew")}</button>
            <button type="button" disabled={busy} onClick={() => void change("/close")} className={localButtonClass}>{t("friends.close")}</button>
          </>
        )}
      </div>
      {open && <p className="mt-3 text-xs leading-5 text-amber-100/60">{t("friends.firewall")}</p>}
    </section>
  );
}
