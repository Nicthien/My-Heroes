"use client";

import { useI18n } from "@/lib/i18n/I18nProvider";

export type GameMode = "solo" | "multi" | "internet";

const SPRITES = {
  solo: "/assets/sprites/units/swordsman.webp",
  multi: "/assets/sprites/units/cavalier.webp",
  internet: "/assets/sprites/units/griffin.webp",
};

/** First question of a new game: against the computer, or with other people. The Windows app also asks where they are. */
export function GameModeSelect({ onSelect, hostsGames }: { onSelect: (mode: GameMode) => void; hostsGames: boolean }) {
  const { t } = useI18n();
  const cards = hostsGames ? [
    { id: "solo", title: "create.mode.solo", hint: "create.mode.soloHint" },
    { id: "multi", title: "create.mode.network", hint: "create.mode.networkHint" },
    { id: "internet", title: "create.mode.internet", hint: "create.mode.internetHint" },
  ] as const : [
    { id: "solo", title: "create.mode.solo", hint: "create.mode.soloHint" },
    { id: "multi", title: "create.mode.multi", hint: "create.mode.multiHint" },
  ] as const;
  return (
    <div className={`grid flex-1 content-center gap-4 ${hostsGames ? "lg:grid-cols-3" : "sm:grid-cols-2"}`}>
      {cards.map(({ id, title, hint }) => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          data-testid={`game-mode-${id}`}
          className="flex flex-col items-center rounded-lg border border-amber-700/50 bg-stone-950/70 px-6 py-8 text-center transition hover:border-amber-400 hover:bg-amber-950/40 focus-visible:border-amber-400 focus-visible:outline-none"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SPRITES[id]} alt="" className="mb-4 h-32 w-32 object-contain" />
          <span className="text-xl font-black uppercase tracking-wider text-amber-200">{t(title)}</span>
          <span className="mt-2 max-w-sm text-sm leading-6 text-amber-100/70">{t(hint)}</span>
        </button>
      ))}
    </div>
  );
}
