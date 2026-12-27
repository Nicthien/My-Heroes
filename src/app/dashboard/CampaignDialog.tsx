"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { CornerOrnaments, ParchmentBackground, goldText, ornateFramePolished } from "@/components/game/hud/theme";
import { getArtifact } from "@/lib/game/artifacts";
import {
  CAMPAIGN_MISSIONS,
  CAMPAIGN_TITLE,
  campaignText,
  isMissionUnlocked,
  type CampaignBonus,
  type CampaignMission,
} from "@/lib/game/campaign";
import { FACTION_UNITS, resourceLabel, UNIT_RULES } from "@/lib/game/economy";
import { describeVictoryCondition } from "@/lib/game/victory";
import { localizedUnitLabel } from "@/lib/i18n/gameLabels";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { pickLocale } from "@/lib/i18n/localized";
import { localizedServerMessage } from "@/lib/i18n/serverMessages";
import type { Locale } from "@/lib/i18n/types";
import { FACTION_META } from "./factionMeta";

interface CampaignState {
  completed: Array<{ missionId: string; bestTurn: number }>;
  running: Record<string, string>;
}

const PRIMARY_BUTTON =
  "rounded-md border border-amber-400/60 bg-gradient-to-b from-amber-600 to-amber-800 px-6 py-2 font-black uppercase tracking-wider text-amber-50 shadow-[inset_0_0_0_1px_rgba(252,211,77,0.3)] transition hover:from-amber-500 hover:to-amber-700 disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY_BUTTON =
  "rounded-md border border-amber-700/40 bg-stone-950/70 px-5 py-2 text-sm font-bold uppercase tracking-wider text-amber-200/70 transition hover:border-amber-500/50 hover:text-amber-100 disabled:opacity-50";

function describeBonus(bonus: CampaignBonus, mission: CampaignMission, locale: Locale) {
  if (bonus.kind === "artifact") {
    const artifact = getArtifact(bonus.artifactId);
    return (locale === "en" ? artifact?.originalName : artifact?.name) ?? bonus.artifactId;
  }
  if (bonus.kind === "troops") {
    const unitType = FACTION_UNITS[mission.faction][bonus.tier - 1];
    return `+${bonus.count} ${localizedUnitLabel(unitType, UNIT_RULES[unitType].label, locale)}`;
  }
  return Object.entries(bonus.resources)
    .map(([key, amount]) => `+${amount} ${resourceLabel(key, locale)}`)
    .join(", ");
}

