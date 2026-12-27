import { cellBorder, LIQUID_PATTERN, TAU, type LiquidPaint } from "@/lib/rendering/phaser/liquidTexture";

/**
 * Molten rock: plates of cooling crust drift on a fire that shows between them,
 * and waves of heat run along the cracks. The painted ground stays visible
 * through the crust.
 */
export const LAVA_PAINT: LiquidPaint = {
  key: "my-heroes-lava-surface",
  frames: 36,
  frameMs: 120,
  surface(u, v, time) {
    // Cracks wind instead of running straight.
    const bu = u + Math.sin(TAU * (v / 2 + time)) * 0.07, bv = v + Math.sin(TAU * (u / 2 - time)) * 0.07;
    const crack = cellBorder(bu, bv, time, 1.5, 0.3);
    const vein = cellBorder(bu + 1.7, bv + 0.6, -time, 3.5, 0.2);
    const heat = 0.5
      + 0.3 * Math.sin(TAU * ((u + 2 * v) / LIQUID_PATTERN - 2 * time))
      + 0.2 * Math.sin(TAU * ((3 * u - v) / LIQUID_PATTERN + 3 * time));
    const river = 0.07 + 0.17 * heat;
    if (crack < river) {
      const core = 1 - crack / river;
      if (core > 0.72 && heat > 0.5) return [255, 238, 142, 255];
      if (core > 0.45) return [255, 172 + heat * 34, 46, 255];
      if (core > 0.2) return [244, 106 + heat * 30, 20, 255];
      return [196, 50 + heat * 18, 14, 255];
    }
    if (crack < river + 0.07) return [112, 24, 12, 225];
    // Thin embers glow inside the plates where the heat passes.
    if (vein < 0.05 && heat > 0.62) return [222, 78, 20, 210];
    if (crack > 0.62) return [70, 44, 42, 150];
    return [38, 20, 22, 150];
  },
  shore(away, along, time) {
    const reach = 0.07 + 0.03 * Math.sin(TAU * (2 * along + time));
    return away < reach ? [24, 14, 16, 200] : away < reach + 0.05 ? [255, 150, 40, 150] : null;
  },
};
