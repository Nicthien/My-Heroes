import { orderByInitiative } from "./initiative";
import { CombatBoardUnit, CombatEnvironment, CombatSide, CombatSideStatsSnapshot, CombatSummary, CombatTerrainFeature, Faction, Hero, UnitStack, UnitType } from "../types";
import { canRegenerateHealth, getUnitRule } from "../units";
import { autoResolveCombat, applyLossesToArmies } from "./autoResolve";
import {
  COMBAT_BASE_ROWS,
  COMBAT_COLS,
  COMBAT_ROWS,
  findHexPath,
  findMeleeApproach,
  getBlockedCombatCells,
  getHexDistance,
  getHexNeighbors,
  getOccupiedCombatCells,
  isInsideCombatCell,
  isTerrainBlocked,
} from "./movement";
import {
  applyDamageToStack,
  hasAdjacentEnemy,
  normalizeCombatUnit,
  rollCombatDamage,
  type ManualCombatActionType,
} from "./rules";
import { clampLuck } from "./luck";
import { getCreatureSpecialtyBonus, withSpecialtySkills } from "../specialties";
import { assignMoraleToBoard, refreshMoraleForRound, rollMorale, type MoraleContext } from "./morale";
import {
  applyMoatToUnit,
  closeGateIfClear,
  damageSiegeGateMelee,
  damageSiegeWithCatapult,
  findFirstMoatCellInPath,
  openGateForDefenderPath,
  refreshMoatPenalties,
  isSiegeLandingBlocked,
  type SiegeState,
} from "./siege";

export { COMBAT_BASE_ROWS, COMBAT_COLS, COMBAT_ROWS, getHexDistance, getHexNeighbors, isTerrainBlocked };

// First Aid Tent heal ranges by First Aid skill level (Shadow of Death rules):
// index 0 = no skill, 1 = basic, 2 = advanced, 3 = expert. The tent rolls a
// random amount within the range and restores only the top creature of the
// targeted stack (no resurrection).
const FIRST_AID_HEAL_RANGES: ReadonlyArray<readonly [number, number]> = [
  [1, 25],
  [40, 50],
  [60, 75],
  [80, 100],
];

export interface CombatParticipantSnapshot {
  id: string;
  playerId: string | null;
  heroId?: string | null;
  participantId?: string | null;
  attack: number;
  defense: number;
  skills?: CombatSideStatsSnapshot["skills"];
  morale?: number;
  luck?: number;
  /** Owner's faction, used to stamp the King's faction group on the board. */
  faction?: Faction | string | null;
  specialty?: string | null;
  level?: number | null;
  armies: UnitStack[];
}

export function createCombatBoard(
  attacker: CombatParticipantSnapshot,
  defender: CombatParticipantSnapshot,
  options: { environment?: CombatEnvironment; tacticsAdvance?: { attacker?: number; defender?: number } } = {}
) {
  const units: CombatBoardUnit[] = [];
  const attackerAdvance = Math.max(0, Math.min(3, options.tacticsAdvance?.attacker ?? 0));
  const defenderAdvance = Math.max(0, Math.min(3, options.tacticsAdvance?.defender ?? 0));
  const rowCount = getInitialCombatRows(attacker.armies.length, defender.armies.length);
  const terrain = createCombatTerrain(rowCount, options.environment);
  addUnits(units, attacker.armies, "attacker", attacker.playerId, attacker.heroId ?? (attacker.playerId ? attacker.id : null), attacker.participantId ?? null, getInitialColumns("attacker", attackerAdvance), 1, rowCount, terrain, attacker.luck, attacker.faction, attacker);
  addUnits(units, defender.armies, "defender", defender.playerId, defender.heroId ?? (defender.playerId ? defender.id : null), defender.participantId ?? null, getInitialColumns("defender", defenderAdvance), 1, rowCount, terrain, defender.luck, defender.faction, defender);
  assignMoraleToBoard(units, buildMoraleContext({ attacker, defender, environment: options.environment }));
  const turnQueue = buildTurnQueue(units, 1);
  const initialUnits = cloneCombatUnits(units);
  return {
    boardState: {
      units,
      initialUnits,
      terrain,
      sideStats: {
        attacker: snapshotSideStats(attacker),
        defender: snapshotSideStats(defender),
      },
    },
    turnQueue,
    currentUnitId: turnQueue[0] ?? null,
    currentPlayerId: units.find((unit) => unit.id === turnQueue[0])?.ownerPlayerId ?? null,
  };
}

function snapshotSideStats(participant: CombatParticipantSnapshot): CombatSideStatsSnapshot {
  return {
    attack: Number(participant.attack ?? 0),
    defense: Number(participant.defense ?? 0),
    skills: participant.skills ?? {},
  };
}

export function cloneCombatUnits(units: CombatBoardUnit[]) {
  return units.map((unit) => ({ ...unit }));
}

