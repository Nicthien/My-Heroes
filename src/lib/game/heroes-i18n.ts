import type { Locale } from "@/lib/i18n/types";

import { SKILL_DEFINITIONS } from "./skills";
import { localizedSkillLabel } from "./skills-i18n";
import {
  getCreatureSpecialtyBonus,
  getSpecialtyEffect,
  getSpecialtyWarMachines,
  getSpellSpecialtyPower,
} from "./specialties";

// FR → EN for the finite vocabulary of hero specialties (FR source in heroes.ts).
const HERO_SPECIALTY_EN: Record<string, string> = {
  "Animation des morts": "Animate Dead",
  "Anneau de glace": "Frost Ring",
  "Apprentissage": "Learning",
  "Archers": "Archers",
  "Armurier": "Armorer",
  "Baliste": "Ballista",
  "Basilics": "Basilisks",
  "Beholders": "Beholders",
  "Boule de feu": "Fireball",
  "Béhémoths": "Behemoths",
  "Bénédiction": "Bless",
  "Cavaliers": "Cavaliers",
  "Chance": "Luck",
  "Chevaliers noirs": "Black Knights",
  "Chevaucheurs de loups": "Wolf Riders",
  "Chiens de l'enfer": "Hell Hounds",
  "Cristaux": "Crystals",
  "Cyclopes": "Cyclopes",
  "Dendroïdes": "Dendroids",
  "Diables des fosses": "Pit Fiends",
  "Diablotins": "Imps",
  "Domaines": "Estates",
  "Dragons": "Dragons",
  "Démons": "Demons",
  "Efreets": "Efreet",
  "Elfes": "Elves",
  "Faiblesse": "Weakness",
  "Flèche magique": "Magic Arrow",
  "Foudre en chaîne": "Chain Lightning",
  "Gargouilles": "Gargoyles",
  "Gemmes": "Gems",
  "Gnolls": "Gnolls",
  "Gobelins": "Goblins",
  "Gogs": "Gogs",
  "Golems": "Golems",
  "Gorgones": "Gorgons",
  "Griffons": "Griffins",
  "Génies": "Genies",
  "Harpies": "Harpies",
  "Hommes-lézards": "Lizardmen",
  "Hypnose": "Hypnotize",
  "Hâte": "Haste",
  "Brasier abyssal": "Abyssal Blaze",
  "Intelligence": "Intelligence",
  "Liches": "Liches",
  "Licornes": "Unicorns",
  "Logistique": "Logistics",
  "Mages": "Mages",
  "Magie du feu": "Fire Magic",
  "Manticores": "Manticores",
  "Mercure": "Mercury",
  "Minotaures": "Minotaurs",
  "Moines": "Monks",
  "Morts-vivants": "Undead",
  "Mouches serpents": "Serpent Flies",
  "Mur de feu": "Fire Wall",
  "Mysticisme": "Mysticism",
  "Nagas": "Nagas",
  "Nains": "Dwarves",
  "Navigation": "Navigation",
  "Nécromancie": "Necromancy",
  "Offensive": "Offense",
  "Ogres": "Ogres",
  "Or": "Gold",
  "Orcs": "Orcs",
  "Peau de pierre": "Stone Skin",
  "Pluie de météores": "Meteor Shower",
  "Pourfendeur": "Slayer",
  "Premiers secours": "First Aid",
  "Prière": "Prayer",
  "Précision": "Precision",
  "Pégases": "Pegasi",
  "Rayon perturbateur": "Disrupting Ray",
  "Rocs": "Rocs",
  "Résistance": "Resistance",
  "Résurrection": "Resurrection",
  "Soif de sang": "Bloodlust",
  "Soin": "Cure",
  "Sorcellerie": "Sorcery",
  "Soufre": "Sulfur",
  "Spectres": "Spectres",
  "Squelettes": "Skeletons",
  "Tir à l'arc": "Archery",
  "Trait de glace": "Ice Bolt",
  "Troglodytes": "Troglodytes",
  "Vague mortelle": "Death Ripple",
  "Vampires": "Vampires",
  "Wyvernes": "Wyverns",
  "Éclaireurs": "Scouts",
  "Élémentaires d'eau": "Water Elementals",
  "Élémentaires de feu": "Fire Elementals",
  "Élémentaires de terre": "Earth Elementals",
  "Élémentaires psychiques": "Psychic Elementals",
  "Épéistes": "Swordsmen",
  "Œil d'aigle": "Eagle Eye",
};

const SCHOOL_LABELS = {
  fr: { fire: "du feu", water: "de l'eau", earth: "de la terre", air: "de l'air" },
  en: { fire: "fire", water: "water", earth: "earth", air: "air" },
};

const RESOURCE_LABELS = {
  fr: { gold: "or", wood: "bois", ore: "minerai", mercury: "mercure", crystals: "cristal", gems: "gemme", sulfur: "soufre" },
  en: { gold: "gold", wood: "wood", ore: "ore", mercury: "mercury", crystals: "crystal", gems: "gem", sulfur: "sulfur" },
};

/** One-line effect of a specialty at the given hero level. */
export function specialtyDescription(specialty: string, heroLevel: number, locale: Locale): string {
  const effect = getSpecialtyEffect(specialty);
  if (!effect) return "";
  const en = locale === "en";
  if (effect.kind === "creature") {
    const bonus = getCreatureSpecialtyBonus(specialty, heroLevel, effect.units[0]);
    return en
      ? `+${bonus} attack and defense for these creatures and their upgrades. Grows with level.`
      : `+${bonus} en attaque et en défense pour ces créatures et leurs améliorations. Augmente avec le niveau.`;
  }
  if (effect.kind === "resource") {
    const label = RESOURCE_LABELS[en ? "en" : "fr"][effect.resource];
    return en ? `+${effect.amount} ${label} per day.` : `+${effect.amount} ${label} par jour.`;
  }
  if (effect.kind === "skill") {
    const definition = SKILL_DEFINITIONS.find((item) => item.id === effect.skill);
    const label = localizedSkillLabel(effect.skill, definition?.label ?? effect.skill, locale);
    const ballista = getSpecialtyWarMachines(specialty) ? (en ? " Recruited with a ballista." : " Recruté avec une baliste.") : "";
    return (en
      ? `${label} counts as one rank higher than learned (Expert at most).`
      : `${label} compte un rang de plus que celui appris (Expert au maximum).`) + ballista;
  }
  if (effect.kind === "school") {
    const power = getSpellSpecialtyPower(specialty, heroLevel, { id: "", school: effect.school });
    const school = SCHOOL_LABELS[en ? "en" : "fr"][effect.school];
    return en
      ? `Casts ${school} spells with +${power} power and one more mastery rank.`
      : `Lance les sorts ${school} avec +${power} en puissance et un rang de maîtrise de plus.`;
  }
  const power = getSpellSpecialtyPower(specialty, heroLevel, { id: effect.spellId, school: "" });
  return en
    ? `Casts this spell with +${power} power and one more mastery rank.`
    : `Lance ce sort avec +${power} en puissance et un rang de maîtrise de plus.`;
}

export function localizedSpecialty(specialty: string, locale: Locale): string {
  return locale === "en" ? HERO_SPECIALTY_EN[specialty] ?? specialty : specialty;
}
