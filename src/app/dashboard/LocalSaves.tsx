"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n/I18nProvider";
import type { TranslationKey } from "@/lib/i18n/translate";
import { fetchLocalService, localButtonClass as buttonClass } from "./localService";

type AutomaticSave = { name: string; reason: string; createdAt: string };

const REASON_LABELS: Record<string, TranslationKey> = {
  quotidienne: "saves.reason.daily",
  "avant-mise-a-jour": "saves.reason.update",
  "avant-restauration": "saves.reason.restore",
};

const fetchSaves = (path: string, init?: RequestInit) => fetchLocalService(`/saves${path}`, init);

/** Export and restore of the local games. Windows app only. */
export function LocalSaves() {
  const { t, locale } = useI18n();
  const [saves, setSaves] = useState<AutomaticSave[]>([]);
  const [selected, setSelected] = useState("");
  const [pending, setPending] = useState<{ name: string } | { file: File } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const response = await fetchSaves("");
    if (!response.ok) throw new Error(`saves list failed: ${response.status}`);
    const data = await response.json() as { saves: AutomaticSave[] };
    setSaves(data.saves);
    setSelected((current) => current || data.saves[0]?.name || "");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((loadError) => console.error(loadError));
  }, [load]);

  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

  const exportSave = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetchSaves("/export");
      if (!response.ok) throw new Error(`export failed: ${response.status}`);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = `My Heroes ${new Date().toISOString().slice(0, 10)}.mhsave`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch (exportError) {
      console.error(exportError);
      setError(t("saves.exportFailed"));
    }
    setBusy(false);
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const response = "file" in pending
        ? await fetchSaves("/restore", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: pending.file })
        : await fetchSaves(`/restore?name=${encodeURIComponent(pending.name)}`, { method: "POST" });
      if (response.ok) {
        // The restored games carry their own account: open the session again.
        window.location.assign("/auth/login");
        return;
      }
      const data = await response.json().catch(() => null) as { error?: string } | null;
      setError(response.status === 400 && locale === "fr" && data?.error ? data.error : t("saves.restoreFailed"));
    } catch (restoreError) {
      console.error(restoreError);
      setError(t("saves.restoreFailed"));
    }
    setPending(null);
    setBusy(false);
  };

  return (
    <section className="mt-6 border-t border-amber-700/30 pt-4" aria-labelledby="local-saves-title" data-testid="local-saves">
      <h3 id="local-saves-title" className="mb-1 text-sm font-black uppercase tracking-wider text-amber-200">{t("saves.title")}</h3>
      <p className="mb-3 text-sm leading-6 text-amber-100/70">{t("saves.intro")}</p>
      {error && (
        <div role="alert" className="mb-3 rounded-md border border-red-400/50 bg-red-950/45 px-4 py-3 text-sm font-semibold text-red-100">{error}</div>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={exportSave} className={buttonClass} data-testid="saves-export">{t("saves.export")}</button>
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={buttonClass}>{t("saves.import")}</button>
        <input
          ref={fileInput}
          type="file"
          accept=".mhsave"
          className="hidden"
          data-testid="saves-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) setPending({ file });
          }}
        />
      </div>
      {saves.length > 0 && (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wider text-amber-200/80">
            {t("saves.automatic")}
            <select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              className="mt-1 w-full rounded-md border border-amber-700/50 bg-stone-950/70 p-2 text-sm font-normal normal-case tracking-normal text-amber-100 focus:border-amber-400 focus:outline-none"
            >
              {saves.map((save) => (
                <option key={save.name} value={save.name}>
                  {formatDate(save.createdAt)} — {t(REASON_LABELS[save.reason] ?? "saves.reason.daily")}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={busy} onClick={() => setPending({ name: selected })} className={buttonClass}>{t("saves.restore")}</button>
        </div>
      )}
      {pending && createPortal(
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4" role="alertdialog" aria-modal="true" aria-labelledby="restore-title">
          <div className="w-full max-w-lg rounded-lg border border-amber-600/60 bg-stone-950 p-5">
            <h2 id="restore-title" className="mb-3 text-lg font-black uppercase tracking-wider text-amber-200">{t("saves.confirmTitle")}</h2>
            <p className="text-sm leading-6 text-amber-100/85">{t("saves.confirmText")}</p>
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button type="button" disabled={busy} onClick={() => setPending(null)} className={buttonClass}>{t("common.cancel")}</button>
              <button
                type="button"
                disabled={busy}
                onClick={restore}
                data-testid="saves-confirm"
                className="rounded-md border border-red-400/60 bg-gradient-to-b from-red-700 to-red-900 px-4 py-2 text-sm font-black uppercase tracking-wider text-red-50 transition hover:from-red-600 disabled:opacity-60"
              >
                {busy ? t("saves.restoring") : t("saves.confirm")}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}
