// Turns painted map sprites into animation strips: the pixels of the wheel, the
// blade or the vortex are lifted from the original artwork and turned in their
// own perspective plane, flags are rippled from their pole; nothing is redrawn. Usage: node scripts/animate-map-buildings.mjs [name part]
import path from "node:path";
import fs from "node:fs/promises";
import sharp from "sharp";

const SOURCE = path.join("public", "assets", "sprites", "map");
const OUTPUT = path.join(SOURCE, "animated");
const TAU = Math.PI * 2;

const inPolygon = (x, y, points) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
};
const inAny = (x, y, polygons = []) => polygons.some((points) => inPolygon(x, y, points));

function sample(image, x, y) {
  const { data, width, height } = image;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const out = [0, 0, 0, 0];
  for (const [dx, dy, weight] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    const px = Math.min(width - 1, Math.max(0, x0 + dx)), py = Math.min(height - 1, Math.max(0, y0 + dy));
    const i = (py * width + px) * 4, alpha = data[i + 3] * weight;
    out[0] += data[i] * alpha; out[1] += data[i + 1] * alpha; out[2] += data[i + 2] * alpha; out[3] += alpha;
  }
  return out[3] ? [out[0] / out[3], out[1] / out[3], out[2] / out[3], out[3]] : out;
}
const isTeal = ([r, g, b, a]) => a > 100 && g > r * 1.5 && b > r * 1.3 && g > 80 && b > g * 0.7;
const isWater = ([r, g, b, a]) => a > 100 && b > r * 1.35 && b > 90 && b >= g;

/**
 * A disc seen in perspective: `center`, `across` (half width vector lying in its
 * plane) and `up` (vertical radius). `still` are the parts standing in front of
 * it; behind them the opposite side of the disc is used, turned half a round.
 */
function turnDisc(image, x, y, turn, disc) {
  const dx = x - disc.center[0], dy = y - disc.center[1];
  const u = dx / disc.across[0], v = (dy - u * disc.across[1]) / disc.up;
  const radius = Math.hypot(u, v);
  if (inAny(x, y, disc.still) || radius < (disc.hub ?? 0)) return null;
  if (radius <= (disc.radius ?? 1)) {
    if (disc.only && !disc.only(sample(image, x, y))) return null;
    const at = (angle) => {
      const c = Math.cos(angle), s = Math.sin(angle), pu = u * c + v * s, pv = v * c - u * s;
      return [disc.center[0] + pu * disc.across[0], disc.center[1] + pu * disc.across[1] + pv * disc.up];
    };
    const hidden = ([px, py]) => inAny(px, py, disc.still) || (disc.only && !disc.only(sample(image, px, py)));
    for (const extra of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const point = at(turn + extra);
      if (!hidden(point)) return sample(image, ...point);
    }
    return null;
  }
  if (!disc.depth) return null;
  // The paddles, on the edge of the drum between the front and the back discs.
  const du = disc.depth[0] / disc.across[0], dv = (disc.depth[1] - du * disc.across[1]) / disc.up;
  const a = du * du + dv * dv, b = -2 * (u * du + v * dv), c = u * u + v * v - 1;
  const delta = b * b - 4 * a * c;
  if (delta < 0) return null;
  const s = (-b - Math.sqrt(delta)) / (2 * a);
  if (s < 0 || s > 1) return null;
  const angle = Math.atan2(v - s * dv, u - s * du), step = TAU / disc.paddles;
  const facing = Math.atan2(dv, du);
  const spread = (value) => Math.abs(Math.atan2(Math.sin(value - facing), Math.cos(value - facing)));
  let from = angle - (((turn % step) + step) % step);
  if (spread(from) > disc.drumSpread) from += step;
  if (spread(from) > disc.drumSpread) return null;
  const pu = Math.cos(from) + s * du, pv = Math.sin(from) + s * dv;
  const point = [disc.center[0] + pu * disc.across[0], disc.center[1] + pu * disc.across[1] + pv * disc.up];
  if (inAny(...point, disc.still)) return null;
  const pixel = sample(image, ...point);
  return pixel;
}

/**
 * Ripples a flag standing out against the sky. `box` (fractions of the picture)
 * holds the cloth alone, `pole` is the side it is tied to: "W", "E", or "N" for
 * a hanging banner. The wave grows with the distance to the pole.
 */
function rippleFlag(image, x, y, phase, { box, pole }) {
  const [left, top, right, bottom] = [box[0] * image.width, box[1] * image.height, box[2] * image.width, box[3] * image.height];
  if (x < left || x > right || y < top || y > bottom) return null;
  const hangs = pole === "N", length = hangs ? bottom - top : right - left;
  const away = (pole === "W" ? x - left : pole === "E" ? right - x : y - top) / length;
  const shift = Math.sin(phase * TAU - away * 5.2) * away * length * (hangs ? 0.09 : 0.17);
  const sx = hangs ? x + shift : x, sy = hangs ? y : y + shift;
  return sx < left || sx > right || sy < top || sy > bottom ? [0, 0, 0, 0] : sample(image, sx, sy);
}

