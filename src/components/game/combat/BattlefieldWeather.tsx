import type { CSSProperties } from "react";
import type { CombatEnvironmentTheme } from "@/lib/game/types";
import { hashSeed } from "@/lib/game/engine/rng";

type Weather = { kind: "snow" | "ember" | "pollen" | "dust" | "firefly"; count: number; seconds: number };

const WEATHER: Record<CombatEnvironmentTheme, Weather> = {
  grass: { kind: "pollen", count: 14, seconds: 17 },
  forest: { kind: "pollen", count: 18, seconds: 19 },
  settlement: { kind: "pollen", count: 10, seconds: 18 },
  building: { kind: "pollen", count: 10, seconds: 18 },
  dirt: { kind: "dust", count: 12, seconds: 13 },
  road: { kind: "dust", count: 10, seconds: 14 },
  mountain: { kind: "dust", count: 12, seconds: 15 },
  sand: { kind: "dust", count: 20, seconds: 9 },
  coast: { kind: "dust", count: 10, seconds: 14 },
  water: { kind: "dust", count: 8, seconds: 12 },
  snow: { kind: "snow", count: 44, seconds: 11 },
  swamp: { kind: "firefly", count: 16, seconds: 9 },
  lava: { kind: "ember", count: 26, seconds: 8 },
};

/** Snow, embers, pollen or dust drifting over the battlefield. Moved by CSS only. */
export function BattlefieldWeather({ theme }: { theme: CombatEnvironmentTheme }) {
  const weather = WEATHER[theme] ?? WEATHER.grass;
  return (
    <div className="pointer-events-none absolute inset-0 z-[20] overflow-hidden" aria-hidden="true" data-testid="battlefield-weather" data-weather={weather.kind}>
      {Array.from({ length: weather.count }, (_, index) => {
        const random = (salt: string) => (hashSeed(`${weather.kind}:${index}:${salt}`) % 1000) / 1000;
        const seconds = weather.seconds * (0.7 + random("speed") * 0.6);
        return (
          <span
            key={index}
            className={`combat-weather combat-weather-${weather.kind}`}
            style={{
              left: `${random("x") * 100}%`,
              top: `${random("y") * 100}%`,
              animationDuration: `${seconds.toFixed(2)}s`,
              animationDelay: `${(-random("delay") * seconds).toFixed(2)}s`,
              "--weather-size": `${(2.5 + random("size") * 3.5).toFixed(1)}px`,
            } as CSSProperties}
          />
        );
      })}
    </div>
  );
}
