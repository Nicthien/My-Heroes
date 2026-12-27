import {
  canMoveAdventureStep,
  areAdventurePositionsAdjacent,
  computeReachableTiles,
  findPath,
  generateMap,
  findPathToAdjacent,
  getAdventurePathCost,
  getAdventurePathCostAvoiding,
  getAdventureStepCost,
  getDailyAdventureMovement,
  getMinimumAdjacentAdventureStepCost,
  getRequiredAdventureMovement,
  getUsableAdventureMovement,
} from "../src/lib/game/engine";
import { GameMap, MapTile, TerrainType, UnitType } from "../src/lib/game/types";
import { getArmyNativeTerrain } from "../src/lib/game/native-terrain";

function tile(x: number, y: number, terrain = TerrainType.GRASS): MapTile {
  return {
    x,
    y,
    terrain,
    elevation: 0,
    isPassable: terrain !== TerrainType.LAVA,
    movementCost: terrain === TerrainType.GRASS ? 100 : 999,
  };
}

function map(width: number, height: number): GameMap {
  return {
    width,
    height,
    tiles: Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => tile(x, y))
    ),
  };
}

function assert(condition: unknown, message: string): void {
  if (!condition) throw new Error(message);
}

const diagonalMap = map(2, 2);
assert(getAdventureStepCost(diagonalMap, { x: 0, y: 0 }, { x: 1, y: 1 }) === 141, "grass diagonal should cost 141 PM");

const roadMap = map(2, 2);
roadMap.tiles[0][1].road = "paved";
roadMap.tiles[1][1].road = "paved";
assert(getAdventureStepCost(roadMap, { x: 0, y: 0 }, { x: 1, y: 0 }) === 50, "paved orthogonal should cost 50 PM");
assert(getAdventureStepCost(roadMap, { x: 0, y: 0 }, { x: 1, y: 1 }) === 70, "paved diagonal should cost 70 PM");

const routeMap = map(5, 2);
for (const x of [1, 2, 3]) routeMap.tiles[0][x].road = "paved";
const routePath = findPath(routeMap, { x: 0, y: 1 }, { x: 4, y: 1 }, Number.POSITIVE_INFINITY);
assert(routePath.some((p) => p.y === 0), "pathfinding should prefer cheaper road detour");
assert(getAdventurePathCost(routeMap, routePath) < 400, "road detour should be cheaper than straight grass");

const blockedMap = map(2, 2);
blockedMap.tiles[0][1].object = { type: "wall", id: "wall-a" };
blockedMap.tiles[0][1].isPassable = false;
blockedMap.tiles[1][0].object = { type: "wall", id: "wall-b" };
blockedMap.tiles[1][0].isPassable = false;
assert(!canMoveAdventureStep(blockedMap, { x: 0, y: 0 }, { x: 1, y: 1 }), "diagonal through touching obstacles should be blocked");

const combatBlockMap = map(4, 1);
combatBlockMap.tiles[0][1].object = { type: "monster", id: "guard" };
const approachPath = findPathToAdjacent(combatBlockMap, { x: 0, y: 0 }, { x: 1, y: 0 }, 100);
assert(approachPath.length === 1 && approachPath[0].x === 0 && approachPath[0].y === 0, "combat approach should stop before adjacent blocker");
assert(areAdventurePositionsAdjacent(approachPath[0], { x: 1, y: 0 }), "combat approach destination should be adjacent to target");
assert(!Number.isFinite(getAdventurePathCostAvoiding(combatBlockMap, [{ x: 0, y: 0 }, { x: 1, y: 0 }], [{ x: 1, y: 0 }])), "combat path cannot enter blocked target");

const gateMap = map(3, 1);
gateMap.tiles[0][1].object = { type: "gate", id: "gate-a" };
gateMap.tiles[0][1].road = "paved";
assert(canMoveAdventureStep(gateMap, { x: 0, y: 0 }, { x: 1, y: 0 }), "empty or allied gates should be traversable by movement helpers");
assert(getAdventureStepCost(gateMap, { x: 0, y: 0 }, { x: 1, y: 0 }) === 50, "gate road tile should keep road movement cost");