/**
 * Rocks a rigid part standing against the sky, such as a telescope, around its
 * `pivot`. Points are fractions of the picture. Within `keep` pixels of the
 * pivot the original stays behind the part; further out there is only sky.
 */
function swingPart(image, x, y, phase, { part, pivot, degrees, keep }) {
  const scaled = part.map(([px, py]) => [px * image.width, py * image.height]);
  const cx = pivot[0] * image.width, cy = pivot[1] * image.height;
  const angle = (Math.sin(phase * TAU) * degrees * Math.PI) / 180;
  const c = Math.cos(angle), s = Math.sin(angle), dx = x - cx, dy = y - cy;
  const sx = cx + dx * c + dy * s, sy = cy + dy * c - dx * s;
  if (inPolygon(sx, sy, scaled)) {
    const pixel = sample(image, sx, sy);
    if (pixel[3] > 90) return pixel;
  }
  return inPolygon(x, y, scaled) && Math.hypot(dx, dy) > keep ? [0, 0, 0, 0] : null;
}

// Coordinates below are pixels of the source image.
const SPRITES = [
  // The flume pours on the left of this wheel: that side goes down.
  { name: "adventure-water-mill", frames: 60, height: 160, clockwise: false, flow: { wave: 22, speed: 8, inside: [[285, 185], [450, 185], [450, 240], [330, 290], [330, 345], [285, 345]] },
    discs: [{ center: [366.5, 387.5], across: [77.5, -38.8], up: 93, depth: [-54, -26], paddles: 12, drumSpread: 1.35,
      still: [[[374, 380], [412, 390], [424, 470], [405, 486], [352, 488], [366, 440], [366, 402]], [[288, 255], [326, 255], [326, 335], [288, 335]]] }] },
  { name: "adventure-water-wheel", frames: 60, height: 160, flow: { wave: 22, speed: 8 },
    discs: [{ center: [166, 257], across: [108, 54], up: 121, depth: [62, -29], paddles: 14, drumSpread: 1.35, hub: 0,
      still: [[[118, 246], [150, 230], [184, 236], [184, 290], [158, 296], [182, 440], [80, 392], [112, 300]], [[196, 90], [262, 90], [262, 170], [196, 170]], [[190, 385], [240, 385], [240, 460], [190, 460]]] }] },
  { name: "sawmill", frames: 24, height: 256,
    discs: [{ center: [102, 189], across: [15, 0], up: 17, only: ([r, , b, a]) => a > 200 && Math.abs(r - b) < 36 && r > 105 }] },
  { name: "adventure-stargate", frames: 36, height: 256,
    discs: [{ center: [123.5, 127.5], across: [25, 6], up: 50, radius: 1.12, only: (pixel) => isWater(pixel) && pixel[2] > 110 }] },
  { name: "adventure-fountain-of-fortune", frames: 16, height: 192, discs: [], flow: { wave: 34, speed: 2 } },
  { name: "gem-pond", frames: 16, height: 256, discs: [], flow: { wave: 16, speed: 1, inside: [[80, 110], [180, 110], [180, 200], [80, 200]] } },
  { name: "adventure-star-axis", frames: 48, height: 200, discs: [{ center: [238, 110], across: [100, 0], up: 94 }] },
  { name: "adventure-magic-well", frames: 16, height: 200, flow: { wave: 40, speed: 1, inside: [[80, 270], [265, 270], [265, 370], [80, 370]] } },
  { name: "adventure-mystical-garden", frames: 16, height: 200, flow: { wave: 26, speed: 2, inside: [[190, 200], [325, 200], [325, 325], [190, 325]] } },
  { name: "adventure-garden-of-revelation", frames: 16, height: 200, flow: { wave: 26, speed: 2, only: isTeal, inside: [[155, 230], [330, 230], [330, 350], [155, 350]] } },
  { name: "creature-bank-naga-bank", frames: 16, height: 200, flow: { wave: 14, speed: 1, only: isTeal, inside: [[35, 160], [205, 160], [205, 215], [35, 215]] } },
  { name: "creature-bank-derelict-ship", frames: 16, height: 200, flow: { wave: 14, speed: 1, only: isTeal, inside: [[40, 175], [220, 175], [220, 240], [40, 240]] } },
  { name: "dwellings/external-dwelling-water_elemental", frames: 16, height: 200, flow: { wave: 22, speed: 2 } },
  { name: "adventure-observatory", frames: 32, height: 200, swing: { part: [[0.19, 0.15], [0.26, 0.09], [0.32, 0.12], [0.47, 0.27], [0.41, 0.36], [0.35, 0.3], [0.22, 0.24]], pivot: [0.42, 0.31], degrees: 7, keep: 22 } },
  { name: "adventure-redwood-observatory", frames: 32, height: 200, swing: { part: [[0.53, 0.2], [0.76, 0.07], [0.83, 0.06], [0.89, 0.1], [0.87, 0.15], [0.62, 0.23], [0.55, 0.24]], pivot: [0.66, 0.17], degrees: 6, keep: 22 }, flags: [{ box: [0.76, 0.36, 0.94, 0.52], pole: "N" }] },
  { name: "adventure-arena", frames: 12, height: 200, flags: [
    { box: [0.32, 0.02, 0.403, 0.15], pole: "E" }, { box: [0, 0.25, 0.083, 0.37], pole: "E" }] },
  { name: "adventure-mercenary-camp", frames: 12, height: 180, flags: [
    { box: [0.4, 0, 0.485, 0.095], pole: "W" }, { box: [0.752, 0.19, 0.82, 0.262], pole: "W" }] },
  { name: "adventure-school-of-war", frames: 12, height: 180, flags: [
    { box: [0.13, 0.03, 0.218, 0.13], pole: "E" }, { box: [0.73, 0.02, 0.8, 0.105], pole: "W" }, { box: [0, 0.26, 0.05, 0.36], pole: "E" }, { box: [0.92, 0.245, 1, 0.345], pole: "W" }] },
  { name: "adventure-cartographer", frames: 12, height: 200, flags: [{ box: [0.52, 0.01, 0.64, 0.09], pole: "W" }] },
  { name: "creature-bank-bandit-camp", frames: 12, height: 200, flags: [{ box: [0.72, 0.02, 0.87, 0.21], pole: "W" }] },
  { name: "creature-bank-cyclops-stockpile", frames: 12, height: 200, flags: [{ box: [0.62, 0.25, 0.73, 0.385], pole: "N" }] },
  { name: "dwellings/external-dwelling-archer", frames: 12, height: 96, flags: [{ box: [0.6, 0.08, 0.76, 0.225], pole: "W" }] },
  { name: "dwellings/external-dwelling-pikeman", frames: 12, height: 96, flags: [{ box: [0.51, 0.03, 0.68, 0.2], pole: "W" }] },
  { name: "dwellings/external-dwelling-black_knight", frames: 12, height: 96, flags: [{ box: [0.8, 0.24, 0.92, 0.37], pole: "W" }] },
  { name: "dwellings/external-dwelling-goblin", frames: 12, height: 96, flags: [{ box: [0.15, 0.13, 0.29, 0.33], pole: "N" }] },
  { name: "dwellings/external-dwelling-ogre", frames: 12, height: 96, flags: [{ box: [0.08, 0.17, 0.2, 0.38], pole: "N" }] },
  { name: "dwellings/external-dwelling-orc", frames: 12, height: 96, flags: [{ box: [0.12, 0.53, 0.25, 0.73], pole: "N" }] },
];

