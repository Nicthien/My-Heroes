import Phaser from "phaser";
import { TerrainType, type GameMap, type MapTile } from "@/lib/game/types";
import { getTerrainSideTexturePath } from "@/lib/rendering/phaser/assets";
import { cartToIso } from "@/lib/rendering/phaser/iso";
import {
  type CubeFaceQuad,
  getCubeCorners,
  getCubeFacePoints,
} from "@/lib/rendering/phaser/isoCube";
import { getMapOuterCorners } from "@/lib/rendering/phaser/mapRenderHelpers";
import { VISUAL_ELEVATION_SCALE } from "@/lib/rendering/phaser/mapRenderSettings";
import { getTileDepth } from "@/lib/rendering/phaser/terrainFaceRender";
import { markDrawnArea } from "@/lib/rendering/phaser/viewportCulling";

const STARFIELD_PADDING = 520;
const WORLD_EDGE_DROP_CUBE_HEIGHT = Math.round(VISUAL_ELEVATION_SCALE * 1.7);
const WORLD_EDGE_STONE_TEXTURE = "/assets/textures/terrain/mountain/mountain-cracked-rock.webp";
const WORLD_EDGE_STONE_TEXTURE_ALPHA = 0.72;

// For each map edge, the outward face is the cube face visible from the camera that
// faces away from the map interior. The return face is the other camera-visible face,
// orthogonal to the wall direction; it picks up the cap color at kind transitions.
const RETURN_FACE: Record<"SE" | "SW", "SE" | "SW"> = {
  SE: "SW",
  SW: "SE",
};

export function renderFlatWorldEdge(
  scene: Phaser.Scene,
  map: GameMap,
  underLayer: Phaser.GameObjects.Container,
  lipLayer: Phaser.GameObjects.Container
): void {
  drawWorldBackdrop(scene, map, underLayer);
  drawWorldEdgeVoxelDrops(scene, map, underLayer);

  underLayer.sort("depth");
  lipLayer.sort("depth");
  void lipLayer;
}

const STAR_PATCH = 512;