const reachable = computeReachableTiles(diagonalMap, { x: 0, y: 0 }, 100);
assert(reachable.has("1,0"), "orthogonal grass tile should be reachable with 100 PM");
assert(reachable.has("1,1"), "diagonal grass tile should be terminal-reachable with 100 PM (H3 last-move exception)");
assert(getMinimumAdjacentAdventureStepCost(diagonalMap, { x: 0, y: 0 }) === 100, "cheapest adjacent grass step should cost 100 PM");
assert(getUsableAdventureMovement(diagonalMap, { x: 0, y: 0 }, 99) === 0, "movement below cheapest adjacent step should be exhausted");
assert(getUsableAdventureMovement(diagonalMap, { x: 0, y: 0 }, 100) === 100, "movement matching cheapest adjacent step should remain usable");

// H3 last-move diagonal exception
const lastMoveMap = map(2, 2);
assert(
  getRequiredAdventureMovement(lastMoveMap, [{ x: 0, y: 0 }, { x: 1, y: 1 }]) === 100,
  "last-move diagonal should only require the orthogonal cost (100 PM, not 141)"
);
const lastMovePath = findPath(lastMoveMap, { x: 0, y: 0 }, { x: 1, y: 1 }, 100);
assert(lastMovePath.length === 2, "findPath should permit a single diagonal step as the final move with 100 PM");
// Non-final diagonals must still pay full price
const twoDiagMap = map(3, 3);
const twoDiagPath = findPath(twoDiagMap, { x: 0, y: 0 }, { x: 2, y: 2 }, 200);
assert(twoDiagPath.length === 0, "two diagonals should not fit in 200 PM even with last-move exception");

assert(getDailyAdventureMovement([{ unitType: UnitType.DWARF }]) === 1500, "slow army should get 1500 PM");
assert(getDailyAdventureMovement([{ unitType: UnitType.ARCHANGEL }]) === 2000, "fast army should get 2000 PM");
assert(getDailyAdventureMovement([]) === 2000, "empty army should get 2000 PM");

// Native terrain bonus (#10): an all-native army crosses its home terrain at no penalty.
const roughMap = map(3, 1);
roughMap.tiles[0][1] = tile(1, 0, TerrainType.ROUGH);
assert(getAdventureStepCost(roughMap, { x: 0, y: 0 }, { x: 1, y: 0 }) === 125, "rough should cost 125 PM without native bonus");
assert(getAdventureStepCost(roughMap, { x: 0, y: 0 }, { x: 1, y: 0 }, TerrainType.ROUGH) === 100, "native army should cross rough at 100 PM");
assert(getAdventureStepCost(roughMap, { x: 0, y: 0 }, { x: 1, y: 0 }, TerrainType.SNOW) === 125, "a different native terrain must not reduce rough cost");

const grassMap = map(3, 1);
assert(getAdventureStepCost(grassMap, { x: 0, y: 0 }, { x: 1, y: 0 }, TerrainType.GRASS) === 100, "native bonus never raises a 100 PM tile");

assert(getArmyNativeTerrain([{ unitType: UnitType.GOBLIN }]) === TerrainType.ROUGH, "all-Stronghold army is native to Rough");
assert(getArmyNativeTerrain([{ unitType: UnitType.TROGLODYTE }]) === TerrainType.SUBTERRANEAN, "all-Dungeon army is native to Subterranean");
assert(getArmyNativeTerrain([{ unitType: UnitType.GOBLIN }, { unitType: UnitType.PIKEMAN }]) === null, "mixed-faction army has no single native terrain");
assert(getArmyNativeTerrain([]) === null, "empty army has no native terrain");

// The AI only searches paths to the tiles of `computeReachableTiles`: both must agree
// on every tile of a real map, last-move diagonal exception included.
for (const seed of ["REACH-1", "REACH-2", "REACH-3"]) {
  const generated = generateMap({ width: 36, height: 36, seed, playerCount: 2 });
  const tiles = generated.tiles.flat();
  const starts = tiles.filter((item) => item.isPassable && !item.object);
  for (const from of [starts[Math.floor(starts.length / 4)], starts[Math.floor(starts.length / 2)]]) {
    for (const movement of [430, 1500]) {
      const reachable = computeReachableTiles(generated, from, movement);
      assert(reachable.size > 1, "the start tile must not be enclosed");
      // A far search is slow: sample its targets, and check every tile of the short one.
      const targets = movement > 1000 ? tiles.filter((_, index) => index % 7 === 0) : tiles;
      for (const to of targets) {
        const found = findPath(generated, from, to, movement).length > 0;
        assert(found === reachable.has(`${to.x},${to.y}`), `reachability mismatch: ${seed} ${from.x},${from.y} -> ${to.x},${to.y} (${movement} PM)`);
      }
    }
  }
}

console.log("Adventure movement rules validated.");
