"use client";

import { createPortal } from "react-dom";
import { describeQuestGoal, describeQuestReward, isQuestGoalMet, type Quest } from "@/lib/game/quests";
import { normalizeMapLevel } from "@/lib/game/map-levels";
import type { GameState, Player } from "@/lib/game/types";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { useGameStore } from "@/lib/stores/gameStore";
import { goldText, ornateFramePolished } from "./theme";

/** The viewer's own quests, unfinished ones first. */
export function getPlayerQuests(gameState: GameState, playerId: string | undefined): Quest[] {
  const log = playerId ? gameState.adventureVisits?.quests?.[playerId] : undefined;
  return Object.values(log ?? {}).sort((a, b) => Number(a.done) - Number(b.done));
}

function isReady(quest: Quest, gameState: GameState, player: Player) {
  const defeatedMonsterIds = new Set((gameState.neutralArmies ?? []).filter((army) => army.status !== "ACTIVE").map((army) => army.id));
  return player.heroes.some((hero) => isQuestGoalMet(quest.goal, {
    heroLevel: hero.level,
    heroArtifacts: hero.artifacts,
    resources: player.resources,
    mineCount: player.resourceBuildings.length,
    defeatedMonsterIds,
  }));
}

/** Journal of the quests handed out by the Seer's Huts. */
export function QuestLogModal({ gameState, player, onClose }: { gameState: GameState; player: Player; onClose: () => void }) {
  const { t, locale } = useI18n();
  if (typeof document === "undefined") return null;
  const quests = getPlayerQuests(gameState, player.id);

  const show = (target: { x: number; y: number; mapLevel: string }) => {
    const store = useGameStore.getState();
    store.setActiveMapLevel(normalizeMapLevel(target.mapLevel));
    store.focusTile(target.x, target.y);
    onClose();
  };
  const linkClass = "rounded border border-amber-600/50 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-100 hover:bg-amber-500/25";

  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose} data-testid="quest-log">
      <div className={`${ornateFramePolished} flex max-h-[85vh] w-full max-w-lg flex-col p-5`} onClick={(event) => event.stopPropagation()} role="dialog" aria-label={t("quest.title")}>
        <h2 className={`text-xl font-black uppercase tracking-[0.15em] ${goldText}`}>{t("quest.title")}</h2>
        <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
          {quests.length === 0 && <p className="text-sm text-amber-100/75">{t("quest.empty")}</p>}
          {quests.map((quest) => {
            const ready = !quest.done && isReady(quest, gameState, player);
            const goal = quest.goal;
            return (
              <div key={quest.buildingId} className={`rounded-lg border p-3 ${quest.done ? "border-stone-700/50 bg-black/20 opacity-65" : ready ? "border-emerald-500/60 bg-emerald-950/30" : "border-amber-700/40 bg-black/30"}`}>
                <p className="text-sm font-bold text-amber-50">{describeQuestGoal(goal, locale)}</p>
                <p className="mt-0.5 text-xs text-amber-200/75">{t("quest.reward", { reward: describeQuestReward(quest.reward, locale) })}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`mr-auto text-xs font-bold ${ready ? "text-emerald-300" : "text-amber-200/60"}`}>
                    {quest.done ? t("quest.done") : ready ? t("quest.ready") : t("quest.active")}
                  </span>
                  {!quest.done && goal.kind === "monster" && !ready && (
                    <button type="button" className={linkClass} onClick={() => show(goal)}>{t("quest.showTarget")}</button>
                  )}
                  {!quest.done && <button type="button" className={linkClass} onClick={() => show(quest)}>{t("quest.showHut")}</button>}
                </div>
              </div>
            );
          })}
        </div>
        <button type="button" onClick={onClose} className="mt-4 self-end rounded-md border border-amber-700/50 bg-stone-950/70 px-5 py-2 text-sm font-bold text-amber-100 hover:border-amber-400">
          {t("common.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
