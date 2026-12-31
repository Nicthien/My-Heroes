"use client";

import { useState, type FormEvent } from "react";
import { CornerOrnaments, ParchmentBackground, goldText, ornateFramePolished } from "@/components/game/hud/theme";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { DEFAULT_SITE_ORIGIN } from "@/lib/seo/site";
import { friendInputClass } from "./friendLinks";
import { localButtonClass } from "./localService";

const LAST_LINK_KEY = "my-heroes:friends:last-link";

/** Accepts the link as a friend sends it: online, or on a private network with or without "http://". */
function readInvitation(text: string) {
  const link = text.trim();
  const online = /^myheroes:\/\/(\d+\.\d+\.\d+\.\d+:\d+)\/([A-Z0-9]+)\/([\w-]{43})$/i.exec(link);
  // The end of the link names the certificate that the friend's game must show.
  if (online) return `https://${online[1]}/invitation/${online[2]}#${online[3]}`;
  const gateway = /^(?:https?:\/\/[\w.-]+(?::\d+)?|myheroes:\/)\/rejoindre\/([a-z2-7]{16})\/?$/i.exec(link);
  if (gateway) return link.startsWith("http") ? link.replace(/\/$/, "") : `${DEFAULT_SITE_ORIGIN}/rejoindre/${gateway[1].toLowerCase()}`;
  try {
    const url = new URL(/^https?:\/\//i.test(link) ? link : `http://${link}`);
    return /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) && url.port && url.pathname.startsWith("/invitation/") ? url.href : null;
  } catch {
    return null;
  }
}

/** Opens the game of a friend who sent a link. Windows app only. */
export function JoinFriend({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [link, setLink] = useState(() => window.localStorage.getItem(LAST_LINK_KEY) ?? "");

  const joinFriend = (event: FormEvent) => {
    event.preventDefault();
    const invitation = readInvitation(link);
    if (!invitation) {
      setError(t("friends.badLink"));
      return;
    }
    setError("");
    window.localStorage.setItem(LAST_LINK_KEY, link.trim());
    window.open(invitation, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-friend-title"
        className={`relative ${ornateFramePolished} my-auto w-full max-w-2xl p-4 sm:p-6`}
        onClick={(event) => event.stopPropagation()}
      >
        <CornerOrnaments />
        <ParchmentBackground />
        <h2 id="join-friend-title" className={`mb-4 text-xl font-black uppercase tracking-[0.2em] ${goldText}`}>{t("friends.joinTitle")}</h2>
        {error && <div role="alert" className="mb-4 rounded-md border border-red-400/50 bg-red-950/45 px-4 py-3 text-sm font-semibold text-red-100">{error}</div>}
        <p className="mb-3 text-sm leading-6 text-amber-100/70">{t("friends.joinIntro")}</p>
        <form onSubmit={joinFriend} className="flex flex-wrap gap-2">
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            aria-label={t("friends.joinLink")}
            placeholder={t("friends.joinPlaceholder")}
            className={friendInputClass}
            required
          />
          <button type="submit" className={localButtonClass}>{t("common.join")}</button>
        </form>
        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onClose} className={localButtonClass}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
}