function drawWorldBackdrop(
  scene: Phaser.Scene,
  map: GameMap,
  layer: Phaser.GameObjects.Container
) {
  const corners = getMapOuterCorners(map, 6);
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const minX = Math.min(...xs) - STARFIELD_PADDING;
  const maxX = Math.max(...xs) + STARFIELD_PADDING;
  const minY = Math.min(...ys) - STARFIELD_PADDING;
  const maxY = Math.max(...ys) + STARFIELD_PADDING;

  const backdrop = scene.add.graphics();
  backdrop.setDepth(-10000);
  backdrop.fillStyle(0x020510, 1);
  backdrop.fillRect(minX, minY, maxX - minX, maxY - minY);

  const patches = new Map<string, Phaser.GameObjects.Graphics>();
  const width = maxX - minX;
  const height = maxY - minY;
  const starCount = Math.max(180, Math.floor((width * height) / 18000));
  for (let i = 0; i < starCount; i++) {
    const x = minX + pseudoStar(i, 17) * width;
    const y = minY + pseudoStar(i, 31) * height;
    const bright = 0.35 + pseudoStar(i, 47) * 0.55;
    const radius = pseudoStar(i, 61) > 0.94 ? 1.25 : 0.75;
    const column = Math.floor(x / STAR_PATCH), row = Math.floor(y / STAR_PATCH);
    let sky = patches.get(`${column}:${row}`);
    if (!sky) {
      sky = scene.add.graphics().setDepth(-9999);
      markDrawnArea(sky, column * STAR_PATCH, row * STAR_PATCH, (column + 1) * STAR_PATCH, (row + 1) * STAR_PATCH);
      patches.set(`${column}:${row}`, sky);
    }
    sky.fillStyle(0xdbeafe, bright);
    sky.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  layer.add([backdrop, ...patches.values()]);
}

function pseudoStar(index: number, salt: number) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function drawWorldEdgeVoxelDrops(
  scene: Phaser.Scene,
  map: GameMap,
  underLayer: Phaser.GameObjects.Container
): void {
  // East column (x = width - 1): outward face is SE; cap transition is the SW neighbor at y+1.
  for (let y = 0; y < map.height; y++) {
    const tile = map.tiles[y]?.[map.width - 1];
    if (!tile) continue;
    const capTransition = isKindTransition(tile, map.tiles[y + 1]?.[map.width - 1]);
    drawVoxelDropForFace(scene, tile, "SE", underLayer, capTransition);
  }

  // South row (y = height - 1): outward face is SW; cap transition is the SE neighbor at x+1.
  for (let x = 0; x < map.width; x++) {
    const tile = map.tiles[map.height - 1]?.[x];
    if (!tile) continue;
    const capTransition = isKindTransition(tile, map.tiles[map.height - 1]?.[x + 1]);
    drawVoxelDropForFace(scene, tile, "SW", underLayer, capTransition);
  }
}

function drawVoxelDropForFace(
  scene: Phaser.Scene,
  tile: MapTile,
  outwardFace: "SE" | "SW",
  layer: Phaser.GameObjects.Container,
  capTransition: boolean
): void {
  // The sea falls off the edge by itself: see waterfalls.ts.
  if (!tile.worldEdge || tile.terrain === TerrainType.WATER) return;

  const iso = cartToIso(tile.x, tile.y);
  const depth = getTileDepth(tile);
  const dropDepth = Math.max(1, Math.min(30, tile.worldEdge.dropDepth));
  const layerDepth = iso.y + (outwardFace === "SW" ? 0.12 : 0.08);

  const graphics = scene.add.graphics();
  graphics.setDepth(layerDepth);
  markDrawnArea(graphics, iso.x - 64, iso.y - 80, iso.x + 64, iso.y + 80 + dropDepth * 20);
  drawVoxelDropColumn(scene, graphics, tile, outwardFace, iso.x, iso.y, depth, dropDepth, capTransition, layer, layerDepth);
  layer.add(graphics);
}

function drawVoxelDropColumn(
  scene: Phaser.Scene,
  graphics: Phaser.GameObjects.Graphics,
  tile: MapTile,
  outwardFace: "SE" | "SW",
  isoX: number,
  isoY: number,
  depth: number,
  dropDepth: number,
  capTransition: boolean,
  layer: Phaser.GameObjects.Container,
  layerDepth: number
) {
  for (let step = 0; step < dropDepth; step++) {
    const topDepth = depth - step * WORLD_EDGE_DROP_CUBE_HEIGHT;
    const bottomDepth = depth - (step + 1) * WORLD_EDGE_DROP_CUBE_HEIGHT;
    drawVoxelDropCube(scene, graphics, tile, outwardFace, isoX, isoY, topDepth, bottomDepth, step, capTransition, layer, layerDepth);
  }
}

function drawVoxelDropCube(
  scene: Phaser.Scene,
  graphics: Phaser.GameObjects.Graphics,
  tile: MapTile,
  outwardFace: "SE" | "SW",
  isoX: number,
  isoY: number,
  topDepth: number,
  bottomDepth: number,
  step: number,
  capTransition: boolean,
  layer: Phaser.GameObjects.Container,
  layerDepth: number
) {
  const corners = getCubeCorners(isoX, isoY, topDepth, bottomDepth);
  const returnFace = RETURN_FACE[outwardFace];
  const outwardQuad = getCubeFacePoints(outwardFace, corners);
  const returnQuad = getCubeFacePoints(returnFace, corners);
  const palette = getVoxelDropPalette(tile, outwardFace, step);

  graphics.fillStyle(capTransition ? palette.capFill : palette.returnFill, palette.returnAlpha);
  fillQuad(graphics, returnQuad);

  graphics.fillStyle(palette.mainFill, palette.mainAlpha);
  fillQuad(graphics, outwardQuad);

  addProjectedStoneTexture(scene, layer, returnQuad, returnFace, layerDepth + 0.001 + step * 0.00001);
  addProjectedStoneTexture(scene, layer, outwardQuad, outwardFace, layerDepth + 0.002 + step * 0.00001);

  graphics.lineStyle(1, palette.edge, palette.edgeAlpha);
  strokeQuad(graphics, outwardQuad);
  strokeQuad(graphics, returnQuad);

  drawRockVoxelDetails(graphics, outwardQuad, returnQuad, palette, tile.worldEdge?.variant ?? 0, step);
}

function isKindTransition(tile: MapTile, neighbor: MapTile | undefined) {
  if (!tile.worldEdge) return false;
  if (!neighbor?.worldEdge) return true;
  return neighbor.worldEdge.kind !== tile.worldEdge.kind;
}

function getVoxelDropPalette(tile: MapTile, outwardFace: "SE" | "SW", step: number) {
  const shade = Math.min(0.2, step * 0.018);

  return {
    mainFill: outwardFace === "SW" ? darken(0x9ca3a3, shade) : darken(0x737b7d, shade),
    returnFill: outwardFace === "SW" ? darken(0x687073, shade) : darken(0xb6bcba, shade),
    edge: 0x2f373a,
    mainAlpha: 1,
    returnAlpha: 1,
    edgeAlpha: 0.3,
    detail: 0xd8ddda,
    detailAlpha: 0.18,
    capFill: outwardFace === "SW" ? darken(0x7d8587, shade) : darken(0x959d9d, shade),
    capAlpha: 1,
  };
}

function drawRockVoxelDetails(
  graphics: Phaser.GameObjects.Graphics,
  outwardQuad: CubeFaceQuad,
  returnQuad: CubeFaceQuad,
  palette: ReturnType<typeof getVoxelDropPalette>,
  variant: number,
  step: number
) {
  const t = 0.22 + ((variant + step * 17) % 47) / 100;
  const upper = lerpPoint(outwardQuad.topA, outwardQuad.topB, t);
  const lower = lerpPoint(outwardQuad.bottomA, outwardQuad.bottomB, Math.min(0.85, t + 0.18));

  graphics.lineStyle(1, palette.detail, palette.detailAlpha);
  graphics.beginPath();
  graphics.moveTo(upper.x, upper.y + 1);
  graphics.lineTo(lower.x, lower.y - 1);
  graphics.strokePath();

  graphics.lineStyle(1, 0x1f2729, 0.18);
  graphics.beginPath();
  graphics.moveTo(returnQuad.topA.x, returnQuad.topA.y + 1);
  graphics.lineTo(returnQuad.bottomB.x, returnQuad.bottomB.y - 1);
  graphics.strokePath();
}

function addProjectedStoneTexture(
  scene: Phaser.Scene,
  layer: Phaser.GameObjects.Container,
  quad: CubeFaceQuad,
  face: "SE" | "SW",
  depth: number
) {
  const texturePath = getTerrainSideTexturePath(WORLD_EDGE_STONE_TEXTURE, face);
  if (!scene.textures.exists(texturePath)) return;

  const minX = Math.min(quad.topA.x, quad.topB.x, quad.bottomA.x, quad.bottomB.x);
  const maxX = Math.max(quad.topA.x, quad.topB.x, quad.bottomA.x, quad.bottomB.x);
  const minY = Math.min(quad.topA.y, quad.topB.y, quad.bottomA.y, quad.bottomB.y);
  const maxY = Math.max(quad.topA.y, quad.topB.y, quad.bottomA.y, quad.bottomB.y);
  const width = Math.max(1, Math.ceil(maxX - minX));
  const height = Math.max(1, Math.ceil(maxY - minY));
  const localQuad = {
    topA: { x: quad.topA.x - minX, y: quad.topA.y - minY },
    topB: { x: quad.topB.x - minX, y: quad.topB.y - minY },
    bottomA: { x: quad.bottomA.x - minX, y: quad.bottomA.y - minY },
    bottomB: { x: quad.bottomB.x - minX, y: quad.bottomB.y - minY },
  };
  const textureKey = getProjectedStoneTextureKey(scene, texturePath, face, localQuad, width, height);
  if (!textureKey) return;

  const sprite = scene.add.image(minX, minY, textureKey);
  sprite.setOrigin(0);
  sprite.setAlpha(WORLD_EDGE_STONE_TEXTURE_ALPHA);
  sprite.setDepth(depth);
  layer.add(sprite);
}

function getProjectedStoneTextureKey(
  scene: Phaser.Scene,
  texturePath: string,
  face: "SE" | "SW",
  localQuad: CubeFaceQuad,
  width: number,
  height: number
) {
  const shapeKey = [
    localQuad.topA.x, localQuad.topA.y,
    localQuad.topB.x, localQuad.topB.y,
    localQuad.bottomA.x, localQuad.bottomA.y,
    localQuad.bottomB.x, localQuad.bottomB.y,
  ].map((value) => Math.round(value * 10) / 10).join(",");
  const key = `world-edge-stone:${texturePath}:${face}:${width}x${height}:${shapeKey}`;
  if (scene.textures.exists(key)) return key;

  const frame = scene.textures.getFrame(texturePath);
  const source = frame?.source.image as CanvasImageSource | undefined;
  const sourceWidth = frame?.width ?? 0;
  const sourceHeight = frame?.height ?? 0;
  if (!source || sourceWidth <= 0 || sourceHeight <= 0) return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const sourcePoints = getSourceSideTextureProjectionPoints(face, sourceWidth, sourceHeight);
  const matrix = getAffineTextureProjection(sourcePoints, localQuad);
  if (!matrix) return null;

  context.save();
  context.beginPath();
  context.moveTo(localQuad.topA.x, localQuad.topA.y);
  context.lineTo(localQuad.topB.x, localQuad.topB.y);
  context.lineTo(localQuad.bottomB.x, localQuad.bottomB.y);
  context.lineTo(localQuad.bottomA.x, localQuad.bottomA.y);
  context.closePath();
  context.clip();
  context.setTransform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
  context.drawImage(source, 0, 0);
  context.restore();

  return scene.textures.addCanvas(key, canvas) ? key : null;
}

function getSourceSideTextureProjectionPoints(face: "SE" | "SW", width: number, height: number) {
  return face === "SW"
    ? {
        topA: { x: 0, y: 0 },
        topB: { x: width, y: height / 2 },
        bottomA: { x: 0, y: height / 2 },
      }
    : {
        topA: { x: 0, y: height / 2 },
        topB: { x: width, y: 0 },
        bottomA: { x: 0, y: height },
      };
}

function getAffineTextureProjection(
  source: { topA: { x: number; y: number }; topB: { x: number; y: number }; bottomA: { x: number; y: number } },
  target: { topA: { x: number; y: number }; topB: { x: number; y: number }; bottomA: { x: number; y: number } }
) {
  const sourceX = {
    x: source.topB.x - source.topA.x,
    y: source.topB.y - source.topA.y,
  };
  const sourceY = {
    x: source.bottomA.x - source.topA.x,
    y: source.bottomA.y - source.topA.y,
  };
  const targetX = {
    x: target.topB.x - target.topA.x,
    y: target.topB.y - target.topA.y,
  };
  const targetY = {
    x: target.bottomA.x - target.topA.x,
    y: target.bottomA.y - target.topA.y,
  };
  const determinant = sourceX.x * sourceY.y - sourceX.y * sourceY.x;
  if (Math.abs(determinant) < 0.0001) return null;

  const a = (targetX.x * sourceY.y - targetY.x * sourceX.y) / determinant;
  const b = (targetX.y * sourceY.y - targetY.y * sourceX.y) / determinant;
  const c = (-targetX.x * sourceY.x + targetY.x * sourceX.x) / determinant;
  const d = (-targetX.y * sourceY.x + targetY.y * sourceX.x) / determinant;
  const e = target.topA.x - a * source.topA.x - c * source.topA.y;
  const f = target.topA.y - b * source.topA.x - d * source.topA.y;

  return { a, b, c, d, e, f };
}

function fillQuad(graphics: Phaser.GameObjects.Graphics, quad: CubeFaceQuad) {
  graphics.beginPath();
  graphics.moveTo(quad.topA.x, quad.topA.y);
  graphics.lineTo(quad.topB.x, quad.topB.y);
  graphics.lineTo(quad.bottomB.x, quad.bottomB.y);
  graphics.lineTo(quad.bottomA.x, quad.bottomA.y);
  graphics.closePath();
  graphics.fillPath();
}

function strokeQuad(graphics: Phaser.GameObjects.Graphics, quad: CubeFaceQuad) {
  graphics.beginPath();
  graphics.moveTo(quad.topA.x, quad.topA.y);
  graphics.lineTo(quad.topB.x, quad.topB.y);
  graphics.lineTo(quad.bottomB.x, quad.bottomB.y);
  graphics.lineTo(quad.bottomA.x, quad.bottomA.y);
  graphics.closePath();
  graphics.strokePath();
}

function lerpPoint(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  return {
    x: Phaser.Math.Linear(a.x, b.x, t),
    y: Phaser.Math.Linear(a.y, b.y, t),
  };
}

function darken(color: number, amount: number) {
  const factor = Math.max(0, 1 - amount);
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}