export function getCurrentCombatPlayerId(
  boardState: { units?: CombatBoardUnit[] } | null | undefined,
  currentUnitId: string | null | undefined,
  fallback: string | null | undefined = null
) {
  const actor = boardState?.units?.find((unit) => unit.id === currentUnitId);
  return actor ? actor.ownerPlayerId ?? null : fallback ?? null;
}

function addUnits(
  units: CombatBoardUnit[],
  armies: UnitStack[],
  side: CombatSide,
  ownerPlayerId: string | null,
  heroId: string | null,
  participantId: string | null,
  qColumns: number[],
  joinsRound: number,
  rowCount = COMBAT_BASE_ROWS,
  terrain: CombatTerrainFeature[] = [],
  luck = 0,
  faction: Faction | string | null = null,
  owner: { specialty?: string | null; level?: number | null } = {}
) {
  const preferredRows = Array.from({ length: rowCount }, (_, row) => row);
  armies.filter((army) => army.count > 0).forEach((army, index) => {
    const rule = getUnitRule(army.unitType);
    const lane = Math.floor(index / rowCount);
    const q = qColumns[Math.min(lane, qColumns.length - 1)];
    const r = findFreeRow(units, q, preferredRows[index % preferredRows.length], terrain, rowCount);
    const count = Math.max(0, Number(army.count ?? 0));
    const maxHealth = rule.health;
    const health = Math.max(0, Math.min(Number(army.health ?? count * maxHealth), count * maxHealth));
    const specialtyBonus = getCreatureSpecialtyBonus(owner.specialty, owner.level, army.unitType);
    units.push({
      ...army,
      count,
      health,
      maxHealth,
      side,
      ownerPlayerId,
      heroId,
      participantId,
      joinsRound,
      q,
      r,
      speed: rule.speed,
      minDamage: rule.minDamage,
      maxDamage: rule.maxDamage,
      ranged: Boolean(rule.ranged),
      shots: rule.shots ?? 0,
      hasRetaliated: false,
      retaliationsUsed: 0,
      defended: false,
      waited: false,
      luck: clampLuck(luck),
      luckTriggered: false,
      ...(specialtyBonus > 0 ? { specialtyBonus } : {}),
      // The King isn't a catalog creature: stamp its owner's faction so morale and
      // native-terrain logic treat it as that faction, not the Pikeman fallback.
      ...(army.unitType === UnitType.KING && faction ? { factionGroup: String(faction) } : {}),
    });
  });
}

export function addReinforcementUnits(params: {
  units: CombatBoardUnit[];
  terrain?: CombatTerrainFeature[];
  armies: UnitStack[];
  side: CombatSide;
  ownerPlayerId: string;
  heroId: string;
  participantId: string;
  joinsRound: number;
  faction?: Faction | string | null;
  specialty?: string | null;
  level?: number | null;
  moraleContext?: MoraleContext;
}) {
  const q = params.side === "attacker" ? 0 : COMBAT_COLS - 1;
  const rowCount = getReinforcementCombatRows(params.units, params.armies.length, q, params.terrain ?? []);
  addUnits(params.units, params.armies, params.side, params.ownerPlayerId, params.heroId, params.participantId, [q], params.joinsRound, rowCount, params.terrain ?? [], getHeroLuckForSide(params.side, params.moraleContext), params.faction ?? null, params);
  assignMoraleToBoard(params.units, params.moraleContext ?? {});
}

function buildMoraleContext(params: {
  attacker: CombatParticipantSnapshot;
  defender: CombatParticipantSnapshot;
  environment?: CombatEnvironment;
}): MoraleContext {
  return {
    attackerHeroMorale: params.attacker.morale ?? 0,
    defenderHeroMorale: params.defender.morale ?? 0,
    terrain: params.environment?.terrain,
  };
}

function getHeroLuckForSide(side: CombatSide, context: { attackerHeroLuck?: number; defenderHeroLuck?: number } = {}) {
  return clampLuck(side === "attacker" ? Number(context.attackerHeroLuck ?? 0) : Number(context.defenderHeroLuck ?? 0));
}

function getInitialCombatRows(attackerStackCount: number, defenderStackCount: number) {
  const maxStacks = Math.max(attackerStackCount, defenderStackCount);
  return maxStacks > COMBAT_BASE_ROWS * 2 ? COMBAT_ROWS : COMBAT_BASE_ROWS;
}

function getVisibleCombatRows(units: CombatBoardUnit[], terrain: CombatTerrainFeature[] = []) {
  const maxRow = [...units, ...terrain].reduce((max, item) => Math.max(max, Number(item.r ?? 0)), COMBAT_BASE_ROWS - 1);
  return Math.max(COMBAT_BASE_ROWS, Math.min(COMBAT_ROWS, maxRow + 1));
}

