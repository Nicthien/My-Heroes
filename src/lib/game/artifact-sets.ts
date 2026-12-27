import type { ArtifactStatsBonus } from "./artifacts";

/**
 * Artifact sets: wearing several pieces of the same set grants extra stats.
 * An artifact belongs to the set named by its `combo` field. Tiers add up, so
 * a hero wearing the full set gets every line below.
 */
export interface ArtifactSetTier {
  pieces: number;
  bonus: ArtifactStatsBonus;
}

export interface ArtifactSetDefinition {
  id: string;
  name: string;
  nameEn: string;
  tiers: ArtifactSetTier[];
}

export const ARTIFACT_SETS: readonly ArtifactSetDefinition[] = [
  {
    id: "armor_of_the_damned",
    name: "Parure du Damné",
    nameEn: "Regalia of the Damned",
    tiers: [
      { pieces: 2, bonus: { attack: 1, defense: 1 } },
      { pieces: 4, bonus: { attack: 2, defense: 2, spellPower: 2, knowledge: 2 } },
    ],
  },
  {
    id: "power_of_the_dragon_father",
    name: "Héritage du Drake",
    nameEn: "Legacy of the Drake",
    tiers: [
      { pieces: 2, bonus: { attack: 1, defense: 1 } },
      { pieces: 4, bonus: { attack: 1, defense: 1, morale: 1 } },
      { pieces: 6, bonus: { spellPower: 2, knowledge: 2, luck: 1 } },
      { pieces: 8, bonus: { attack: 4, defense: 4, spellPower: 4, knowledge: 4 } },
    ],
  },
  {
    id: "titans_thunder",
    name: "Furie du Colosse",
    nameEn: "Fury of the Colossus",
    tiers: [
      { pieces: 2, bonus: { attack: 1, defense: 1 } },
      { pieces: 4, bonus: { attack: 3, defense: 3, spellPower: 4, knowledge: 4 } },
    ],
  },
  {
    id: "angelic_alliance",
    name: "Concorde Céleste",
    nameEn: "Celestial Concord",
    tiers: [
      { pieces: 2, bonus: { morale: 1 } },
      { pieces: 4, bonus: { attack: 2, defense: 2, spellPower: 2, knowledge: 2 } },
      { pieces: 6, bonus: { attack: 4, defense: 4, spellPower: 4, knowledge: 4, luck: 1 } },
    ],
  },
];

export function getArtifactSet(id: string | undefined | null) {
  return ARTIFACT_SETS.find((set) => set.id === id) ?? null;
}
