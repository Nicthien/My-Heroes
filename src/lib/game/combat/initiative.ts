type InitiativeUnit = { id: string; side: "attacker" | "defender"; speed: number };

/** Stable pseudo-random draw (FNV-1a with a final mix) of a unit for one round. */
function drawInitiative(unitId: string, round: number): number {
  let hash = 0x811c9dc5;
  for (const char of `${round}:${unitId}`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * Order of play of a round: fastest first. Units of the same speed draw their place
 * again every round, so that neither side keeps the first strike for a whole combat.
 * The draw only depends on the unit and the round: the server, the turn bar and the
 * combat previews all get the same order.
 */
export function orderByInitiative<T extends InitiativeUnit>(units: T[], round: number): T[] {
  return units
    .map((unit) => ({ unit, draw: drawInitiative(unit.id, round) }))
    .sort((a, b) => b.unit.speed - a.unit.speed || a.draw - b.draw)
    .map(({ unit }) => unit);
}
