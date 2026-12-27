// Hero specialties: maps every specialty label of HERO_ROSTER (stored as-is in
// `heroes.specialty`) to a gameplay effect. Pure module, shared by the server
// (combat, daily reset, XP) and the client (income display, hero panel).
import { getCreature } from "./creature-catalog";
import { SKILL_LEVEL_VALUES, type HeroSkills, type SkillId, type SkillLevel } from "./skills";
import { UnitType, type Resources } from "./types";

export type SpecialtySchool = "fire" | "water" | "earth" | "air";

export type SpecialtyEffect =
  | { kind: "creature"; units: UnitType[] }
  | { kind: "skill"; skill: SkillId }
  | { kind: "resource"; resource: keyof Resources; amount: number }
  | { kind: "spell"; spellId: string }
  | { kind: "school"; school: SpecialtySchool };

const MAX_CREATURE_BONUS = 6;
const skill = (id: SkillId): SpecialtyEffect => ({ kind: "skill", skill: id });
const spell = (spellId: string): SpecialtyEffect => ({ kind: "spell", spellId });
const resource = (key: keyof Resources, amount: number): SpecialtyEffect => ({ kind: "resource", resource: key, amount });

/** A creature line covers its base unit and every upgrade (same faction and tier). */
function creature(...bases: UnitType[]): SpecialtyEffect {
  const lines = new Set(bases.map((unit) => lineKey(unit)));
  return { kind: "creature", units: Object.values(UnitType).filter((unit) => lines.has(lineKey(unit))) };
}

function lineKey(unit: UnitType): string {
  const entry = getCreature(unit);
  // getCreature() falls back to another entry for machines and the King.
  return entry.type === unit && entry.group !== "neutral" ? `${entry.group}:${entry.tier}` : unit;
}

const SPECIALTY_EFFECTS: Record<string, SpecialtyEffect> = {
  // Skills
  "Apprentissage": skill("learning"),
  "Armurier": skill("armorer"),
  "Baliste": skill("artillery"),
  "Chance": skill("luck"),
  "Domaines": skill("estates"),
  "Éclaireurs": skill("scouting"),
  "Intelligence": skill("intelligence"),
  "Logistique": skill("logistics"),
  "Mysticisme": skill("mysticism"),
  "Navigation": skill("navigation"),
  "Nécromancie": skill("necromancy"),
  "Offensive": skill("offense"),
  "Œil d'aigle": skill("eagle_eye"),
  "Premiers secours": skill("first_aid"),
  "Résistance": skill("resistance"),
  "Sorcellerie": skill("sorcery"),
  "Tir à l'arc": skill("archery"),
  // Resources
  "Or": resource("gold", 350),
  "Mercure": resource("mercury", 1),
  "Soufre": resource("sulfur", 1),
  "Cristaux": resource("crystals", 1),
  "Gemmes": resource("gems", 1),
  // Magic
  "Magie du feu": { kind: "school", school: "fire" },
  "Animation des morts": spell("animate_dead"),
  "Anneau de glace": spell("frost_ring"),
  "Bénédiction": spell("bless"),
  "Boule de feu": spell("fireball"),
  "Brasier abyssal": spell("inferno"),
  "Faiblesse": spell("weakness"),
  "Flèche magique": spell("magic_arrow"),
  "Foudre en chaîne": spell("chain_lightning"),
  "Hâte": spell("haste"),
  "Hypnose": spell("hypnotize"),
  "Mur de feu": spell("fire_wall"),
  "Peau de pierre": spell("stone_skin"),
  "Pluie de météores": spell("meteor_shower"),
  "Pourfendeur": spell("slayer"),
  "Précision": spell("precision"),
  "Prière": spell("prayer"),
  "Rayon perturbateur": spell("disrupting_ray"),
  "Résurrection": spell("resurrection"),
  "Soif de sang": spell("bloodlust"),
  "Soin": spell("cure"),
  "Trait de glace": spell("ice_bolt"),
  "Vague mortelle": spell("death_ripple"),
  // Creatures
  "Archers": creature(UnitType.ARCHER),
  "Basilics": creature(UnitType.BASILISK),
  "Beholders": creature(UnitType.BEHOLDER),
  "Béhémoths": creature(UnitType.BEHEMOTH),
  "Cavaliers": creature(UnitType.CAVALIER),
  "Chevaliers noirs": creature(UnitType.BLACK_KNIGHT),
  "Chevaucheurs de loups": creature(UnitType.WOLF_RIDER),
  "Chiens de l'enfer": creature(UnitType.HELL_HOUND),
  "Cyclopes": creature(UnitType.CYCLOPS),
  "Démons": creature(UnitType.DEMON),
  "Dendroïdes": creature(UnitType.DENDROID),
  "Diables des fosses": creature(UnitType.PIT_FIEND),
  "Diablotins": creature(UnitType.IMP),
  "Dragons": creature(
    UnitType.GREEN_DRAGON, UnitType.RED_DRAGON, UnitType.BONE_DRAGON,
    UnitType.FAERIE_DRAGON, UnitType.RUST_DRAGON, UnitType.CRYSTAL_DRAGON, UnitType.AZURE_DRAGON,
  ),
  "Efreets": creature(UnitType.EFREET),
  "Élémentaires d'eau": creature(UnitType.WATER_ELEMENTAL),
  "Élémentaires de feu": creature(UnitType.FIRE_ELEMENTAL),
  "Élémentaires de terre": creature(UnitType.EARTH_ELEMENTAL),
  "Élémentaires psychiques": creature(UnitType.PSYCHIC_ELEMENTAL),
  "Elfes": creature(UnitType.WOOD_ELF),
  "Épéistes": creature(UnitType.SWORDSMAN),
  "Gargouilles": creature(UnitType.GARGOYLE),
  "Génies": creature(UnitType.GENIE),
  "Gnolls": creature(UnitType.GNOLL),
  "Gobelins": creature(UnitType.GOBLIN),
  "Gogs": creature(UnitType.GOG),
  "Golems": creature(UnitType.GOLEM),
  "Gorgones": creature(UnitType.GORGON),
  "Griffons": creature(UnitType.GRIFFIN),
  "Harpies": creature(UnitType.HARPY),
  "Hommes-lézards": creature(UnitType.LIZARDMAN),
  "Liches": creature(UnitType.LICH),
  "Licornes": creature(UnitType.UNICORN),
  "Mages": creature(UnitType.MAGE),
  "Manticores": creature(UnitType.MANTICORE),
  "Minotaures": creature(UnitType.MINOTAUR),
  "Moines": creature(UnitType.MONK),
  "Morts-vivants": creature(UnitType.WALKING_DEAD),
  "Mouches serpents": creature(UnitType.SERPENT_FLY),
  "Nagas": creature(UnitType.NAGA),
  "Nains": creature(UnitType.DWARF),
  "Ogres": creature(UnitType.OGRE),
  "Orcs": creature(UnitType.ORC),
  "Pégases": creature(UnitType.PEGASUS),
  "Rocs": creature(UnitType.ROC),
  "Spectres": creature(UnitType.WIGHT),
  "Squelettes": creature(UnitType.SKELETON),
  "Troglodytes": creature(UnitType.TROGLODYTE),
  "Vampires": creature(UnitType.VAMPIRE),
  "Wyvernes": creature(UnitType.WYVERN),
};

