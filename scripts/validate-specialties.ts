// Validates hero specialties, Learning/Scholar, week events and AI difficulty.
// Run: npm run validate:specialties
import assert from "node:assert/strict";
import { getAiGrowthMultiplier, getAiIncomeMultiplier, normalizeDifficulty } from "../src/lib/game/ai/difficulty";
import { DIFFICULTY_PROFILES } from "../src/lib/game/ai/context";
import { AI_PERSONALITIES, mergeDifficultyProfile } from "../src/lib/game/ai/strategy/personality";
import { autoResolveCombat } from "../src/lib/game/combat/autoResolve";
import { createCombatBoard } from "../src/lib/game/combat/persistent";
import { getAttackDefenseMultiplier } from "../src/lib/game/combat/rules";
import { applySpellSpecialty } from "../src/lib/game/combat/spells";
import { HERO_ROSTER } from "../src/lib/game/heroes";
import { specialtyDescription } from "../src/lib/game/heroes-i18n";
import { getScholarLessons, getScholarSpellLevel } from "../src/lib/game/scholar";
import { getLearningPercent } from "../src/lib/game/skills";
import { getHeroMaxMana, getSpell } from "../src/lib/game/spells";
import {
  getCreatureSpecialtyBonus,
  getSpecialtyEffect,
  getSpecialtyIncome,
  getSpecialtyStartingSpells,
  getSpecialtyWarMachines,
  withSpecialtySkills,
} from "../src/lib/game/specialties";
import { UnitType } from "../src/lib/game/types";
import {
  WEEK_EVENT_IDS,
  applyWeekEventToGold,
  applyWeekEventToGrowth,
  applyWeekEventToMine,
  getWeekEvent,
} from "../src/lib/game/week-events";

let failures = 0;
function test(name: string, run: () => void) {
  try {
    run();
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`  FAIL  ${name}\n${(error as Error).message}`);
  }
}

const roster = Object.values(HERO_ROSTER).flat();
const pikemen = (count: number) => [
  { id: `p${count}`, unitType: UnitType.PIKEMAN, count, health: count * 10, maxHealth: 10, position: 0 },
];

test("every roster specialty has an effect and a description", () => {
  assert.ok(roster.length > 50);
  for (const hero of roster) {
    const effect = getSpecialtyEffect(hero.specialty);
    assert.ok(effect, `${hero.name}: ${hero.specialty}`);
    assert.ok(specialtyDescription(hero.specialty, 1, "fr"), hero.specialty);
    assert.ok(specialtyDescription(hero.specialty, 1, "en"), hero.specialty);
    if (effect.kind === "creature") {
      assert.ok(effect.units.length >= 1 && effect.units.length <= 21, `${hero.specialty}: ${effect.units.length} units`);
      if (hero.specialty !== "Dragons") assert.ok(effect.units.length <= 4, `${hero.specialty}: ${effect.units}`);
    }
    if (effect.kind === "spell") {
      const spell = getSpell(effect.spellId as never);
      assert.ok(spell?.implemented && spell.context === "combat", `${hero.specialty}: ${effect.spellId}`);
    }
  }
});

test("skill specialty is one rank above the learned skill, Expert at most", () => {
  assert.equal(withSpecialtySkills({}, "Logistique").logistics, "basic");
  assert.equal(withSpecialtySkills({ logistics: "basic" }, "Logistique").logistics, "advanced");
  assert.equal(withSpecialtySkills({ logistics: "expert" }, "Logistique").logistics, "expert");
  const learned = { archery: "basic" };
  assert.deepEqual(withSpecialtySkills(learned, "Logistique"), { archery: "basic", logistics: "basic" });
  assert.deepEqual(learned, { archery: "basic" });
  assert.ok(getHeroMaxMana({ knowledge: 4, specialty: "Intelligence" }) > getHeroMaxMana({ knowledge: 4 }));
  assert.equal(getLearningPercent({ learning: "expert" }), 15);
});

test("creature specialty grows with level and only helps its own line", () => {
  assert.equal(getCreatureSpecialtyBonus("Archers", 1, UnitType.ARCHER), 1);
  assert.equal(getCreatureSpecialtyBonus("Archers", 6, UnitType.ARCHER), 3);
  assert.equal(getCreatureSpecialtyBonus("Archers", 60, UnitType.ARCHER), 6);
  assert.equal(getCreatureSpecialtyBonus("Archers", 6, UnitType.PIKEMAN), 0);
});

test("creature specialty reaches the combat board and the damage", () => {
  const board = createCombatBoard(
    { id: "a", playerId: "p1", attack: 1, defense: 1, specialty: "Griffons", level: 6, armies: [{ ...pikemen(10)[0], unitType: UnitType.GRIFFIN }] },
    { id: "d", playerId: "p2", attack: 1, defense: 1, armies: pikemen(10) },
  );
  const { units, sideStats } = board.boardState;
  const griffin = units.find((unit) => unit.unitType === UnitType.GRIFFIN)!;
  const target = units.find((unit) => unit.unitType === UnitType.PIKEMAN)!;
  assert.equal(griffin.specialtyBonus, 3);
  assert.equal(target.specialtyBonus, undefined);
  const multiplier = (bonus: number) =>
    getAttackDefenseMultiplier({ ...griffin, specialtyBonus: bonus }, target, sideStats.attacker, sideStats.defender);
  assert.ok(multiplier(3) > multiplier(0));
});