await fs.mkdir(OUTPUT, { recursive: true });
for (const sprite of SPRITES.filter(({ name }) => name.includes(process.argv[2] ?? ""))) {
  const { data, info } = await sharp(path.join(SOURCE, `${sprite.name}.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const image = { data, width: info.width, height: info.height };
  const width = Math.round((info.width * sprite.height) / info.height);
  const columns = Math.ceil(Math.sqrt(sprite.frames));
  const frames = await Promise.all(Array.from({ length: sprite.frames }, async (_, frame) => {
    const out = Buffer.from(data);
    const turn = (frame / sprite.frames) * TAU;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        for (const disc of sprite.discs ?? []) {
          const pixel = turnDisc(image, x, y, (sprite.clockwise === false ? -1 : 1) * turn, disc);
          if (!pixel) continue;
          // The gaps between the spokes turn too: transparency moves along.
          for (let k = 0; k < 4; k++) out[i + k] = pixel[k];
          break;
        }
        for (const flag of sprite.flags ?? []) {
          const pixel = rippleFlag(image, x, y, frame / sprite.frames, flag);
          if (!pixel) continue;
          for (let k = 0; k < 4; k++) out[i + k] = pixel[k];
          break;
        }
        const swung = sprite.swing && swingPart(image, x, y, frame / sprite.frames, sprite.swing);
        if (swung) for (let k = 0; k < 4; k++) out[i + k] = swung[k];
        const own = [data[i], data[i + 1], data[i + 2], data[i + 3]];
        const flow = sprite.flow;
        if (flow && (flow.only ?? isWater)(own) && (!flow.inside || inPolygon(x, y, flow.inside))) {
          const ripple = Math.sin(TAU * (y / flow.wave + Math.sin(x * 0.21) * 0.2 - (frame / sprite.frames) * flow.speed));
          const light = ripple > 0.45 ? 62 : ripple * 20;
          for (let k = 0; k < 3; k++) out[i + k] = Math.max(0, Math.min(255, own[k] + light * (k === 0 ? 0.8 : 1)));
        }
      }
    }
    return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(width, sprite.height).png().toBuffer();
  }));
  const rows = Math.ceil(sprite.frames / columns);
  const target = path.join(OUTPUT, `${path.basename(sprite.name)}.webp`);
  await sharp({ create: { width: width * columns, height: sprite.height * rows, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(frames.map((input, frame) => ({ input, left: (frame % columns) * width, top: Math.floor(frame / columns) * sprite.height })))
    .webp({ quality: 88, alphaQuality: 100 }).toFile(target);
  console.log(`${sprite.name}: ${sprite.frames} frames of ${width}x${sprite.height}, ${columns} columns, ${Math.round((await fs.stat(target)).size / 1024)} KB`);
}