function getReinforcementCombatRows(units: CombatBoardUnit[], incomingStacks: number, q: number, terrain: CombatTerrainFeature[] = []) {
  const occupiedRows = new Set(units.filter((unit) => unit.count > 0 && unit.q === q).map((unit) => unit.r));
  const neededRows = occupiedRows.size + incomingStacks;
  return Math.max(getVisibleCombatRows(units, terrain), Math.min(COMBAT_ROWS, neededRows));
}

function getInitialColumns(side: CombatSide, advance: number) {
  return side === "attacker"
    ? [1 + advance, 0]
    : [COMBAT_COLS - 2 - advance, COMBAT_COLS - 1];
}

function findFreeRow(units: CombatBoardUnit[], q: number, preferredRow: number, terrain: CombatTerrainFeature[], rowCount = COMBAT_BASE_ROWS) {
  for (let offset = 0; offset < rowCount; offset++) {
    const candidates = [preferredRow + offset, preferredRow - offset];
    for (const r of candidates) {
      if (r < 0 || r >= rowCount) continue;
      if (!isTerrainBlocked(q, r, terrain) && !units.some((unit) => unit.q === q && unit.r === r)) return r;
    }
  }

  return Math.max(0, Math.min(rowCount - 1, preferredRow));
}

export function buildTurnQueue(units: CombatBoardUnit[], round = 1) {
  const ready = units
    .map(normalizeCombatUnit)
    .filter((unit) => unit.count > 0 && (unit.joinsRound ?? 1) <= round)
    .sort((a, b) => a.position - b.position);
  return orderByInitiative(ready, round).map((unit) => unit.id);
}

