import Phaser from "phaser";

const CELL = 256;
// Anything registered by its position may stick out of its cell by this much.
const MARGIN = 140;

type Cell = { x: number; y: number; items: Phaser.GameObjects.Image[]; visible: boolean };
type Area = { left: number; right: number; top: number; bottom: number };
type Patch = Area & { graphics: Phaser.GameObjects.Graphics };

const AREA_KEY = "drawn-area";

/** Tells where a Graphics draws, so that it is skipped when off screen. */
export function markDrawnArea(graphics: Phaser.GameObjects.Graphics, left: number, top: number, right: number, bottom: number) {
  graphics.setData(AREA_KEY, { left, top, right, bottom } satisfies Area);
}

/**
 * Hides the still parts of the map (ground, sides, roads, board edge) lying off
 * screen. Phaser draws everything a container holds: a large map is some 16,000
 * pieces, of which a tenth is on screen.
 */
export class ViewportCulling {
  private readonly cells = new Map<string, Cell>();
  private readonly patches = new Map<string, Patch>();
  private lastKey = "";

  /** The Graphics shared by the tiles around this point, for one kind of drawing. */
  patch(key: string, x: number, y: number, create: () => Phaser.GameObjects.Graphics) {
    let patch = this.patches.get(key);
    if (!patch) {
      patch = { graphics: create(), left: x, right: x, top: y, bottom: y };
      this.patches.set(key, patch);
    }
    patch.left = Math.min(patch.left, x); patch.right = Math.max(patch.right, x);
    patch.top = Math.min(patch.top, y); patch.bottom = Math.max(patch.bottom, y);
    return patch.graphics;
  }

  /** Registers the pictures of a layer, and its Graphics marked by `markDrawnArea`. */
  addPartsOf(layer: Phaser.GameObjects.Container) {
    for (const item of layer.list) {
      if (item instanceof Phaser.GameObjects.Graphics) {
        const area = item.getData(AREA_KEY) as Area | undefined;
        if (area) this.patches.set(`area:${this.patches.size}`, { graphics: item, ...area });
      }
      if (!(item instanceof Phaser.GameObjects.Image)) continue;
      // Oversized pictures are left alone.
      if (item.displayWidth > MARGIN || item.displayHeight > MARGIN) continue;
      const x = Math.floor(item.x / CELL), y = Math.floor(item.y / CELL), key = `${x}:${y}`;
      let cell = this.cells.get(key);
      if (!cell) this.cells.set(key, (cell = { x: x * CELL, y: y * CELL, items: [], visible: true }));
      cell.items.push(item);
    }
    this.lastKey = "";
  }

  update(view: Phaser.Geom.Rectangle) {
    const key = [view.x, view.y, view.right, view.bottom].map((value) => Math.round(value / 32)).join(":");
    if (key === this.lastKey) return;
    this.lastKey = key;
    const left = view.x - MARGIN - 32, right = view.right + MARGIN + 32, top = view.y - MARGIN - 32, bottom = view.bottom + MARGIN + 32;
    for (const cell of this.cells.values()) {
      const visible = cell.x + CELL >= left && cell.x <= right && cell.y + CELL >= top && cell.y <= bottom;
      if (visible === cell.visible) continue;
      cell.visible = visible;
      for (const item of cell.items) item.visible = visible;
    }
    for (const patch of this.patches.values()) {
      patch.graphics.visible = patch.right >= left && patch.left <= right && patch.bottom >= top && patch.top <= bottom;
    }
  }

  clear() {
    this.cells.clear();
    this.patches.clear();
    this.lastKey = "";
  }
}