export function getSpecialtyEffect(specialty: string | null | undefined): SpecialtyEffect | null {
  return specialty ? SPECIALTY_EFFECTS[specialty] ?? null : null;
}

/**
 * Skills as they count for gameplay effects: a skill specialty is worth one rank
 * more than what the hero learned (Expert at most). Never store the result nor use
 * it for level-up choices, which must keep working on the learned skills.
 */
export function withSpecialtySkills(
  skills: Partial<Record<string, string>> | null | undefined,
  specialty: string | null | undefined,
): HeroSkills {
  const learned = (skills ?? {}) as HeroSkills;
  const effect = getSpecialtyEffect(specialty);
  if (effect?.kind !== "skill") return learned;
  const current = learned[effect.skill];
  const rank = Math.min(3, (current ? SKILL_LEVEL_VALUES[current] : 0) + 1);
  const level: SkillLevel = rank === 3 ? "expert" : rank === 2 ? "advanced" : "basic";
  return { ...learned, [effect.skill]: level };
}

function growingBonus(base: number, level: number | null | undefined): number {
  return base + Math.floor(Math.max(1, Number(level ?? 1)) / 3);
}

/** Attack and defense granted to one stack by its hero's creature specialty. */
export function getCreatureSpecialtyBonus(
  specialty: string | null | undefined,
  level: number | null | undefined,
  unitType: UnitType | string,
): number {
  const effect = getSpecialtyEffect(specialty);
  if (effect?.kind !== "creature" || !effect.units.includes(unitType as UnitType)) return 0;
  return Math.min(MAX_CREATURE_BONUS, growingBonus(1, level));
}

/** Extra spell power when the hero casts the spell (or school) it specializes in. */
export function getSpellSpecialtyPower(
  specialty: string | null | undefined,
  level: number | null | undefined,
  cast: { id: string; school: string },
): number {
  const effect = getSpecialtyEffect(specialty);
  if (effect?.kind === "spell" && effect.spellId === cast.id) return growingBonus(2, level);
  if (effect?.kind === "school" && effect.school === cast.school) return growingBonus(1, level);
  return 0;
}

export function getSpecialtyIncome(specialty: string | null | undefined): Partial<Resources> {
  const effect = getSpecialtyEffect(specialty);
  return effect?.kind === "resource" ? { [effect.resource]: effect.amount } : {};
}

/** What a freshly recruited hero owns thanks to its specialty. */
export function getSpecialtyStartingSpells(specialty: string | null | undefined): string[] | null {
  const effect = getSpecialtyEffect(specialty);
  return effect?.kind === "spell" ? [effect.spellId] : null;
}

export function getSpecialtyWarMachines(specialty: string | null | undefined): { ballista: true } | null {
  const effect = getSpecialtyEffect(specialty);
  return effect?.kind === "skill" && effect.skill === "artillery" ? { ballista: true } : null;
}
