"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { fetchLocalService, localButtonClass } from "./localService";

type FriendLink = { kind: "local" | "remote" | "other"; name: string; url: string };
type FriendsState = { open: boolean; links: FriendLink[] };

export const friendInputClass =
  "min-w-0 flex-1 rounded-md border border-amber-700/50 bg-stone-950/70 p-2 text-sm text-amber-100 placeholder:text-amber-200/30 focus:border-amber-400 focus:outline-none";

/** Whether this PC's games are open to friends, and the links that lead to them. */
export function useFriendsAccess() {
  const { t } = useI18n();
  const [state, setState] = useState<FriendsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  const change = async (path: "/open" | "/close" | "/renew") => {
    setBusy(true);
    setError("");
    try {
      await call(path, "POST");
    } catch (changeError) {
      console.error(changeError);
      setError(t("friends.failed"));
    }
    setBusy(false);
  };

  return {
    open: state?.open ?? null,
    mainLinks: state?.links.filter(({ kind }) => kind !== "other") ?? [],
    otherLinks: state?.links.filter(({ kind }) => kind === "other") ?? [],
    busy, error, setError, change,
  };
}

export function FriendLinkRow({ link: { url, kind, name } }: { link: FriendLink }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const copy = async () => {
    input.current?.select();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch (copyError) {
      // The link stays selected: Ctrl+C still works.
      console.error(copyError);
    }
  };

  return (
    <div className="mt-3">
      <div className="mb-1 text-xs font-bold uppercase tracking-wider text-amber-200/80">
        {kind === "local" ? t("friends.linkLocal") : kind === "remote" ? t("friends.linkRemote") : name}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          readOnly
          value={url}
          aria-label={kind === "remote" ? t("friends.linkRemote") : t("friends.linkLocal")}
          data-testid={`friends-link-${kind}`}
          onFocus={(event) => event.target.select()}
          className={friendInputClass}
        />
        <button type="button" onClick={() => void copy()} className={localButtonClass}>
          {copied ? t("friends.copied") : t("friends.copy")}
        </button>
      </div>
    </div>
  );
}