test("creature specialty lowers losses in automatic combat", () => {
  const defender = { id: "d", attack: 1, defense: 1, armies: pikemen(30) };
  const army = [{ ...pikemen(30)[0], unitType: UnitType.GRIFFIN, health: 750, maxHealth: 25 }];
  const losses = (specialty: string | null) => {
    let total = 0;
    for (let i = 0; i < 40; i += 1) {
      const result = autoResolveCombat({ id: "a", attack: 1, defense: 1, specialty, level: 12, armies: army }, defender);
      assert.equal(result.winnerHeroId, "a");
      total += result.winnerLossRatio;
    }
    return total;
  };
  assert.ok(losses("Griffons") < losses(null));
});

test("spell specialties add power and mastery to their spell only", () => {
  const caster = { spellPower: 2, specialty: "Boule de feu", level: 3 } as never;
  const boosted = applySpellSpecialty(caster, getSpell("fireball")!);
  assert.equal(boosted.spellPower, 5);
  assert.equal(boosted.masteryBonus, 1);
  assert.equal(applySpellSpecialty(caster, getSpell("ice_bolt")!).spellPower, 2);
  assert.deepEqual(getSpecialtyStartingSpells("Boule de feu"), ["fireball"]);
});

test("resource and ballista specialties", () => {
  assert.deepEqual(getSpecialtyIncome("Or"), { gold: 350 });
  assert.deepEqual(getSpecialtyIncome("Logistique"), {});
  assert.deepEqual(getSpecialtyWarMachines("Baliste"), { ballista: true });
});

test("Scholar respects its rank and the student's Wisdom", () => {
  const teacher = { hasSpellBook: true, knownSpellIds: ["magic_arrow", "destroy_undead", "chain_lightning"], skills: { scholar: "basic" } };
  const student = { hasSpellBook: true, knownSpellIds: [], skills: {} };
  assert.equal(getScholarSpellLevel(student, student), 0);
  assert.deepEqual(getScholarLessons(student, student), []);
  assert.deepEqual(getScholarLessons(student, teacher), ["magic_arrow"]);
  const expert = { ...teacher, skills: { scholar: "expert" } };
  assert.deepEqual(getScholarLessons(student, expert), ["magic_arrow"]);
  assert.deepEqual(getScholarLessons({ ...student, skills: { wisdom: "advanced" } }, expert), teacher.knownSpellIds);
});

test("week events are stable, calm on week 1, and all of them happen", () => {
  const seen = new Set<string>();
  for (let game = 0; game < 40; game += 1) {
    assert.equal(getWeekEvent(`g${game}`, 7), "calm");
    for (let week = 2; week <= 12; week += 1) {
      const first = (week - 1) * 7 + 1;
      const event = getWeekEvent(`g${game}`, first);
      assert.equal(getWeekEvent(`g${game}`, first + 6), event);
      seen.add(event);
    }
  }
  assert.equal(seen.size, WEEK_EVENT_IDS.length);
});

test("week event effects", () => {
  assert.equal(applyWeekEventToGrowth("abundance", UnitType.PIKEMAN, 14), 21);
  assert.equal(applyWeekEventToGrowth("militia", UnitType.PIKEMAN, 14), 28);
  assert.equal(applyWeekEventToGrowth("legends", UnitType.PIKEMAN, 14), 14);
  assert.equal(applyWeekEventToGrowth("legends", UnitType.ANGEL, 1), 2);
  assert.equal(applyWeekEventToGrowth("plague", UnitType.ANGEL, 1), 1);
  assert.deepEqual(applyWeekEventToMine("miners", { wood: 2, gold: 1000 }), { wood: 3, gold: 1000 });
  assert.equal(applyWeekEventToGold("gold", 1000), 1250);
  assert.equal(applyWeekEventToGold("calm", 1000), 1000);
});

test("a harder AI is bolder whatever its personality", () => {
  for (const personality of AI_PERSONALITIES) {
    const [simple, normal, hard] = (["simple", "normal", "hard"] as const).map((level) =>
      mergeDifficultyProfile(DIFFICULTY_PROFILES[level], personality, level),
    );
    assert.ok(simple.aggressionWeight < normal.aggressionWeight && normal.aggressionWeight < hard.aggressionWeight, personality);
    assert.ok(simple.humanPowerRatio >= normal.humanPowerRatio && normal.humanPowerRatio >= hard.humanPowerRatio, personality);
    assert.ok(hard.humanPowerRatio >= 1 && hard.neutralPowerRatio >= 1, personality);
    assert.ok(simple.threatWeight > hard.threatWeight, personality);
  }
});

test("only a hard AI gets an economic bonus", () => {
  assert.equal(getAiIncomeMultiplier({ isAi: true, aiDifficulty: "hard" }), 1.25);
  assert.equal(getAiGrowthMultiplier({ isAi: true, aiDifficulty: "hard" }), 1.25);
  assert.equal(getAiIncomeMultiplier({ isAi: true, aiDifficulty: "normal" }), 1);
  assert.equal(getAiIncomeMultiplier({ isAi: false, aiDifficulty: "hard" }), 1);
  assert.equal(normalizeDifficulty("nightmare"), "simple");
});

if (failures > 0) process.exit(1);
console.log("Specialties validation passed.");