export function executeManualCombatAction(params: {
  units: CombatBoardUnit[];
  terrain?: CombatTerrainFeature[];
  turnQueue: string[];
  round: number;
  currentUnitId: string | null;
  action: { type: "MOVE" | "ATTACK" | "SHOOT" | "WAIT" | "DEFEND" | "HEAL"; q?: number; r?: number; targetUnitId?: string; targetSiegeId?: string };
  attackerStats: { attack: number; defense: number; skills?: Partial<Record<string, "basic" | "advanced" | "expert">> };
  defenderStats: { attack: number; defense: number; skills?: Partial<Record<string, "basic" | "advanced" | "expert">> };
  immortalHeroId?: string | null;
  moraleContext?: MoraleContext;
  siege?: SiegeState | null;
}) {
  const log: string[] = [];
  let didAct = false;
  let didWait = false;
  let deferredTurnQueue: string[] | null = null;
  const units = params.units.map((unit) => normalizeCombatUnit({ ...unit, luckTriggered: false, moraleTriggered: undefined }));
  let siege = closeGateIfClear(params.siege, units);
  const actor = units.find((unit) => unit.id === params.currentUnitId);
  if (!actor) return { units, turnQueue: params.turnQueue, currentUnitId: null, currentPlayerId: null, round: params.round, log, result: null, siege };

  // Machines de guerre : comportement automatique
  if (actor.unitType === "catapult") {
    // Ballistics sharpens the catapult: better critical odds, and Expert fires twice.
    const catapultSkills = getStats(actor.side, params).skills ?? {};
    const ballisticsLevel = catapultSkills.ballistics === "expert" ? 3 : catapultSkills.ballistics === "advanced" ? 2 : catapultSkills.ballistics === "basic" ? 1 : 0;
    const catapultShots = ballisticsLevel >= 3 ? 2 : 1;
    for (let shot = 0; shot < catapultShots; shot++) {
      const catapult = damageSiegeWithCatapult(siege, ballisticsLevel);
      siege = catapult.siege;
      if (catapult.hit) {
        const targetLabel = catapult.hit.kind === "gate" ? "la porte" : catapult.hit.kind === "tower" ? "une tour" : "un mur";
        const critical = catapult.hit.critical ? " critique" : "";
        const destroyed = catapult.hit.destroyed ? " et le detruit" : "";
        log.push(`Catapulte frappe ${targetLabel}${critical}${destroyed}.`);
      } else {
        log.push(`Catapulte n'a plus de cible.`);
        break;
      }
    }
    const livingUnits = units.filter((unit) => unit.count > 0);
    const next = advanceTurn(livingUnits, params.turnQueue, actor.id, params.round, params.moraleContext);
    return {
      units: next.units,
      turnQueue: next.turnQueue,
      currentUnitId: next.currentUnitId,
      currentPlayerId: next.units.find((unit) => unit.id === next.currentUnitId)?.ownerPlayerId ?? null,
      round: next.round,
      log,
      result: null,
      siege,
    };
  }
  if (actor.unitType === "first_aid_tent" || actor.unitType === "ammo_cart") {
    if (actor.unitType === "first_aid_tent") {
      const heroSkills = getStats(actor.side, params).skills ?? {};
      const lvl = heroSkills.first_aid === "expert" ? 3 : heroSkills.first_aid === "advanced" ? 2 : heroSkills.first_aid === "basic" ? 1 : 0;
      const [healMin, healMax] = FIRST_AID_HEAL_RANGES[lvl];
      // The tent heals any allied living creature stack on the field (no adjacency
      // requirement) but never war machines or the King.
      const canHeal = (u: CombatBoardUnit) =>
        u.id !== actor.id &&
        u.side === actor.side &&
        u.count > 0 &&
        canRegenerateHealth(u.unitType) &&
        !getUnitRule(u.unitType).abilities?.includes("war_machine") &&
        u.health < u.count * u.maxHealth;
      // With the First Aid skill the player picks the target; without it the tent
      // is AI-controlled and auto-targets the most wounded allied stack.
      const explicit = lvl > 0 && params.action.targetUnitId
        ? units.find((u) => u.id === params.action.targetUnitId && canHeal(u))
        : null;
      const wounded = explicit ?? units
        .filter(canHeal)
        .sort((a, b) => (b.count * b.maxHealth - b.health) - (a.count * a.maxHealth - a.health))[0];
      if (wounded) {
        // Random roll within the skill range; capped at count*maxHealth so it only
        // refills the top wounded creature and never overheals or resurrects.
        const healAmount = healMin + Math.floor(Math.random() * (healMax - healMin + 1));
        const maxHealth = wounded.count * wounded.maxHealth;
        wounded.health = Math.min(maxHealth, wounded.health + healAmount);
        log.push(`Tente de premiers secours soigne ${getUnitRule(wounded.unitType).label} (+${healAmount} PV).`);
      } else {
        log.push(`Tente de premiers secours : aucun allié blessé.`);
      }
    } else {
      log.push(`Chariot de munitions : actif (tirs alliés illimités).`);
    }
    const livingUnits = units.filter((unit) => unit.count > 0);
    const next = advanceTurn(livingUnits, params.turnQueue, actor.id, params.round, params.moraleContext);
    return {
      units: next.units,
      turnQueue: next.turnQueue,
      currentUnitId: next.currentUnitId,
      currentPlayerId: next.units.find((unit) => unit.id === next.currentUnitId)?.ownerPlayerId ?? null,
      round: next.round,
      log,
      result: null,
      siege,
    };
  }

  const actorMoraleAppliedBefore = actor.moraleApplied;
  const actorMoraleBonusBefore = actor.moraleBonus;
  if (!actor.moraleApplied) {
    const moraleRoll = rollMorale(actor.morale ?? 0);
    actor.moraleApplied = true;
    if (moraleRoll === "bad") {
      actor.moraleTriggered = "bad";
      log.push(`${getUnitRule(actor.unitType).label} : moral negatif, le tour est saute.`);
      const livingUnits = units.filter((unit) => unit.count > 0);
      const next = advanceTurn(livingUnits, params.turnQueue, actor.id, params.round, params.moraleContext);
      return {
        units: next.units,
        turnQueue: next.turnQueue,
        currentUnitId: next.currentUnitId,
        currentPlayerId: next.units.find((unit) => unit.id === next.currentUnitId)?.ownerPlayerId ?? null,
        round: next.round,
        log,
        result: null,
        siege,
      };
    }
    if (moraleRoll === "good") {
      actor.moraleBonus = true;
      actor.moraleTriggered = "good";
      log.push(`${getUnitRule(actor.unitType).label} : moral positif, action bonus.`);
    }
  }
  const actorWasDefended = actor.defended;
  actor.defended = false;

  if (params.action.type === "MOVE") {
    const q = Number(params.action.q);
    const r = Number(params.action.r);
    if (isInsideCombatCell(q, r) && !isTerrainBlocked(q, r, params.terrain) && !isSiegeLandingBlocked(siege, { q, r }, units, actor) && !units.some((unit) => unit.q === q && unit.r === r)) {
      const path = findHexPath(
        actor,
        { q, r },
        getOccupiedCombatCells(units, actor.id),
        getBlockedCombatCells(params.terrain, siege, units, actor)
      );
      if (path.length > 1 && path.length - 1 <= actor.speed) {
        siege = openGateForDefenderPath(siege, actor, path);
        const moatCell = findFirstMoatCellInPath(siege, actor, path);
        actor.q = moatCell?.q ?? q;
        actor.r = moatCell?.r ?? r;
        if (moatCell && siege) applyMoatToUnit(actor, siege, log);
        didAct = true;
        log.push(`${getUnitRule(actor.unitType).label} se déplace.`);
      }
    }
  } else if (params.action.type === "ATTACK" && params.action.targetSiegeId) {
    // Melee assault on the castle gate. Only attackers care to breach it; the
    // approach cell sits in the moat, so the unit pays the moat toll just like
    // any other melee charge across it.
    const gate = siege?.gate;
    if (actor.side === "attacker" && siege && gate && gate.hp > 0 && params.action.targetSiegeId === gate.id) {
      const gateCell = { q: gate.cell.q, r: gate.cell.r } as unknown as CombatBoardUnit;
      const approach = findMeleeApproach(actor, gateCell, units, params.terrain ?? [], siege);
      if (approach) {
        const moatCell = findFirstMoatCellInPath(siege, actor, approach.path);
        actor.q = moatCell?.q ?? approach.destination.q;
        actor.r = moatCell?.r ?? approach.destination.r;
        if (moatCell) applyMoatToUnit(actor, siege, log);
        if (actor.count > 0 && getHexDistance(actor, gate.cell) <= 1) {
          const gateHit = damageSiegeGateMelee(siege, 1);
          siege = gateHit.siege;
          log.push(gateHit.destroyed
            ? `${getUnitRule(actor.unitType).label} enfonce la porte.`
            : `${getUnitRule(actor.unitType).label} frappe la porte.`);
        }
        didAct = true;
      }
    }
  } else if (params.action.type === "ATTACK" || params.action.type === "SHOOT") {
    const target = units.find((unit) => unit.id === params.action.targetUnitId && unit.side !== actor.side);
    if (target) {
      const actionType = params.action.type as ManualCombatActionType;
      let stoppedByMoat = false;
      if (actionType === "ATTACK") {
        const approach = findMeleeApproach(actor, target, units, params.terrain ?? [], siege);
        if (approach) {
          siege = openGateForDefenderPath(siege, actor, approach.path);
          const moatCell = findFirstMoatCellInPath(siege, actor, approach.path);
          actor.q = moatCell?.q ?? approach.destination.q;
          actor.r = moatCell?.r ?? approach.destination.r;
          if (moatCell && siege) {
            applyMoatToUnit(actor, siege, log);
            didAct = true;
            stoppedByMoat = true;
          }
        }
      }
      const distance = getHexDistance(actor, target);
      const roll = rollCombatDamage({
        attacker: actor,
        defender: target,
        attackerStats: getStats(actor.side, params),
        defenderStats: getStats(target.side, params),
        actionType,
        terrain: params.terrain,
        actorAdjacentToEnemy: hasAdjacentEnemy(actor, units),
      });
      if (!stoppedByMoat && roll.profile.canStrike) {
        const allyAmmoCart = units.some((u) => u.side === actor.side && u.unitType === "ammo_cart" && u.count > 0);
        if (actionType === "SHOOT" && !allyAmmoCart) actor.shots = Math.max(0, actor.shots - 1);
        actor.luckTriggered = roll.luckTriggered;
        applyRolledDamage(actor, target, roll, log, false, params.immortalHeroId);
        didAct = true;
        const attackerAbilities = getUnitRule(actor.unitType).abilities ?? [];
        const targetAbilities = getUnitRule(target.unitType).abilities ?? [];
        // Retaliation (melee only). Some attackers strike without provoking it; some
        // defenders may answer more than once per round (two/unlimited retaliations).
        const maxRetaliations = targetAbilities.includes("unlimited_retaliations")
          ? Infinity
          : targetAbilities.includes("two_retaliations") ? 2 : 1;
        const canRetaliate = distance <= 1
          && !attackerAbilities.includes("no_retaliation")
          && (target.retaliationsUsed ?? 0) < maxRetaliations;
        if (target.count > 0 && canRetaliate) {
          const retaliationRoll = rollCombatDamage({
            attacker: target,
            defender: actor,
            attackerStats: getStats(target.side, params),
            defenderStats: getStats(actor.side, params),
            actionType: "ATTACK",
            terrain: params.terrain,
          });
          target.luckTriggered = retaliationRoll.luckTriggered;
          applyRolledDamage(target, actor, retaliationRoll, log, true, params.immortalHeroId);
          target.retaliationsUsed = (target.retaliationsUsed ?? 0) + 1;
          target.hasRetaliated = true;
        }
        // Double attack: strike a second time if both stacks survive. The follow-up
        // blow does not provoke an additional retaliation.
        if (target.count > 0 && actor.count > 0 && attackerAbilities.includes("double_attack")) {
          if (actionType === "SHOOT" && !allyAmmoCart) actor.shots = Math.max(0, actor.shots - 1);
          const secondRoll = rollCombatDamage({
            attacker: actor,
            defender: target,
            attackerStats: getStats(actor.side, params),
            defenderStats: getStats(target.side, params),
            actionType,
            terrain: params.terrain,
            actorAdjacentToEnemy: hasAdjacentEnemy(actor, units),
          });
          actor.luckTriggered = actor.luckTriggered || secondRoll.luckTriggered;
          applyRolledDamage(actor, target, secondRoll, log, false, params.immortalHeroId);
        }
      }
    }
  } else if (params.action.type === "DEFEND") {
    actor.defended = true;
    didAct = true;
    log.push(`${getUnitRule(actor.unitType).label} se défend.`);
  } else if (params.action.type === "WAIT") {
    if (!actor.waited) {
      actor.waited = true;
      didWait = true;
      deferredTurnQueue = deferUnitToWaitPhase(params.turnQueue, actor.id, units);
      didAct = true;
      log.push(`${getUnitRule(actor.unitType).label} attend.`);
    }
  }

  if (!didAct) {
    actor.defended = actorWasDefended;
    actor.moraleApplied = actorMoraleAppliedBefore;
    actor.moraleBonus = actorMoraleBonusBefore;
    return {
      units,
      turnQueue: params.turnQueue,
      currentUnitId: params.currentUnitId,
      currentPlayerId: actor.ownerPlayerId,
      round: params.round,
      log: ["Action impossible."],
      result: null,
      siege,
    };
  }

  const grantsBonus = !didWait && actor.moraleBonus && actor.count > 0;
  if (grantsBonus) {
    actor.moraleBonus = false;
  }
  const livingUnits = refreshMoatPenalties(units.filter((unit) => unit.count > 0), siege);
  siege = closeGateIfClear(siege, livingUnits);
  const result = getCombatResult(livingUnits);
  if (result) return { units: livingUnits, turnQueue: [], currentUnitId: null, currentPlayerId: null, round: params.round, log, result, siege };

  const next = grantsBonus
    ? { units: livingUnits, turnQueue: params.turnQueue, currentUnitId: actor.id, round: params.round }
    : didWait
      ? getNextTurn(livingUnits, deferredTurnQueue ?? params.turnQueue, params.round, params.moraleContext)
      : advanceTurn(livingUnits, params.turnQueue, actor.id, params.round, params.moraleContext);
  return {
    units: next.units,
    turnQueue: next.turnQueue,
    currentUnitId: next.currentUnitId,
    currentPlayerId: next.units.find((unit) => unit.id === next.currentUnitId)?.ownerPlayerId ?? null,
    round: next.round,
    log,
    result: null,
    siege,
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function applyDamage(attacker: CombatBoardUnit, defender: CombatBoardUnit, stats: { attack: number; defense: number }, log: string[], retaliation = false) {
  const attackValue = getUnitRule(attacker.unitType).attack + stats.attack;
  const defenseValue = getUnitRule(defender.unitType).defense + stats.defense + (defender.defended ? 2 : 0);
  const diff = attackValue - defenseValue;
  const multiplier = diff >= 0 ? 1 + diff * 0.05 : 1 / (1 + Math.abs(diff) * 0.05);
  const damagePerUnit = Math.floor((attacker.minDamage + attacker.maxDamage) / 2);
  const damage = Math.max(1, Math.floor(damagePerUnit * attacker.count * multiplier));
  const nextHealth = Math.max(0, defender.health - damage);
  const lost = Math.max(0, defender.count - Math.ceil(nextHealth / defender.maxHealth));
  defender.health = nextHealth;
  defender.count = nextHealth > 0 ? Math.ceil(nextHealth / defender.maxHealth) : 0;
  const side = attacker.side === "attacker" ? "Héros" : "Défenseur";
  const verb = retaliation ? "riposte" : "attaque";
  log.push(`${side} - ${getUnitRule(attacker.unitType).label} ${verb}: ${lost} perte(s) ennemie(s).`);
}

function getStats(side: CombatSide, params: { attackerStats: { attack: number; defense: number; skills?: Partial<Record<string, "basic" | "advanced" | "expert">> }; defenderStats: { attack: number; defense: number; skills?: Partial<Record<string, "basic" | "advanced" | "expert">> } }) {
  return side === "attacker" ? params.attackerStats : params.defenderStats;
}

function applyRolledDamage(
  attacker: CombatBoardUnit,
  defender: CombatBoardUnit,
  roll: ReturnType<typeof rollCombatDamage>,
  log: string[],
  retaliation = false,
  immortalHeroId?: string | null
) {
  if (defender.heroId && defender.heroId === immortalHeroId) {
    const side = attacker.side === "attacker" ? "Héros" : "Defenseur";
    const verb = retaliation ? "riposte" : "attaque";
    log.push(`${side} - ${getUnitRule(attacker.unitType).label} ${verb}: mode dieu, aucune perte.`);
    return;
  }
  const { lost } = applyDamageToStack(defender, roll.damage);
  const side = attacker.side === "attacker" ? "Héros" : "Defenseur";
  const verb = retaliation ? "riposte" : "attaque";
  const penalty = roll.profile.penaltyReasons.length > 0 ? ` (${roll.profile.penaltyReasons.join(", ")})` : "";
  log.push(`${side} - ${getUnitRule(attacker.unitType).label} ${verb} ${roll.profile.actionLabel}${penalty}: ${roll.damage} dégâts, ${lost} perte(s).`);
}

function deferUnitToWaitPhase(turnQueue: string[], currentUnitId: string, units: CombatBoardUnit[]) {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const livingIds = new Set(units.filter((unit) => unit.count > 0).map((unit) => unit.id));
  const remaining = turnQueue.filter((id) => id !== currentUnitId && livingIds.has(id));
  const nonWaited = remaining.filter((id) => !byId.get(id)?.waited);
  // Units that waited act later in the round, and the wait phase resolves
  // slowest-first. Re-sort the whole wait group (including the unit that just waited)
  // by ascending speed; the stable sort keeps the latest waiter last among equal speeds.
  const waited = [...remaining.filter((id) => byId.get(id)?.waited), currentUnitId]
    .sort((a, b) => (byId.get(a)?.speed ?? 0) - (byId.get(b)?.speed ?? 0));
  return [...nonWaited, ...waited];
}

function advanceTurn(units: CombatBoardUnit[], turnQueue: string[], currentUnitId: string, round: number, moraleContext?: MoraleContext) {
  const remaining = turnQueue.filter((id) => id !== currentUnitId && units.some((unit) => unit.id === id));
  return getNextTurn(units, remaining, round, moraleContext);
}

function getNextTurn(units: CombatBoardUnit[], turnQueue: string[], round: number, moraleContext?: MoraleContext) {
  const remaining = turnQueue.filter((id) => units.some((unit) => unit.id === id));
  if (remaining.length > 0) return { units, turnQueue: remaining, currentUnitId: remaining[0] ?? null, round };
  const nextRound = round + 1;
  const refreshedUnits = refreshMoraleForRound(
    units.map((unit) => ({ ...unit, hasRetaliated: false, retaliationsUsed: 0, waited: false })),
    moraleContext ?? {}
  );
  const nextQueue = buildTurnQueue(refreshedUnits, nextRound);
  return { units: refreshedUnits, turnQueue: nextQueue, currentUnitId: nextQueue[0] ?? null, round: nextRound };
}

function getCombatResult(units: CombatBoardUnit[]): "attacker" | "defender" | null {
  const attackerAlive = units.some((unit) => unit.side === "attacker" && unit.count > 0);
  const defenderAlive = units.some((unit) => unit.side === "defender" && unit.count > 0);
  if (attackerAlive && defenderAlive) return null;
  return attackerAlive ? "attacker" : "defender";
}

function createCombatTerrain(rowCount = COMBAT_BASE_ROWS, environment?: CombatEnvironment) {
  const terrain: CombatTerrainFeature[] = [];
  const occupied = new Set<string>();
  const theme = environment?.theme ?? "grass";
  const addFeature = (type: CombatTerrainFeature["type"], q: number, r: number) => {
    const key = `${q},${r}`;
    if (!isInsideCombatCell(q, r) || q <= 1 || q >= COMBAT_COLS - 2 || occupied.has(key)) return false;
    occupied.add(key);
    terrain.push({ type, q, r });
    return true;
  };

  const waterPoolCount =
    theme === "water" || theme === "coast" || theme === "swamp"
      ? 2
      : environment?.hasNearbyWater
        ? 1
        : 0;
  for (let pool = 0; pool < waterPoolCount; pool++) {
    let current = { q: 4 + Math.floor(Math.random() * 5), r: Math.min(rowCount - 1, 2 + Math.floor(Math.random() * 5)) };
    const size = 2 + Math.floor(Math.random() * 2);
    for (let index = 0; index < size; index++) {
      addFeature("water", current.q, current.r);
      const neighbors = getHexNeighbors(current.q, current.r).filter((cell) => cell.q > 1 && cell.q < COMBAT_COLS - 2);
      current = neighbors[Math.floor(Math.random() * neighbors.length)] ?? current;
    }
  }

  const blockers = getCombatBlockerPool(theme);
  const blockerCount = 3 + Math.floor(Math.random() * 3);
  let visibleBlockerCount = 0;
  for (let blocker = 0; blocker < blockerCount; blocker++) {
    const type = blockers[Math.floor(Math.random() * blockers.length)] ?? "bramble";
    for (let attempt = 0; attempt < 3; attempt++) {
      if (addFeature(type, 3 + Math.floor(Math.random() * (COMBAT_COLS - 6)), Math.floor(Math.random() * rowCount))) {
        visibleBlockerCount++;
        break;
      }
    }
  }

  const fallbackBlockerCells = [
    { q: 3, r: 1 },
    { q: COMBAT_COLS - 4, r: Math.min(rowCount - 2, 2) },
    { q: 5, r: Math.min(rowCount - 1, 4) },
    { q: COMBAT_COLS - 5, r: Math.min(rowCount - 1, 5) },
  ];
  for (const cell of fallbackBlockerCells) {
    if (visibleBlockerCount >= 4) break;
    const type = blockers[(cell.q + cell.r) % blockers.length] ?? "bramble";
    if (addFeature(type, cell.q, cell.r)) {
      visibleBlockerCount++;
    }
  }

  // Boulders make no sense on a wooden deck; every other theme scatters a few.
  if (theme !== "water") {
    for (let rock = 0; rock < 4; rock++) {
      addFeature("rock", 3 + Math.floor(Math.random() * (COMBAT_COLS - 6)), Math.floor(Math.random() * rowCount));
    }
  }

  return terrain;
}

function getCombatBlockerPool(theme: CombatEnvironment["theme"]): CombatTerrainFeature["type"][] {
  switch (theme) {
    case "forest":
      return ["fallen_log", "deadwood", "root_snarl", "bramble"];
    case "dirt":
    case "road":
    case "building":
      return ["deadwood", "root_snarl", "bramble"];
    case "sand":
      return ["cactus", "fallen_log", "bramble"];
    case "snow":
      return ["deadwood", "fallen_log", "bramble"];
    case "swamp":
    case "coast":
      return ["reed_thicket", "root_snarl", "fallen_log"];
    case "water":
      // Naval combat is fought on a ship's deck: the only "obstacles" are loose
      // timber/spars (fallen_log), never reeds, roots or boulders.
      return ["fallen_log"];
    case "lava":
    case "mountain":
      return ["crystal", "deadwood", "rock"];
    case "settlement":
      return ["fallen_log", "deadwood", "bramble"];
    case "grass":
    default:
      return ["bramble", "fallen_log", "root_snarl", "reed_thicket"];
  }
}

export function resolveAutomaticCombat(
  attacker: CombatParticipantSnapshot,
  defender: CombatParticipantSnapshot,
  options: { immortalHeroId?: string | null } = {}
): CombatSummary {
  const result = autoResolveCombat(attacker, defender);
  const attackerIsImmortal = Boolean(options.immortalHeroId && (attacker.heroId === options.immortalHeroId || attacker.id === options.immortalHeroId));
  const defenderIsImmortal = Boolean(options.immortalHeroId && (defender.heroId === options.immortalHeroId || defender.id === options.immortalHeroId));
  const attackerWins = attackerIsImmortal || (!defenderIsImmortal && result.winnerHeroId === attacker.id);
  const winnerLossRatio = attackerIsImmortal || defenderIsImmortal ? 0 : result.winnerLossRatio;
  const attackerLossRatio = attackerWins ? winnerLossRatio : 1;
  const defenderLossRatio = attackerWins ? 1 : winnerLossRatio;
  // The King keeps its exact remaining HP from the simulation (it never heals). Carry
  // those overrides to the winner only, and never for an immortal (god-mode) hero.
  const winnerIsImmortal = attackerWins ? attackerIsImmortal : defenderIsImmortal;
  const survivorOverrides = winnerIsImmortal ? undefined : result.survivorOverrides;
  // Apply the overrides BEFORE tallying casualties so a shielded King that survived is
  // never reported as a loss (the count-based loss model would otherwise drop it).
  const applyOverrides = (armies: UnitStack[]) =>
    !survivorOverrides || survivorOverrides.length === 0
      ? armies
      : armies.map((army) => {
          const override = survivorOverrides.find((entry) => entry.id === army.id);
          return override ? { ...army, count: override.count, health: override.health } : army;
        });
  const attackerNext = applyOverrides(applyLossesToArmies(attacker.armies, attackerLossRatio, !attackerWins));
  const defenderNext = applyOverrides(applyLossesToArmies(defender.armies, defenderLossRatio, attackerWins));
  return {
    winnerId: attackerWins ? attacker.id : defender.id,
    loserId: attackerWins ? defender.id : attacker.id,
    attackerLosses: getLosses(attacker.armies, attackerNext),
    defenderLosses: getLosses(defender.armies, defenderNext),
    experienceGained: 500,
    log: [`Puissance attaquant ${result.attackerPower}`, `Puissance défenseur ${result.defenderPower}`],
    survivorOverrides,
    // Decisive defeats remove the attacker hero downstream; the UI uses this flag to
    // surface a clear "your hero died" message and pin focus to the player's town.
    attackerDied: !attackerWins,
  };
}

export function getLosses(before: UnitStack[], after: UnitStack[]) {
  return before.map((army) => {
    const next = after.find((item) => item.id === army.id);
    return { unitType: army.unitType as UnitType, lost: army.count - (next?.count ?? 0) };
  }).filter((loss) => loss.lost > 0);
}

export function heroToParticipant(hero: Hero, playerId: string): CombatParticipantSnapshot {
  return {
    id: hero.id,
    playerId,
    attack: hero.stats.attack,
    defense: hero.stats.defense,
    morale: hero.stats.morale,
    luck: hero.stats.luck,
    skills: withSpecialtySkills(hero.skills, hero.specialty),
    specialty: hero.specialty,
    level: hero.level,
    armies: hero.armies,
  };
}
