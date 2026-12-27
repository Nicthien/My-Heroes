import type { AiDifficulty } from "./types";

export const AI_DIFFICULTIES: AiDifficulty[] = ["simple", "normal", "hard"];

export function normalizeDifficulty(difficulty: unknown): AiDifficulty {
  return difficulty === "normal" || difficulty === "hard" ? difficulty : "simple";
}

/** Economic handicap of the AI, in percent. Only the hard level gets one. */
export const AI_HARD_INCOME_BONUS_PERCENT = 25;
export const AI_HARD_GROWTH_BONUS_PERCENT = 25;

type MaybeAi = { isAi?: boolean; aiDifficulty?: string | null };

export function getAiIncomeMultiplier(player: MaybeAi): number {
  return player.isAi && player.aiDifficulty === "hard" ? 1 + AI_HARD_INCOME_BONUS_PERCENT / 100 : 1;
}

export function getAiGrowthMultiplier(player: MaybeAi): number {
  return player.isAi && player.aiDifficulty === "hard" ? 1 + AI_HARD_GROWTH_BONUS_PERCENT / 100 : 1;
}
