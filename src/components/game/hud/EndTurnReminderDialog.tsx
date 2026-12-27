"use client";

import { useEffect, useState } from "react";
import type { Hero } from "@/lib/game/types";
import { saveEndTurnReminder } from "@/lib/settings/displayPreferences";
import { useI18n } from "@/lib/i18n/I18nProvider";

/** Asks for confirmation when the turn ends while some heroes can still move. */
export function EndTurnReminderDialog({
  heroes,
  onShowHero,
  onConfirm,
  onCancel,
}: {
  heroes: Hero[];
  onShowHero: (hero: Hero) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [disableReminder, setDisableReminder] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const confirm = () => {
    if (disableReminder) saveEndTurnReminder(false);
    onConfirm();
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t("endTurnReminder.title")}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
      data-testid="end-turn-reminder"
    >
      <div className="w-[min(92vw,30rem)] rounded-xl border border-amber-700 bg-stone-950 p-6 text-white shadow-2xl">
        <h2 className="text-xl font-bold text-amber-100">{t("endTurnReminder.title")}</h2>
        <p className="mt-2 text-sm leading-6 text-stone-300">{t("endTurnReminder.description")}</p>
        <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
          {heroes.map((hero) => (
            <li key={hero.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-md border border-amber-700/40 bg-black/40 px-3 py-2 text-left text-sm transition hover:border-amber-300"
                onClick={() => onShowHero(hero)}
              >
                <span className="font-black text-amber-100">{hero.name}</span>
                <span className="text-xs text-amber-200/70">
                  {t("endTurnReminder.movement", { n: hero.movement, max: hero.maxMovement })}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-stone-300">
          <input
            type="checkbox"
            checked={disableReminder}
            onChange={(event) => setDisableReminder(event.target.checked)}
            className="h-4 w-4 accent-amber-300"
          />
          {t("endTurnReminder.disable")}
        </label>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            className="rounded-md border border-stone-600 px-4 py-2 text-sm font-bold text-stone-200 transition hover:bg-stone-800"
            onClick={onCancel}
            data-testid="end-turn-reminder-cancel"
          >
            {t("endTurnReminder.keepPlaying")}
          </button>
          <button
            type="button"
            autoFocus
            className="rounded-md border border-amber-400 bg-amber-900 px-5 py-2 text-sm font-bold text-amber-50 transition hover:bg-amber-800"
            onClick={confirm}
            data-testid="end-turn-reminder-confirm"
          >
            {t("hud.endTurn")}
          </button>
        </div>
      </div>
    </div>
  );
}
