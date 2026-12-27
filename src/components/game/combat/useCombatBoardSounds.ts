import { useEffect, useRef } from "react";
import { playSiegeImpact, playSpellCast } from "@/lib/audio/soundEffects";
import type { PersistentCombat } from "@/lib/game/types";

/** What can be heard from one board state to the next, besides moves and attacks. */
function getSoundCounters(combat: PersistentCombat) {
  const { spellCastsByRound, siege } = combat.boardState;
  return {
    combatId: combat.id,
    spells: Object.values(spellCastsByRound ?? {}).reduce((total, casts) => total + casts.length, 0),
    fortifications: siege
      ? [...siege.walls, siege.gate, ...siege.towers].reduce((total, part) => total + part.hp, 0)
      : 0,
  };
}

/** Plays the spell and siege sounds when the board changes; silent on the first state of a combat. */
export function useCombatBoardSounds(combat: PersistentCombat) {
  const previousRef = useRef(getSoundCounters(combat));

  useEffect(() => {
    const previous = previousRef.current;
    const current = getSoundCounters(combat);
    previousRef.current = current;
    if (previous.combatId !== current.combatId) return;
    if (current.spells > previous.spells) playSpellCast();
    if (current.fortifications < previous.fortifications) playSiegeImpact();
  }, [combat]);
}