/** The solo campaign: choose a mission, read its briefing, pick a bonus, play. */
export function CampaignDialog({
  fetchWithAuth,
  onOpenGame,
  onClose,
}: {
  fetchWithAuth: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
  onOpenGame: (gameId: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const [state, setState] = useState<CampaignState | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [bonusId, setBonusId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetchWithAuth("/api/campaign");
        if (!response.ok) throw new Error(`campaign failed: ${response.status}`);
        const data = await response.json() as CampaignState;
        if (!cancelled) setState(data);
      } catch (loadError) {
        console.error(loadError);
        if (!cancelled) setError(t("campaign.loadFailed"));
      }
    })();
    return () => { cancelled = true; };
  }, [fetchWithAuth, t]);

  const completed = new Map((state?.completed ?? []).map((item) => [item.missionId, item.bestTurn]));
  const wonIds = new Set(completed.keys());
  // By default, the first mission still to win.
  const mission = CAMPAIGN_MISSIONS.find((item) => item.id === picked)
    ?? CAMPAIGN_MISSIONS.find((item) => !wonIds.has(item.id))
    ?? CAMPAIGN_MISSIONS[0];
  const bonus = mission.bonuses.find((item) => item.id === bonusId) ?? mission.bonuses[0];
  const runningGameId = state?.running[mission.id];

  const start = async () => {
    setStarting(true);
    setError("");
    try {
      const created = await fetchWithAuth("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${t("campaign.title")} — ${campaignText(mission.title, locale)}`,
          campaignMission: mission.id,
          campaignBonus: bonus.id,
        }),
      });
      const game = await created.json();
      if (!created.ok) {
        setError(localizedServerMessage(game?.error, locale) || t("dashboard.createGameFailed"));
        return;
      }
      const started = await fetchWithAuth(`/api/games/${game.id}/start`, { method: "POST" });
      // A game that did not start still opens on its waiting screen, with its own start button.
      if (!started.ok) console.error(`campaign start failed: ${started.status}`);
      onOpenGame(game.id);
    } catch (startError) {
      console.error(startError);
      setError(t("dashboard.createGameFailed"));
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6" onClick={onClose}>
      <div
        className={`relative ${ornateFramePolished} my-auto w-full max-w-4xl p-4 sm:p-6`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label={t("campaign.title")}
        data-testid="campaign-dialog"
      >
        <CornerOrnaments />
        <ParchmentBackground />
        <h2 className={`mb-4 text-xl font-black uppercase tracking-[0.2em] ${goldText}`}>
          {t("campaign.title")} <span className="text-sm font-bold text-amber-200/60">— {campaignText(CAMPAIGN_TITLE, locale)}</span>
        </h2>

        {!state ? (
          <p className="py-10 text-center text-sm text-amber-200/70">{error || t("common.loading")}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-[17rem_minmax(0,1fr)]">
            <ol className="space-y-1.5">
              {CAMPAIGN_MISSIONS.map((item, index) => {
                const unlocked = isMissionUnlocked(item.id, wonIds);
                const bestTurn = completed.get(item.id);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => { setPicked(item.id); setBonusId(null); setError(""); }}
                      aria-current={item.id === mission.id}
                      data-testid={`campaign-mission-${item.id}`}
                      className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        item.id === mission.id
                          ? "border-amber-400 bg-amber-900/30"
                          : "border-amber-700/30 bg-stone-950/60 enabled:hover:border-amber-500/50"
                      }`}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-amber-600/50 text-sm font-black text-amber-200" aria-hidden>
                        {bestTurn !== undefined ? "✓" : unlocked ? index + 1 : "🔒"}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-amber-100">{campaignText(item.title, locale)}</span>
                        <span className="block text-[11px] text-amber-200/60">
                          {bestTurn !== undefined
                            ? t("campaign.wonIn", { n: bestTurn })
                            : state.running[item.id] ? t("campaign.running") : unlocked ? t("campaign.toPlay") : t("campaign.locked")}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div className="flex flex-col rounded-lg border border-amber-700/40 bg-stone-950/60 p-4">
              <div className="flex items-start gap-3">
                <Image src={`/assets/sprites/map/town-${mission.faction}.webp`} alt="" width={72} height={72} unoptimized className="h-[72px] w-[72px] shrink-0 object-contain" style={{ imageRendering: "pixelated" }} />
                <div>
                  <h3 className="text-lg font-black text-amber-100">{campaignText(mission.title, locale)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-amber-100/85">{campaignText(mission.briefing, locale)}</p>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-amber-200/60">{t("campaign.objective")}</dt>
                <dd className="font-semibold text-amber-100">{describeVictoryCondition(mission.victory, locale)}</dd>
                <dt className="text-amber-200/60">{t("campaign.yourFaction")}</dt>
                <dd className="font-semibold text-amber-100">{factionLabel(mission.faction, locale)}</dd>
                <dt className="text-amber-200/60">{t("campaign.enemies")}</dt>
                <dd className="font-semibold text-amber-100">{mission.enemies.map((enemy) => `${enemy.name} (${factionLabel(enemy.faction, locale)})`).join(", ")}</dd>
                <dt className="text-amber-200/60">{t("create.aiDifficulty")}</dt>
                <dd className="font-semibold text-amber-100">{t(`create.aiDifficulty.${mission.aiDifficulty}`)}</dd>
              </dl>

              <div id="campaign-bonus-label" className="mb-1.5 mt-4 text-xs font-bold uppercase tracking-wider text-amber-200/80">{t("campaign.bonus")}</div>
              <div role="radiogroup" aria-labelledby="campaign-bonus-label" className="grid gap-2 sm:grid-cols-3">
                {mission.bonuses.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={item.id === bonus.id}
                    onClick={() => setBonusId(item.id)}
                    className={`rounded-md border px-2 py-2 text-sm font-bold transition ${
                      item.id === bonus.id
                        ? "border-amber-300 bg-amber-900/70 text-amber-50"
                        : "border-amber-700/40 bg-black/40 text-amber-200/70 hover:border-amber-500/60"
                    }`}
                  >
                    {describeBonus(item, mission, locale)}
                  </button>
                ))}
              </div>

              {error && <p role="alert" className="mt-3 text-sm font-bold text-red-300">{error}</p>}
              <div className="mt-auto flex flex-wrap justify-end gap-3 pt-5">
                <button type="button" onClick={onClose} className={SECONDARY_BUTTON}>{t("common.close")}</button>
                {runningGameId && (
                  <button type="button" onClick={start} disabled={starting} className={SECONDARY_BUTTON}>{t("campaign.restart")}</button>
                )}
                <button
                  type="button"
                  onClick={runningGameId ? () => onOpenGame(runningGameId) : start}
                  disabled={starting}
                  className={PRIMARY_BUTTON}
                  data-testid="campaign-play"
                >
                  {starting ? t("campaign.starting") : runningGameId ? t("campaign.resume") : t("campaign.play")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function factionLabel(faction: string, locale: Locale) {
  const meta = FACTION_META[faction];
  return meta ? pickLocale(meta.label, meta.labelEn, locale) : faction;
}
