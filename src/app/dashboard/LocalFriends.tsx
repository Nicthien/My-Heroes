"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CornerOrnaments, ParchmentBackground, goldText, ornateFramePolished } from "@/components/game/hud/theme";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { fetchLocalService, localButtonClass } from "./localService";

type FriendLink = { kind: "local" | "remote" | "other"; name: string; url: string };
type FriendsState = { open: boolean; links: FriendLink[] };

const LAST_LINK_KEY = "my-heroes:friends:last-link";
const sectionTitleClass = "mb-1 text-sm font-black uppercase tracking-wider text-amber-200";
const inputClass =
  "min-w-0 flex-1 rounded-md border border-amber-700/50 bg-stone-950/70 p-2 text-sm text-amber-100 placeholder:text-amber-200/30 focus:border-amber-400 focus:outline-none";

/** Accepts the link as a friend sends it, with or without "http://". */
function readInvitation(text: string) {
  const link = text.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `http://${link}`);
    return /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) && url.port && url.pathname.startsWith("/invitation/") ? url.href : null;
  } catch {
    return null;
  }
}

/** Opens this PC's games to friends, or joins a friend's. Windows app only. */
export function LocalFriends({ onClose, onShowOpenGames }: { onClose: () => void; onShowOpenGames: () => void }) {
  const { t } = useI18n();
  const [state, setState] = useState<FriendsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [link, setLink] = useState(() => window.localStorage.getItem(LAST_LINK_KEY) ?? "");
  const linkInputs = useRef(new Map<string, HTMLInputElement>());

  const call = useCallback(async (path = "", method = "GET") => {
    const response = await fetchLocalService(`/friends${path}`, { method });
    if (!response.ok) throw new Error(`friends${path} failed: ${response.status}`);
    setState(await response.json() as FriendsState);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    call().catch((loadError) => {
      console.error(loadError);
      setError(t("friends.failed"));
    });
  }, [call, t]);

  const change = async (path: string) => {
    setBusy(true);
    setError("");
    setCopied("");
    try {
      await call(path, "POST");
    } catch (changeError) {
      console.error(changeError);
      setError(t("friends.failed"));
    }
    setBusy(false);
  };

  const copy = async (url: string) => {
    linkInputs.current.get(url)?.select();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
    } catch (copyError) {
      // The link stays selected: Ctrl+C still works.
      console.error(copyError);
    }
  };

  const joinFriend = (event: FormEvent) => {
    event.preventDefault();
    const invitation = readInvitation(link);
    if (!invitation) {
      setError(t("friends.badLink"));
      return;
    }
    setError("");
    window.localStorage.setItem(LAST_LINK_KEY, invitation);
    window.open(invitation, "_blank", "noopener,noreferrer");
  };

  const mainLinks = state?.links.filter(({ kind }) => kind !== "other") ?? [];
  const otherLinks = state?.links.filter(({ kind }) => kind === "other") ?? [];
  const renderLink = ({ url, kind, name }: FriendLink) => (
    <div key={url} className="mt-3">
      <div className="mb-1 text-xs font-bold uppercase tracking-wider text-amber-200/80">
        {kind === "local" ? t("friends.linkLocal") : kind === "remote" ? t("friends.linkRemote") : name}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={(element) => { if (element) linkInputs.current.set(url, element); else linkInputs.current.delete(url); }}
          readOnly
          value={url}
          aria-label={kind === "remote" ? t("friends.linkRemote") : t("friends.linkLocal")}
          data-testid={`friends-link-${kind}`}
          onFocus={(event) => event.target.select()}
          className={inputClass}
        />
        <button type="button" onClick={() => void copy(url)} className={localButtonClass}>
          {copied === url ? t("friends.copied") : t("friends.copy")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="local-friends-title"
        className={`relative ${ornateFramePolished} my-auto w-full max-w-2xl p-4 sm:p-6`}
        onClick={(event) => event.stopPropagation()}
      >
        <CornerOrnaments />
        <ParchmentBackground />
        <h2 id="local-friends-title" className={`mb-4 text-xl font-black uppercase tracking-[0.2em] ${goldText}`}>{t("friends.title")}</h2>
        {error && <div role="alert" className="mb-4 rounded-md border border-red-400/50 bg-red-950/45 px-4 py-3 text-sm font-semibold text-red-100">{error}</div>}

        <section aria-labelledby="friends-host-title">
          <h3 id="friends-host-title" className={sectionTitleClass}>{t("friends.hostTitle")}</h3>
          <p className="text-sm leading-6 text-amber-100/70">{state?.open ? t("friends.hostOpen") : t("friends.hostIntro")}</p>
          {state?.open && mainLinks.map(renderLink)}
          {state?.open && mainLinks.length === 0 && <p className="mt-3 text-sm font-semibold text-red-200">{t("friends.noNetwork")}</p>}
          {state?.open && otherLinks.length > 0 && (
            <details className="mt-3 text-sm text-amber-100/70">
              <summary className="cursor-pointer">{t("friends.otherLinks")}</summary>
              {otherLinks.map(renderLink)}
            </details>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            {state && !state.open && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void change("/open")}
                className="rounded-md border border-emerald-400/60 bg-gradient-to-b from-emerald-600 to-emerald-800 px-6 py-2 font-black uppercase tracking-wider text-emerald-50 transition hover:from-emerald-500 hover:to-emerald-700 disabled:opacity-50"
              >
                {t("friends.open")}
              </button>
            )}
            {state?.open && (
              <>
                <button type="button" onClick={onShowOpenGames} className={localButtonClass}>{t("friends.showGames")}</button>
                <button type="button" disabled={busy} onClick={() => void change("/renew")} className={localButtonClass} title={t("friends.renewHint")}>{t("friends.renew")}</button>
                <button type="button" disabled={busy} onClick={() => void change("/close")} className={localButtonClass}>{t("friends.close")}</button>
              </>
            )}
          </div>
          {state?.open && <p className="mt-3 text-xs leading-5 text-amber-100/60">{t("friends.firewall")}</p>}
        </section>

        <section className="mt-6 border-t border-amber-700/30 pt-4" aria-labelledby="friends-join-title">
          <h3 id="friends-join-title" className={sectionTitleClass}>{t("friends.joinTitle")}</h3>
          <p className="mb-3 text-sm leading-6 text-amber-100/70">{t("friends.joinIntro")}</p>
          <form onSubmit={joinFriend} className="flex flex-wrap gap-2">
            <input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              aria-label={t("friends.joinLink")}
              placeholder="http://192.168.1.20:47600/invitation/..."
              className={inputClass}
              required
            />
            <button type="submit" className={localButtonClass}>{t("common.join")}</button>
          </form>
        </section>

        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onClose} className={localButtonClass}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
}
