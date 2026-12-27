"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";

export type GameMode = "solo" | "multi";

const MODES = [
  { id: "solo", sprite: "/assets/sprites/units/swordsman.webp" },
  { id: "multi", sprite: "/assets/sprites/units/cavalier.webp" },
] as const;

/** First question of a new game: against the computer, or with other people. */
export function GameModeSelect({ onSelect }: { onSelect: (mode: GameMode) => void }) {
  const { t } = useI18n();
  return (
    <div className="grid flex-1 content-center gap-4 sm:grid-cols-2">
      {MODES.map(({ id, sprite }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          data-testid={`game-mode-${id}`}
          className="flex flex-col items-center rounded-lg border border-amber-700/50 bg-stone-950/70 px-6 py-8 text-center transition hover:border-amber-400 hover:bg-amber-950/40 focus-visible:border-amber-400 focus-visible:outline-none"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sprite} alt="" className="mb-4 h-32 w-32 object-contain" />
          <span className="text-xl font-black uppercase tracking-wider text-amber-200">{t(`create.mode.${id}`)}</span>
          <span className="mt-2 max-w-sm text-sm leading-6 text-amber-100/70">{t(`create.mode.${id}Hint`)}</span>
        </button>
      ))}
    </div>
  );
}
