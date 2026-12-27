import type Phaser from "phaser";

const COLUMNS = 6;
const REDRAW_MS = 80;

export type BannerCloth = { x: number; top: number; width: number; height: number; color: number };

const shade = (color: number, factor: number) => {
  const channel = (shift: number) => Math.max(0, Math.min(255, Math.round(((color >> shift) & 0xff) * factor)));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
};

/** Owner's cloth with its pole, rippling away from the pole. */
export function drawWavingBanner(
  graphics: Phaser.GameObjects.Graphics,
  cloth: BannerCloth,
  pole: { width: number; bottom: number },
  time: number,
) {
  const { x, top, width, height, color } = cloth;
  const lift = (column: number) => Math.sin(time * 0.0075 - column * 1.05) * height * 0.17 * (column / COLUMNS);
  const at = (column: number) => x + (width * column) / COLUMNS;
  graphics.clear();
  graphics.lineStyle(pole.width, 0x17120d, 1);
  graphics.lineBetween(x, pole.bottom, x, top - 2);
  for (let column = 0; column < COLUMNS; column++) {
    const x0 = at(column), x1 = at(column + 1), y0 = top + lift(column), y1 = top + lift(column + 1);
    // Folds facing the light are paler.
    graphics.fillStyle(shade(color, 1 + (y0 - y1) * 0.16), 1);
    graphics.fillTriangle(x0, y0, x1, y1, x1, y1 + height);
    graphics.fillTriangle(x0, y0, x1, y1 + height, x0, y0 + height);
  }
  graphics.lineStyle(1, 0xffffff, 0.9);
  for (let column = 0; column < COLUMNS; column++) {
    const x0 = at(column), x1 = at(column + 1), y0 = top + lift(column), y1 = top + lift(column + 1);
    graphics.lineBetween(x0, y0, x1, y1);
    graphics.lineBetween(x0, y0 + height, x1, y1 + height);
  }
  graphics.lineBetween(at(COLUMNS), top + lift(COLUMNS), at(COLUMNS), top + lift(COLUMNS) + height);
}

/** Redraws the banner as time goes, a dozen times a second at most. */
export function createBannerWave(graphics: Phaser.GameObjects.Graphics, cloth: BannerCloth, pole: { width: number; bottom: number }) {
  const offset = Math.random() * 1000;
  let drawnAt = -Infinity;
  drawWavingBanner(graphics, cloth, pole, offset);
  return (time: number) => {
    if (Math.abs(time - drawnAt) < REDRAW_MS) return;
    drawnAt = time;
    drawWavingBanner(graphics, cloth, pole, time + offset);
  };
}
