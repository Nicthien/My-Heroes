// Scholar: two meeting heroes teach each other the spells they know.
import { SPELLS_BY_ID, type SpellId } from "./spells";
import { getSkillLevelValue, type HeroSkills } from "./skills";

export interface ScholarHero {
  hasSpellBook?: boolean | null;
  knownSpellIds?: string[] | null;
  skills?: HeroSkills | Partial<Record<string, string>> | null;
}

/** Highest spell level the pair can exchange (Basic 2, Advanced 3, Expert 4); 0 without Scholar. */
export function getScholarSpellLevel(a: ScholarHero, b: ScholarHero): number {
  const rank = Math.max(
    getSkillLevelValue(a.skills as HeroSkills, "scholar"),
    getSkillLevelValue(b.skills as HeroSkills, "scholar"),
  );
  return rank > 0 ? rank + 1 : 0;
}

/** Spells `student` can learn from `teacher`, limited by its own Wisdom like at a mage guild. */
export function getScholarLessons(student: ScholarHero, teacher: ScholarHero): string[] {
  if (student.hasSpellBook === false || teacher.hasSpellBook === false) return [];
  const wisdomLimit = 2 + getSkillLevelValue(student.skills as HeroSkills, "wisdom");
  const maxLevel = Math.min(wisdomLimit, getScholarSpellLevel(student, teacher));
  const known = new Set(student.knownSpellIds ?? []);
  return (teacher.knownSpellIds ?? []).filter((id) => {
    const spell = SPELLS_BY_ID[id as SpellId];
    return Boolean(spell) && !known.has(id) && spell.level <= maxLevel;
  });
}
