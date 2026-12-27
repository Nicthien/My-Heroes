import { getArtifactSetPieces, getHeroArtifactSets, type ArtifactStatsBonus } from "@/lib/game/artifacts";
import type { Hero } from "@/lib/game/types";
import type { Locale } from "@/lib/i18n/types";
import type { TranslationKey } from "@/lib/i18n/translate";

type TFn = (key: TranslationKey, params?: Record<string, string | number>) => string;

const BONUS_KEYS: Record<keyof ArtifactStatsBonus, TranslationKey> = {
  attack: "bonus.attack",
  defense: "bonus.defense",
  spellPower: "bonus.spellPower",
  knowledge: "bonus.knowledge",
  morale: "bonus.morale",
  luck: "bonus.luck",
  movement: "bonus.movement",
  seaMovement: "bonus.seaMovement",
};

export function formatArtifactBonus(bonus: ArtifactStatsBonus, t: TFn): string {
  return Object.entries(bonus)
    .filter(([, value]) => value)
    .map(([key, value]) => `${t(BONUS_KEYS[key as keyof ArtifactStatsBonus])} ${Number(value) > 0 ? "+" : ""}${value}`)
    .join(", ");
}

/** Sets the hero has started to wear, with the bonuses reached and to come. */
export function ArtifactSets({ hero, t, locale }: { hero: Hero; t: TFn; locale: Locale }) {
  const sets = getHeroArtifactSets(hero);
  if (sets.length === 0) return null;
  return (
    <div className="mt-2 space-y-1" data-testid="artifact-sets">
      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">{t("hero.artifactSets")}</div>
      {sets.map(({ set, worn }) => (
        <div key={set.id} className="rounded-md border border-violet-500/35 bg-violet-950/25 px-2 py-1 text-[11px]">
          <div className="flex justify-between gap-2 font-bold text-violet-100">
            <span>{locale === "en" ? set.nameEn : set.name}</span>
            <span>{worn}/{getArtifactSetPieces(set.id).length}</span>
          </div>
          {set.tiers.map((tier) => (
            <div key={tier.pieces} className={worn >= tier.pieces ? "text-emerald-300" : "text-amber-100/50"}>
              {t("hero.artifactSetTier", { n: tier.pieces })} {formatArtifactBonus(tier.bonus, t)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
