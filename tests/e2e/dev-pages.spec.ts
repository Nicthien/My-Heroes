import { expect, test } from "@playwright/test";

/**
 * Smoke coverage for the /dev/* preview pages.
 *
 * These pages exercise the heaviest rendering components (HUD, CombatScreen,
 * PhaserMapRenderer, sprite assets) with mocked state — so making sure they
 * render without runtime errors gives a cheap safety net for refactors in:
 *   - src/components/game/hud/HUD.tsx
 *   - src/components/game/combat/CombatScreen.tsx
 *   - src/lib/rendering/phaser/PhaserMapRenderer.ts
 *   - src/lib/rendering/phaser/assets.ts
 *   - src/lib/game/engine/* (via /dev/rmg)
 */

type DevPage = {
  path: string;
  expect: { selector: string; description: string };
};

const DEV_PAGES: DevPage[] = [
  { path: "/dev/hud",          expect: { selector: "body",   description: "HUD preview body" } },
  { path: "/dev/hud-build",    expect: { selector: "body",   description: "HUD build preview body" } },
  { path: "/dev/combat",       expect: { selector: "body",   description: "Combat preview body" } },
  { path: "/dev/combat-modals", expect: { selector: "body",  description: "Combat modals preview body" } },
  { path: "/dev/admin-observer", expect: { selector: "[data-testid='admin-observer-panel']", description: "Admin observer panel" } },
  { path: "/dev/admin-bug-reports", expect: { selector: "[data-testid='admin-bug-reports']", description: "Admin bug reports panel" } },
  { path: "/dev/admin-dashboard", expect: { selector: "[data-testid='admin-dashboard-tabs']", description: "Tabbed admin dashboard" } },
  { path: "/dev/sprites",      expect: { selector: "body",   description: "Sprite gallery body" } },
  { path: "/dev/map-showcase", expect: { selector: "body",   description: "Map showcase body" } },
  { path: "/dev/map-showcase?dwellings=1", expect: { selector: "body", description: "Dwellings and creature banks gallery body" } },
  { path: "/dev/map-showcase?size=S", expect: { selector: "body", description: "Generated Phaser map showcase body" } },
  { path: "/dev/map-showcase?size=S&fog=partial", expect: { selector: "body", description: "Generated Phaser partial fog map showcase body" } },
  { path: "/dev/map-showcase?night=1", expect: { selector: "body", description: "Night-mode map showcase body" } },
  { path: "/dev/rmg",          expect: { selector: "body",   description: "RMG preview body" } },
  { path: "/dev/sound",        expect: { selector: "[data-testid='dev-sound-volume']", description: "Audio test bench" } },
  { path: "/dev/leaderboard",  expect: { selector: "body",   description: "Leaderboard preview body" } },
  { path: "/dev/ai",           expect: { selector: "[data-testid='ai-navigation-decisions']", description: "AI navigation decisions panel" } },
];

test.describe("Smoke — /dev/* preview pages render without errors", () => {
  for (const devPage of DEV_PAGES) {
    test(`${devPage.path} renders without runtime errors`, async ({ page }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      const IGNORED_PATTERNS = [
        /supabase/i,
        /fetch/i,
        /network/i,
        /cors/i,
        /failed to load resource/i, // Static asset 401/403/404 against placeholder Supabase
        /the server responded with a status of (401|403|404)/i,
      ];

      page.on("console", (message) => {
        if (message.type() === "error") {
          const text = message.text();
          if (IGNORED_PATTERNS.some((rx) => rx.test(text))) return;
          consoleErrors.push(text);
        }
      });
      page.on("pageerror", (error) => {
        pageErrors.push(error.message);
      });

      const response = await page.goto(devPage.path, { waitUntil: "domcontentloaded" });
      expect(response, `expected a response for ${devPage.path}`).not.toBeNull();
      expect(response!.status(), `unexpected status for ${devPage.path}`).toBeLessThan(400);

      await expect(page.locator(devPage.expect.selector)).toBeVisible();

      // Give async loaders (Phaser, sprite preloads) a brief window to fail loudly.
      await page.waitForTimeout(1500);

      expect(pageErrors, `uncaught page errors on ${devPage.path}:\n${pageErrors.join("\n")}`).toEqual([]);
      expect(consoleErrors, `console errors on ${devPage.path}:\n${consoleErrors.join("\n")}`).toEqual([]);
    });
  }

  test("audio settings popup is available from HUD and combat previews", async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("my-heroes:audio:muted", "true");
    });

    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });
    await page.getByTestId("game-menu-button").click();
    await page.getByTestId("menu-options").click();
    await expect(page.getByTestId("options-dialog")).toBeVisible();
    await expect(page.getByLabel("Muet")).toBeVisible();
    await expect(page.getByLabel("Musique aventure")).toBeVisible();
    await expect(page.getByLabel("Musique combat")).toBeVisible();
    await expect(page.getByLabel("Effets")).toBeVisible();

    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    await page.getByTestId("game-menu-button").click();
    await page.getByTestId("menu-options").click();
    await expect(page.getByTestId("options-dialog")).toBeVisible();
    await expect(page.getByLabel("Muet")).toBeVisible();
    await expect(page.getByLabel("Musique aventure")).toBeVisible();
    await expect(page.getByLabel("Musique combat")).toBeVisible();
    await expect(page.getByLabel("Effets")).toBeVisible();
  });

  test("keyboard shortcuts panel renders and relabels keys per layout", async ({ page }) => {
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });
    await page.getByTestId("game-menu-button").click();
    await page.getByTestId("menu-options").click();
    await expect(page.getByTestId("options-dialog")).toBeVisible();

    // The dialog is tabbed (Sound / Graphics / Keyboard) — open the Keyboard tab.
    await page.getByTestId("options-tab-keyboard").click();
    await expect(page.getByText("Caméra haut")).toBeVisible();

    // Camera up is bound to the physical "KeyW" code. The layout setting only
    // relabels it: "Z" on French AZERTY, "W" on English QWERTY — same key.
    const cameraUpRow = page.locator("li", { hasText: "Caméra haut" });
    await page.getByRole("radio", { name: "Français (AZERTY)" }).click();
    await expect(cameraUpRow.getByRole("button")).toHaveText("Z");
    await page.getByRole("radio", { name: "Anglais (QWERTY)" }).click();
    await expect(cameraUpRow.getByRole("button")).toHaveText("W");
  });

  test("combat town preview renders siege sprites", async ({ page }) => {
    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    // A click made before React is ready is lost: repeat it until the board changes.
    await expect(async () => {
      await page.getByRole("button", { name: "Ville" }).click();
      await expect(page.getByTestId("siege-overlay")).toBeAttached({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.locator('img[src*="/assets/sprites/map/wall-rampart-cube.png"]').first()).toBeVisible();
    await expect(page.locator('img[src*="/assets/sprites/map/gate-N-S.webp"]').first()).toBeVisible();
    await expect(page.locator('img[src*="/assets/sprites/siege/tower-castle-"]').first()).toBeVisible();
    await expect(page.locator('img[src*="/assets/sprites/siege/tower-castle-"]')).toHaveCount(2);
    await expect(page.locator('img[src*="/assets/sprites/siege/moat-castle.webp"]').first()).toBeVisible();
    await expect(page.getByTestId("combat-cell-7-6")).not.toHaveAttribute("data-terrain-feature", /.+/);
    await expect(page.getByTestId("combat-cell-7-6")).toHaveAttribute("data-siege-moat", "true");
    await expect(page.getByTestId("combat-cell-7-6").locator('img[src*="moat-castle.webp"]')).toBeVisible();
    await expect(page.getByTestId("combat-cell-7-6").locator('img[src*="water-tile-"]')).toHaveCount(0);
    await expect(page.getByTestId("combat-cell-8-2")).not.toHaveAttribute("data-terrain-feature", /.+/);
    await expect(page.getByTestId("combat-cell-7-9")).toHaveAttribute("data-siege-moat", "true");
    await expect(page.getByTestId("combat-cell-7-9").locator('img[src*="moat-castle.webp"]')).toBeVisible();

    const towerPlacement = await page.evaluate(() => {
      const towerRects = Array.from(document.querySelectorAll('img[src*="/assets/sprites/siege/tower-castle-"]')).map((img) => {
        const rect = img.getBoundingClientRect();
        return { centerX: rect.x + rect.width / 2, baseY: rect.y + rect.height };
      });
      const targetRects = [
        { wall: "8-3", rear: "9-3" },
        { wall: "8-7", rear: "9-7" },
      ].map(({ wall, rear }) => {
        const wallRect = document.querySelector(`[data-testid="combat-cell-${wall}"]`)?.getBoundingClientRect();
        const rearRect = document.querySelector(`[data-testid="combat-cell-${rear}"]`)?.getBoundingClientRect();
        return wallRect && rearRect
          ? {
              wallCenterX: wallRect.x + wallRect.width / 2,
              rearCenterX: rearRect.x + rearRect.width / 2,
              rearCenterY: rearRect.y + rearRect.height / 2,
            }
          : null;
      });
      return towerRects.map((tower, index) => {
        const target = targetRects[index];
        return target
          ? {
              afterWall: tower.centerX - target.wallCenterX,
              beforeRearCenter: target.rearCenterX - tower.centerX,
              baseDy: tower.baseY - target.rearCenterY,
            }
          : null;
      });
    });
    expect(towerPlacement).toHaveLength(2);
    for (const placement of towerPlacement) {
      expect(placement).not.toBeNull();
      expect(placement!.afterWall).toBeGreaterThan(20);
      expect(placement!.beforeRearCenter).toBeGreaterThan(20);
      expect(placement!.baseDy).toBeGreaterThanOrEqual(-24);
      expect(placement!.baseDy).toBeLessThanOrEqual(-8);
    }

    const siegeDepths = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>("[data-siege-depth-y]"))
        .map((element) => ({
          id: element.dataset.testid ?? "",
          y: Number(element.dataset.siegeDepthY),
          zIndex: Number(window.getComputedStyle(element).zIndex),
        }))
        .sort((a, b) => a.y - b.y || a.zIndex - b.zIndex)
    );
    expect(siegeDepths.length).toBeGreaterThan(4);
    for (let i = 0; i < siegeDepths.length; i++) {
      for (let j = i + 1; j < siegeDepths.length; j++) {
        if (siegeDepths[i].y < siegeDepths[j].y) {
          expect(siegeDepths[i].zIndex, `${siegeDepths[i].id} should render behind ${siegeDepths[j].id}`).toBeLessThan(siegeDepths[j].zIndex);
        }
      }
    }
  });

  test("combat naval preview floors the deck with ship planking", async ({ page }) => {
    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    // The naval theme is a fight on a ship's deck: every battle tile is floored
    // with the wooden deck planking texture, not the sandy coast textures.
    // A click made before React is ready is lost: repeat it until the board changes.
    await expect(async () => {
      await page.getByRole("button", { name: "Naval" }).click();
      const deckTileCount = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>("span"))
          .filter((span) => window.getComputedStyle(span).backgroundImage.includes("terrain/deck/deck-"))
          .length
      );
      expect(deckTileCount).toBeGreaterThan(0);
    }).toPass({ timeout: 15_000 });
    await expect(page.locator('img[src*="naval-"]')).toHaveCount(2);
    await expect(page.locator('img[src*="boulder-cluster.webp"]')).toHaveCount(0);
    await expect(page.locator('img[src*="grass-bramble-mound.webp"]')).toHaveCount(0);
  });

  test("combat scenery uses the map sprites of the terrain", async ({ page }) => {
    await page.goto("/dev/combat?theme=snow", { waitUntil: "domcontentloaded" });
    await expect(page.locator('img[src*="massif-mountain-snowcap"]').first()).toBeVisible();
    await expect(page.locator('img[src*="snow-pine-grove"]').first()).toBeVisible();
    await expect(page.locator('img[src*="grass-oak-copse"]')).toHaveCount(0);
  });

  test("combat troops strike and vanish, and never slip under the tiles", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("battlefield-weather")).toHaveAttribute("data-weather", "pollen");
    // Every short-lived step is recorded: they would be missed by polling.
    await page.evaluate(() => {
      const seen = new Set<string>();
      (window as unknown as { seen: Set<string> }).seen = seen;
      const steps = ["combat-unit-attack-melee-defender", "combat-melee-slash", "combat-unit-lie-and-fade", "combat-damage-rise"];
      document.addEventListener("animationstart", (event) => {
        if (steps.includes(event.animationName)) seen.add(event.animationName);
      });
    });
    // The acting stack goes up two rows: it must stay in front of the
    // tiles it crosses, including those of the row it leaves.
    const mover = page.getByTestId("combat-unit-def-11").locator("..");
    const depth = () => mover.evaluate((element) => Number(getComputedStyle(element).zIndex));
    const before = await depth();
    await page.getByRole("button", { name: "Assaut", exact: true }).click();
    await page.waitForTimeout(300);
    expect(await depth()).toBeGreaterThanOrEqual(before);
    const steps = ["combat-damage-rise", "combat-melee-slash", "combat-unit-attack-melee-defender", "combat-unit-lie-and-fade"];
    const allSeen = (timeout: number) => expect.poll(
      () => page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen].sort()),
      { timeout },
    ).toEqual(steps);
    // The slash lasts 0.4 s: a busy machine may skip it, so the assault is played again.
    await allSeen(8_000).catch(async () => {
      await page.getByRole("button", { name: "Milieu", exact: true }).click();
      await page.waitForTimeout(2_500);
      await page.getByRole("button", { name: "Assaut", exact: true }).click();
      await allSeen(15_000);
    });
    // Nothing is left of the fall afterwards.
    await expect(page.locator(".combat-unit-fallen")).toHaveCount(0);
    await expect(page.getByTestId("combat-damage-number")).toHaveCount(0);
  });

  for (const { unit, poses } of [
    { unit: "swordsman", poses: ["attack", "combat-sheet-attack", "combat-sheet-fall", "combat-sheet-frames", "fall", "hurt", "idle", "walk"] },
    { unit: "archer", poses: ["combat-sheet-fall", "combat-sheet-frames", "combat-sheet-shoot", "fall", "hurt", "idle", "shoot", "walk"] },
  ]) test(`a drawn ${unit} plays all its movements`, async ({ page }) => {
    // The duel loops: a slow machine may miss a blow the first time round.
    test.setTimeout(60_000);
    await page.addInitScript(() => {
      const poses = new Set<string>();
      (window as unknown as { poses: Set<string> }).poses = poses;
      new MutationObserver(() => {
        document.querySelectorAll<HTMLElement>(".combat-sheet").forEach((sheet) => poses.add(sheet.dataset.pose ?? ""));
      }).observe(document, { childList: true, subtree: true });
      document.addEventListener("animationstart", ({ animationName }) => {
        if (animationName.startsWith("combat-sheet-")) poses.add(animationName);
      });
    });
    await page.goto(`/dev/combat?duel=${unit}`, { waitUntil: "domcontentloaded" });
    await expect.poll(
      () => page.evaluate(() => [...(window as unknown as { poses: Set<string> }).poses].sort()),
      { timeout: 45_000 },
    ).toEqual(poses);
  });

  test("combat stays still when animations are turned off", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("my-heroes:display:animations-enabled", "false"));
    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    const tree = page.locator(".combat-tree-sway").first();
    await expect(tree).toBeAttached();
    expect(await tree.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
    await expect(page.getByTestId("battlefield-weather")).toHaveCount(0);
  });

  test("pending HUD lobby panel is centered", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/dev/hud?status=pending", { waitUntil: "domcontentloaded" });

    const lobbyTitle = page.getByText("Salle d'attente");
    await expect(lobbyTitle).toBeVisible();

    const panelBox = await page.getByTestId("pending-lobby-panel").boundingBox();
    expect(panelBox).not.toBeNull();

    const panelCenterX = panelBox!.x + panelBox!.width / 2;
    const panelCenterY = panelBox!.y + panelBox!.height / 2;
    expect(Math.abs(panelCenterX - 640)).toBeLessThanOrEqual(8);
    expect(Math.abs(panelCenterY - 360)).toBeLessThanOrEqual(8);
  });

  test("the waiting room gives the invitation link in the Windows app", async ({ page, baseURL }) => {
    const link = "http://192.168.1.20:47600/invitation/ABC";
    let open = false;
    await page.addInitScript((key) => {
      let config: object = {};
      Object.defineProperty(window, key, { get: () => ({ ...config, localMode: true }), set: (value) => { config = value; } });
    }, "__MYHEROES_CONFIG__");
    await page.route("**/local/friends**", (route) => {
      if (route.request().url().endsWith("/open")) open = true;
      return route.fulfill({ json: { open, links: open ? [{ kind: "local", name: "Wi-Fi", url: link }] : [] }, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    });
    await page.goto(new URL("/dev/hud?status=pending&seats=4", baseURL!.replace("localhost", "127.0.0.1")).href, { waitUntil: "domcontentloaded" });
    const invite = page.getByTestId("lobby-invite");
    await invite.getByRole("button", { name: "Inviter des amis" }).click();
    await expect(invite.getByTestId("friends-link-local")).toHaveValue(link);
    await expect(page.getByTestId("start-game")).toBeInViewport();
  });

  test("the waiting room goes from the web link to the direct one", async ({ page, baseURL }) => {
    const relayLink = "https://myheroes.nthstudio.eu/rejoindre/abcdefghijklmnop";
    const link = `myheroes://203.0.113.7:47601/ABCDEFGHJK/${"a".repeat(43)}`;
    let direct = false;
    let open = false;
    await page.addInitScript((key) => {
      let config: object = {};
      Object.defineProperty(window, key, { get: () => ({ ...config, localMode: true }), set: (value) => { config = value; } });
    }, "__MYHEROES_CONFIG__");
    await page.route("**/local/friends**", (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname.endsWith("/internet/open")) open = true;
      if (pathname.endsWith("/internet/direct")) direct = true;
      const internet = open ? { status: "open", relayLink, relayLost: false, direct, link: direct ? link : null, reason: null, port: 47601, localAddress: null } : { status: "closed" };
      return route.fulfill({ json: { open: true, links: [], internet }, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    });
    await page.goto(new URL("/dev/hud?status=pending&seats=4", baseURL!.replace("localhost", "127.0.0.1")).href, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Jouer par Internet" }).click();
    await expect(page.getByTestId("friends-link-internet")).toHaveValue(relayLink);
    await expect(page.getByTestId("friends-link-direct")).toHaveCount(0);
    await page.getByRole("button", { name: "Lien direct vers mon PC" }).click();
    await expect(page.getByTestId("friends-link-direct")).toHaveValue(link);
    await expect(page.getByTestId("friends-link-internet")).toHaveValue(relayLink);
  });

  for (const mode of ["solo", "multi", "internet"] as const) {
    test(`a new ${mode} game asks for the mode first`, async ({ page, baseURL }) => {
      const calls: string[] = [];
      await page.addInitScript((key) => {
        let config: object = {};
        Object.defineProperty(window, key, { get: () => ({ ...config, localMode: true }), set: (value) => { config = value; } });
      }, "__MYHEROES_CONFIG__");
      await page.addInitScript(() => window.localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
      await page.route("**/api/games**", (route) => {
        const request = route.request();
        if (request.method() !== "POST") return route.fulfill({ json: [] });
        calls.push(new URL(request.url()).pathname);
        return route.fulfill({ status: 201, json: { id: "new-game" } });
      });
      await page.route("**/api/games/new-game/start", (route) => {
        calls.push("/api/games/new-game/start");
        return route.fulfill({ json: {} });
      });
      await page.route("**/local/friends**", (route) => {
        if (route.request().method() === "POST") calls.push(new URL(route.request().url()).pathname);
        return route.fulfill({ json: { open: true, links: [] }, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      });
      await page.goto(new URL("/dev/dashboard", baseURL!.replace("localhost", "127.0.0.1")).href, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("button", { name: "Rejoindre un ami" })).toBeVisible();
      await page.getByRole("button", { name: "Nouvelle partie" }).click();
      await page.getByTestId(`game-mode-${mode}`).click();
      await page.getByRole("button", { name: "Suivant", exact: true }).click();
      await expect(page.getByLabel(mode === "solo" ? "Adversaires" : "Joueurs max")).toBeVisible();
      await page.getByTestId("create-game-submit").click();
      await page.waitForURL("**/game/new-game");
      expect(calls).toEqual(["/api/games", mode === "solo" ? "/api/games/new-game/start" : mode === "multi" ? "/local/friends/open" : "/local/friends/internet/open"]);
    });
  }

  test("ending the turn warns about heroes that can still move", async ({ page }) => {
    await page.goto("/dev/hud?idle=1", { waitUntil: "domcontentloaded" });
    await page.getByTestId("end-turn").click();
    const reminder = page.getByTestId("end-turn-reminder");
    await expect(reminder).toBeVisible();
    await expect(reminder.getByText("Leon")).toBeVisible();
    await page.getByTestId("end-turn-reminder-cancel").click();
    await expect(reminder).toHaveCount(0);

    // The option turns the reminder off for good.
    await page.getByTestId("game-menu-button").click();
    await page.getByTestId("menu-options").click();
    await page.getByTestId("options-tab-display").click();
    await page.getByLabel(/Prévenir avant la fin du tour/).uncheck();
    expect(await page.evaluate(() => window.localStorage.getItem("my-heroes:gameplay:end-turn-reminder"))).toBe("false");
  });

  test("week event is shown next to the calendar", async ({ page }) => {
    await page.goto("/dev/hud?week=2", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("week-event")).toBeVisible();
  });

  test("a Scholar can exchange spells in the meeting dialog", async ({ page }) => {
    let body: Record<string, unknown> | null = null;
    await page.route("**/api/games/*/action", async (route) => {
      body = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ json: { success: true } });
    });
    await page.goto("/dev/hero-meet", { waitUntil: "domcontentloaded" });
    await page.getByTestId("scholar-exchange").click();
    await expect.poll(() => body?.type).toBe("SCHOLAR_EXCHANGE");
  });

  test("start-of-game rules popup shows the objective and can be dismissed", async ({ page }) => {
    await page.goto("/dev/hud?rules=1", { waitUntil: "domcontentloaded" });

    const popup = page.getByTestId("game-rules-popup");
    await expect(popup).toBeVisible();
    await expect(popup.getByText("Règles de la partie")).toBeVisible();
    await expect(popup.getByText(/Objectif\s*:/)).toBeVisible();
    await expect(popup.getByText("Comment jouer")).toBeVisible();

    await page.getByTestId("game-rules-dismiss").click();
    await expect(page.getByTestId("game-rules-popup")).toHaveCount(0);
  });

  test("quest journal lists the goals and tells which one is reached", async ({ page }) => {
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });
    await page.getByTestId("game-menu-button").click();
    await page.getByTestId("menu-quests").click();
    const log = page.getByTestId("quest-log");
    await expect(log.getByText(/niveau 8/i)).toBeVisible();
    await expect(log.getByText("Objectif atteint : retournez voir l'érudit")).toHaveCount(1);
    await expect(log.getByText("Accomplie")).toHaveCount(1);
    await expect(log.getByText(/undefined|NaN/)).toHaveCount(0);
    await log.getByRole("button", { name: "Voir la hutte" }).first().click();
    await expect(log).toHaveCount(0);
  });

  test("campaign game shows its briefing, then its epilogue", async ({ page }) => {
    await page.goto("/dev/hud?rules=1&campaign=oath", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("campaign-briefing")).toContainText("Le serment");

    await page.goto("/dev/hud?campaign=oath&status=won", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("campaign-epilogue")).toContainText("Oskar s'enfuit");
    await expect(page.getByRole("button", { name: "Continuer la campagne" })).toBeVisible();
  });

  test("campaign dialog unlocks missions in order and starts one with its bonus", async ({ page }) => {
    let created: Record<string, unknown> | null = null;
    let started = false;
    // Shown on machines without a graphics card, over the buttons.
    await page.addInitScript(() => window.localStorage.setItem("my-heroes:dashboard:perf-warning-dismissed", "true"));
    await page.route("**/api/campaign", (route) =>
      route.fulfill({ json: { completed: [{ missionId: "oath", bestTurn: 12 }], running: {} } }));
    await page.route("**/api/games", async (route) => {
      if (route.request().method() !== "POST") return route.fulfill({ json: [] });
      created = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ json: { id: "campaign-game" } });
    });
    await page.route("**/api/games/campaign-game/start", async (route) => {
      started = true;
      await route.fulfill({ json: { success: true } });
    });

    await page.goto("/dev/dashboard", { waitUntil: "domcontentloaded" });
    await expect(async () => {
      if (!(await page.getByTestId("campaign-dialog").isVisible())) await page.getByTestId("open-campaign").click({ timeout: 1_000 });
      await expect(page.getByTestId("campaign-dialog")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    const dialog = page.getByTestId("campaign-dialog");
    await expect(dialog.getByText("Gagnée au tour 12")).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "La cité libre" })).toBeVisible();
    await expect(page.getByTestId("campaign-mission-war-chest")).toBeDisabled();
    await dialog.getByRole("radio").nth(1).click();
    await page.getByTestId("campaign-play").click();
    await expect.poll(() => started).toBe(true);
    expect(created).toMatchObject({ campaignMission: "free-city", campaignBonus: "resources" });
  });

  test("guided tutorial steps through the HUD and opens the hero panel", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/dev/hud?tutorial=1", { waitUntil: "domcontentloaded" });

    const tutorial = page.getByTestId("hud-tutorial");
    await expect(tutorial).toBeVisible();
    await expect(tutorial.getByText("Bienvenue dans My Heroes")).toBeVisible();
    await expect(tutorial.getByText("1/11")).toBeVisible();

    await page.getByTestId("tutorial-next").click();
    await expect(tutorial.getByText("2/11")).toBeVisible();
    await expect(page.getByTestId("tutorial-prev")).toBeVisible();

    await page.getByTestId("tutorial-prev").click();
    await expect(tutorial.getByText("1/11")).toBeVisible();

    // Advance to the hero-sheet step (7/11): the tour should open the hero panel.
    for (let i = 0; i < 6; i++) await page.getByTestId("tutorial-next").click();
    await expect(tutorial.getByText("7/11")).toBeVisible();
    await expect(page.getByTestId("hud-hero-panel")).toBeVisible();

    // The town step (8/11) opens the town panel.
    await page.getByTestId("tutorial-next").click();
    await expect(tutorial.getByText("8/11")).toBeVisible();
    await expect(page.getByTestId("hud-town-panel")).toBeVisible();

    await page.getByTestId("tutorial-skip").click();
    await expect(page.getByTestId("hud-tutorial")).toHaveCount(0);
  });

  test("help button reopens the tutorial after it was dismissed", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });

    // Default preview suppresses the auto-tour; the help entry in the menu forces it open.
    await expect(page.getByTestId("hud-tutorial")).toHaveCount(0);
    await page.getByTestId("game-menu-button").click();
    await page.getByTestId("hud-help-button").click();
    await expect(page.getByTestId("hud-tutorial")).toBeVisible();
  });

  test("admin observer can start an empty pending lobby from the center panel", async ({ page }) => {
    await page.goto("/dev/hud?status=pending&admin=1", { waitUntil: "domcontentloaded" });

    await expect(page.getByTestId("pending-lobby-panel")).toBeVisible();
    await expect(page.getByTestId("start-game")).toBeVisible();
    await expect(page.getByText(/En attente que/i)).toHaveCount(0);
  });

  test("admin observer sees the minimap without being a player", async ({ page }) => {
    await page.goto("/dev/hud?admin=1", { waitUntil: "domcontentloaded" });

    await expect(page.locator('[aria-label^="Images par seconde:"]').first()).toBeVisible();
    await expect(page.getByLabel("Mini carte").first()).toBeVisible();
    await expect(page.getByText("Exploration : 100%").first()).toBeVisible();
    await expect(page.getByText("Observation", { exact: true })).toHaveCount(1);
    await expect(page.getByTestId("end-turn")).toHaveCount(0);
    await expect(page.getByTestId("end-turn-mobile")).toHaveCount(0);
  });

  test("admin observer opens a hero sheet from the admin panel", async ({ page }) => {
    await page.goto("/dev/hud?admin=1", { waitUntil: "domcontentloaded" });

    await page.getByTestId("admin-observer-panel").getByRole("button", { name: /Aldric Niv\. 2/ }).click();

    await expect(page.getByText("Niveau 2 - XP 200")).toBeVisible();
    await expect(page.getByRole("button", { name: "Livre de sorts" })).toHaveCount(0);
  });

  test("minimap control overlay can be toggled", async ({ page }) => {
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });

    await expect(page.getByLabel("Mini carte").first()).toBeVisible();
    await expect(page.locator('[data-testid="minimap-control-overlay"]').first()).toBeVisible();

    await page.getByTestId("minimap-control-toggle").first().click();
    await expect(page.locator('[data-testid="minimap-control-overlay"]')).toHaveCount(0);

    await page.getByTestId("minimap-control-toggle").first().click();
    await expect(page.locator('[data-testid="minimap-control-overlay"]').first()).toBeVisible();
  });

  test("desktop HUD overview uses tabs and saves draggable positions", async ({ page }) => {
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });

    const overview = page.getByTestId("hud-overview-window");
    await expect(overview).toBeVisible();
    await expect(page.getByText("Carte").first()).toBeVisible();
    await expect(page.getByText("Joueurs").first()).toBeVisible();
    await expect(page.getByText("Leon").first()).toBeVisible();

    await overview.getByRole("button", { name: /Châteaux/ }).click();
    await expect(overview.getByText("Château Stellaire")).toBeVisible();
    await expect(overview.getByText("Aldric")).toHaveCount(0);

    await overview.getByRole("button", { name: /Mines/ }).click();
    await expect(overview.getByText("Mine d'or")).toBeVisible();
    await expect(overview.getByText("Château Stellaire")).toHaveCount(0);

    await overview.getByRole("button", { name: /Combats/ }).click();
    await expect(overview.getByText("Aucun combat actif.")).toBeVisible();

    await overview.getByRole("button", { name: /Journal/ }).click();
    await expect(overview.getByText("Leon Sticky-Fingers lance un combat contre des créatures.")).toBeVisible();
    const resourceEntry = overview.getByText("Leon Sticky-Fingers collecte des ressources.");
    await expect(resourceEntry).toBeVisible();
    await expect(overview.getByText("Leon Sticky-Fingers capture une mine.")).toBeVisible();
    await expect(overview.getByText("Le jour commence.")).toBeVisible();
    await expect(overview.getByText("Leon Sticky-Fingers déplace un héros.")).toHaveCount(0);
    await expect(overview.getByText("Adversaire termine son tour.")).toHaveCount(0);
    await expect(overview.getByText("actionType")).toHaveCount(0);
    await expect(resourceEntry.locator("xpath=ancestor::article")).toHaveAttribute("title", /Type : COLLECT_RESOURCE/);

    const before = await overview.boundingBox();
    expect(before).not.toBeNull();
    await page.mouse.move(before!.x + 30, before!.y + 16);
    await page.mouse.down();
    await page.mouse.move(before!.x - 90, before!.y + 60, { steps: 6 });
    await page.mouse.up();

    const moved = await overview.boundingBox();
    expect(moved).not.toBeNull();
    expect(Math.abs(moved!.x - before!.x)).toBeGreaterThan(40);

    await page.reload({ waitUntil: "domcontentloaded" });
    const restored = await page.getByTestId("hud-overview-window").boundingBox();
    expect(restored).not.toBeNull();
    expect(Math.abs(restored!.x - moved!.x)).toBeLessThan(8);

    await page.getByRole("button", { name: /Réinitialiser la position Suivi/ }).click();
    const reset = await page.getByTestId("hud-overview-window").boundingBox();
    expect(reset).not.toBeNull();
    expect(Math.abs(reset!.x - moved!.x)).toBeGreaterThan(40);
  });

  test("mobile HUD suivi exposes the player journal", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, locale: "fr-FR" });
    const page = await context.newPage();
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });

    await page.getByTestId("mobile-nav-actions").click();
    const drawer = page.getByTestId("mobile-hud-drawer");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: "Journal" }).click();
    await expect(drawer.getByText("Leon Sticky-Fingers collecte des ressources.")).toBeVisible();
    await expect(drawer.getByText("Leon Sticky-Fingers déplace un héros.")).toHaveCount(0);
    await expect(drawer.getByText("Adversaire termine son tour.")).toHaveCount(0);

    await context.close();
  });

  test("desktop HUD window follows a held drag smoothly", async ({ page }) => {
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });
    const overview = page.getByTestId("hud-overview-window");
    await expect(overview).toBeVisible();

    await page.getByRole("button", { name: /Réinitialiser la position Suivi/ }).click();
    const start = await overview.boundingBox();
    expect(start).not.toBeNull();

    await page.mouse.move(start!.x + 48, start!.y + 18);
    await page.mouse.down();
    for (let index = 1; index <= 8; index += 1) {
      await page.mouse.move(start!.x + 48 - index * 16, start!.y + 18 - index * 9);
      const current = await overview.boundingBox();
      expect(current).not.toBeNull();
      expect(current!.x).toBeLessThan(start!.x + 4);
      expect(current!.y).toBeLessThan(start!.y + 4);
    }
    await page.mouse.up();

    const end = await overview.boundingBox();
    expect(end).not.toBeNull();
    expect(end!.x).toBeLessThan(start!.x - 90);
    expect(end!.y).toBeLessThan(start!.y - 55);
  });

  test("admin minimap shows fully controlled explored zones", async ({ page }) => {
    await page.goto("/dev/hud?admin=1", { waitUntil: "domcontentloaded" });

    await expect(page.getByLabel("Mini carte").first()).toBeVisible();
    await expect(page.locator('[data-testid="minimap-control-overlay"][opacity="0.9"]').first()).toBeVisible();
  });

  test("minimap keeps neutral towns neutral instead of enemy-coloured", async ({ page }) => {
    await page.goto("/dev/hud?admin=1", { waitUntil: "domcontentloaded" });

    await expect(page.getByLabel("Mini carte").first()).toBeVisible();
    // Neutral town renders its own grey marker (not a player colour).
    const neutralTown = page.locator('[data-testid="minimap-neutral-town"]').first();
    await expect(neutralTown).toBeVisible();
    await expect(neutralTown).toHaveAttribute("fill", "#a8a29e");
    // Its zone (shared with a p2 dwelling) must not be painted as a fully
    // owned enemy zone, so no 0.9-opacity overlay should land on the town tile.
    await expect(
      page.locator('[data-testid="minimap-control-overlay"][opacity="0.9"][x="17"][y="16"]'),
    ).toHaveCount(0);
  });

  test("admin observer overlay groups map positions by player", async ({ page }) => {
    await page.goto("/dev/admin-observer?status=pending", { waitUntil: "domcontentloaded" });

    const panel = page.getByTestId("admin-observer-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Observation admin")).toBeVisible();
    await expect(panel.getByText("Leon Sticky-Fingers")).toBeVisible();
    await expect(panel.getByText("Héros (2)")).toBeVisible();
    await expect(panel.getByText("Châteaux (1)")).toBeVisible();
    await expect(panel.getByText("Mines (3)")).toBeVisible();
    await expect(panel.getByRole("button", { name: "Demarrer" })).toHaveCount(0);
  });

  test("admin observer can collapse players and inspect the journal", async ({ page }) => {
    await page.goto("/dev/admin-observer", { waitUntil: "domcontentloaded" });

    const panel = page.getByTestId("admin-observer-panel");
    await panel.getByRole("button", { name: /Réduire Leon Sticky-Fingers/ }).click();
    await expect(panel.getByText("Héros (2)")).toHaveCount(0);

    await panel.getByRole("button", { name: "Journal" }).click();
    await expect(panel.getByText("Leon Sticky-Fingers déplace un héros.")).toBeVisible();
    await expect(panel.getByText("actionType")).toHaveCount(0);

    await panel.getByRole("button", { name: "Détails" }).click();
    await expect(panel.getByText("actionType").first()).toBeVisible();
    await expect(panel.getByText("MOVE_HERO")).toBeVisible();
  });

  test("admin observer panel is draggable and resettable", async ({ page }) => {
    await page.goto("/dev/admin-observer", { waitUntil: "domcontentloaded" });

    const panel = page.getByTestId("admin-observer-panel");
    await expect(panel).toBeVisible();
    await page.getByRole("button", { name: "Réinitialiser la position du panneau admin" }).click();

    const start = await panel.boundingBox();
    expect(start).not.toBeNull();
    await page.mouse.move(start!.x + 80, start!.y + 16);
    await page.mouse.down();
    await page.mouse.move(start!.x + 180, start!.y + 86, { steps: 8 });
    await page.mouse.up();

    const moved = await panel.boundingBox();
    expect(moved).not.toBeNull();
    expect(moved!.x).toBeGreaterThan(start!.x + 80);
    expect(moved!.y).toBeGreaterThanOrEqual(start!.y);

    await page.reload({ waitUntil: "domcontentloaded" });
    const restored = await page.getByTestId("admin-observer-panel").boundingBox();
    expect(restored).not.toBeNull();
    expect(Math.abs(restored!.x - moved!.x)).toBeLessThan(8);

    await page.getByRole("button", { name: "Réinitialiser la position du panneau admin" }).click();
    const reset = await page.getByTestId("admin-observer-panel").boundingBox();
    expect(reset).not.toBeNull();
    expect(reset!.x).toBeLessThan(moved!.x - 80);
  });

  test("mobile HUD drawer filters heroes, towns, and actions", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "fr-FR",
    });
    const page = await context.newPage();
    try {
      await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });
      const drawer = page.getByTestId("mobile-hud-drawer");

      await page.getByTestId("mobile-nav-heroes").dispatchEvent("click");
      await expect(drawer.getByText("Héros (2)")).toBeVisible();
      await expect(drawer.getByText("Châteaux (1)")).toHaveCount(0);
      await expect(drawer.getByText("Mines (3)")).toHaveCount(0);

      await page.getByTestId("mobile-nav-towns").dispatchEvent("click");
      await expect(drawer.getByText("Châteaux (1)")).toBeVisible();
      await expect(drawer.getByText("Héros (2)")).toHaveCount(0);
      await expect(drawer.getByText("Mines (3)")).toHaveCount(0);

      await page.getByTestId("mobile-nav-actions").dispatchEvent("click");
      await expect(drawer.getByText("Mines (3)")).toBeVisible();
      await expect(drawer.getByText("Héros (2)")).toHaveCount(0);
      await expect(drawer.getByText("Châteaux (1)")).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("spell books are available from HUD and combat previews", async ({ page }) => {
    await page.goto("/dev/hud", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Livre de sorts" }).click();
    const adventureSpellBook = page.getByRole("dialog", { name: "Livre de sorts - Aventure" });
    await expect(adventureSpellBook).toBeVisible();
    await expect(page.getByRole("button", { name: "Air" })).toBeVisible();
    await expect(page.getByText("Vue de l'air")).toBeVisible();
    await adventureSpellBook.getByRole("button", { name: "Fermer" }).click();

    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Livre de sorts combat" }).click();
    await expect(page.getByRole("dialog", { name: "Livre de sorts - Combat" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Feu" })).toBeVisible();
    await expect(page.getByText("Flèche magique")).toBeVisible();
  });

  test("combat tactics phase blocks regular combat actions", async ({ page }) => {
    await page.route("**/api/games/dev-combat-game/combats/dev-combat/action", async (route) => {
      const action = route.request().postDataJSON() as { type?: string; q?: number; r?: number };
      const tacticsActive = action.type !== "TACTICS_END";
      const currentUnitId = tacticsActive ? null : "atk-0";
      const unit = {
        id: "atk-0",
        unitType: "pikeman",
        count: 12,
        health: 120,
        maxHealth: 10,
        position: 0,
        ownerPlayerId: "p1",
        heroId: "h1",
        participantId: null,
        joinsRound: 1,
        speed: 6,
        minDamage: 1,
        maxDamage: 3,
        ranged: false,
        shots: 0,
        hasRetaliated: false,
        defended: false,
        waited: false,
        morale: 0,
        moraleApplied: false,
        moraleBonus: false,
        side: "attacker",
        q: action.type === "TACTICS_MOVE" ? action.q : 1,
        r: action.type === "TACTICS_MOVE" ? action.r : 0,
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          combat: {
            id: "dev-combat",
            gameId: "dev-combat-game",
            mode: "MANUAL",
            status: "ACTIVE",
            attackerPlayerId: "p1",
            defenderPlayerId: "p2",
            attackerHeroId: "h1",
            defenderHeroId: "h2",
            neutralArmyId: null,
            currentPlayerId: currentUnitId ? "p1" : null,
            currentUnitId,
            round: 1,
            x: 4,
            y: 4,
            boardState: {
              units: [unit],
              terrain: [],
              ...(tacticsActive ? { tacticsPhase: { side: "attacker", maxColumn: 4 } } : {}),
            },
            turnQueue: ["atk-0"],
            actionLog: tacticsActive ? ["Phase de tactique."] : ["Phase de tactique.", "Phase de tactique terminée.", "Combat lance."],
            participants: [],
            reinforcementRequests: [],
            surrenderNegotiations: [],
            truces: [],
            result: null,
            visibility: "full",
          },
          result: null,
        }),
      });
    });
    await page.goto("/dev/combat", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Combat lance.")).toBeVisible();
    await page.getByRole("button", { name: "Tactique" }).click();

    await expect(page.getByRole("button", { name: "Phase de tactique", exact: true })).toBeVisible();
    await expect(page.getByText("Aucune unité sélectionnée")).toBeVisible();
    await expect(page.getByRole("button", { name: "Terminer la phase de tactique" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Attendre" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Défendre" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Fuir" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Livre de sorts combat" })).toBeDisabled();

    const unitBox = await page.getByTestId("combat-unit-atk-19").boundingBox();
    expect(unitBox).not.toBeNull();
    await page.mouse.click(unitBox!.x + unitBox!.width / 2, unitBox!.y + unitBox!.height / 2);
    await expect(page.locator('[data-tactics-selected="true"]')).toHaveCount(1);
    await expect(page.locator('[data-tactics-destination="true"]')).not.toHaveCount(0);
    // Column 0 is the war-machine rear rank and columns 1-2 hold the creature
    // ranks, so click a free in-zone cell (column 3) to reposition + deselect.
    await page.getByTestId("combat-cell-3-0").click();
    await expect(page.locator('[data-tactics-selected="true"]')).toHaveCount(0);

    await page.getByRole("button", { name: "Terminer la phase de tactique" }).click();
    await expect(page.getByRole("button", { name: "Attendre" })).toBeEnabled();
  });

  test("combat modals preview shows creature sprites and loot", async ({ page }) => {
    await page.goto("/dev/combat-modals", { waitUntil: "domcontentloaded" });

    // Choice modal: forces preview + the potential-loot block with a resource sprite.
    await expect(page.getByText("Forces aperçues", { exact: false })).toBeVisible();
    await expect(page.getByText("Butin potentiel")).toBeVisible();
    await expect(page.locator('img[src*="/assets/sprites/resources/gold.webp"]').first()).toBeVisible();

    // Toggle to the result modal: the battle-loot panel with a resource sprite.
    await page.getByRole("button", { name: "Résultat du combat" }).click();
    await expect(page.getByText("Butin de bataille")).toBeVisible();
    await expect(page.locator('img[src*="/assets/sprites/resources/gold.webp"]').first()).toBeVisible();

    // Toggle to the hero-death variant: title + recovery hint must both show.
    await page.getByRole("button", { name: "Défaite du héros" }).click();
    await expect(page.getByText("Votre héros a péri au combat")).toBeVisible();
    await expect(page.getByText("Votre héros est mort", { exact: false })).toBeVisible();
  });

  test("AI dev page proves gate and boat navigation decisions", async ({ page }) => {
    await page.goto("/dev/ai", { waitUntil: "domcontentloaded" });

    const panel = page.getByTestId("ai-navigation-decisions");
    await expect(panel).toBeVisible();

    // The AI must descend through the subterranean gate, embark, and sail.
    await expect(page.getByTestId("ai-decision-subterranean-gate")).toHaveAttribute("data-objective-type", "level_transition");
    await expect(page.getByTestId("ai-decision-embark-boat")).toHaveAttribute("data-objective-type", "embark_boat");
    await expect(page.getByTestId("ai-decision-sail")).toHaveAttribute("data-decision-ok", "true");

    for (const id of ["subterranean-gate", "embark-boat", "sail"]) {
      await expect(page.getByTestId(`ai-decision-${id}`)).toHaveAttribute("data-decision-ok", "true");
    }

    // Loss-aware combat: lopsided win is cheap, even fight is flagged costly.
    await expect(page.getByTestId("ai-loss-awareness")).toBeVisible();
    await expect(page.getByTestId("ai-loss-lopsided")).toHaveAttribute("data-decision-ok", "true");
    await expect(page.getByTestId("ai-loss-even")).toHaveAttribute("data-decision-ok", "true");
  });

  test("dashboard leaderboard lists top players with ranks", async ({ page }) => {
    await page.goto("/dev/leaderboard", { waitUntil: "domcontentloaded" });

    await expect(page.getByText("Meilleurs joueurs")).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Meilleur score" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Leon Sticky-Fingers" })).toBeVisible();
    await expect(page.getByText("🥇")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Joueur inconnu" })).toBeVisible();
  });

  test("admin dashboard separates tools into tabs and shows anonymous conversion metrics", async ({ page }) => {
    await page.goto("/dev/admin-dashboard", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("tab", { name: "Vue d’ensemble" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("anonymous-account-stats")).toContainText("Anonymes actuels");
    await expect(page.getByTestId("anonymous-account-stats")).toContainText("7");
    await expect(page.getByText(/Suivi depuis le/)).toBeVisible();
    await expect(page.getByTestId("anonymous-guests-chart")).toBeVisible();
    await expect(page.getByTestId("anonymous-conversions-chart")).toBeVisible();

    await page.getByRole("tab", { name: "Utilisateurs" }).click();
    await expect(page.getByRole("tabpanel", { name: "Utilisateurs" })).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: "Vue d’ensemble" })).toHaveCount(0);

    for (const tab of ["Parties", "Rapports de bugs", "Paramètres"]) {
      await page.getByRole("tab", { name: new RegExp(tab) }).click();
      await expect(page.getByRole("tab", { name: new RegExp(tab) })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel")).toHaveCount(1);
    }
  });

  test("town build tree modal shows construction dependencies", async ({ page }) => {
    await page.goto("/dev/hud-build", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Construire" }).first().click();
    await page.getByRole("button", { name: "Arbre des constructions" }).click();

    const buildTree = page.getByRole("dialog", { name: "Arbre des constructions" });
    await expect(buildTree).toBeVisible();
    await expect(buildTree.getByRole("heading", { name: "Guilde des mages (niveau 1)" })).toBeVisible();
    await expect(buildTree.getByRole("heading", { name: "Guilde des mages (niveau 2)" })).toBeVisible();
    await expect(buildTree.getByRole("heading", { name: "Guilde des mages (niveau 3)" })).toBeVisible();
    await expect(buildTree.getByRole("button", { name: "Construire" }).first()).toBeVisible();
  });
});

const GUIDE_PAGES: Array<{ path: string; heading: string }> = [
  { path: "/guide", heading: "Bienvenue, héros" },
  { path: "/guide/debuter", heading: "Vos premiers pas" },
  { path: "/guide/ressources", heading: "Les ressources" },
  { path: "/guide/villes", heading: "La ville & les bâtiments" },
  { path: "/guide/heros", heading: "Les héros" },
  { path: "/guide/combat", heading: "Le combat" },
  { path: "/guide/carte", heading: "La carte d’aventure" },
  { path: "/guide/factions", heading: "Les factions" },
  { path: "/guide/creatures", heading: "Bestiaire" },
  { path: "/guide/artefacts", heading: "Artefacts" },
  { path: "/guide/competences", heading: "Compétences" },
  { path: "/guide/sorts", heading: "Grimoire" },
  { path: "/guide/mecaniques", heading: "Le Graal" },
  { path: "/guide/glossaire", heading: "Glossaire" },
  { path: "/guide/recherche", heading: "Rechercher" },
  { path: "/guide/factions/necropolis", heading: "Voile d'Os" },
];

test.describe("Smoke — /guide encyclopedia pages render without errors", () => {
  for (const guidePage of GUIDE_PAGES) {
    test(`${guidePage.path} renders`, async ({ page }) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" && !/failed to load resource/i.test(message.text())) {
          consoleErrors.push(message.text());
        }
      });
      page.on("pageerror", (error) => pageErrors.push(error.message));

      const response = await page.goto(guidePage.path, { waitUntil: "domcontentloaded" });
      expect(response!.status(), `unexpected status for ${guidePage.path}`).toBeLessThan(400);
      await expect(page.getByRole("heading", { name: guidePage.heading, exact: true })).toBeVisible();

      await page.waitForTimeout(400);
      expect(pageErrors, `uncaught page errors on ${guidePage.path}:\n${pageErrors.join("\n")}`).toEqual([]);
      expect(consoleErrors, `console errors on ${guidePage.path}:\n${consoleErrors.join("\n")}`).toEqual([]);
    });
  }

  test("faction index links through to a faction detail page", async ({ page }) => {
    await page.goto("/guide/factions", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: /Voile d'Os/ }).click();
    await expect(page).toHaveURL(/\/guide\/factions\/necropolis$/);
    await expect(page.getByRole("heading", { name: "Créatures", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Bâtiments de la ville" })).toBeVisible();
  });

  test("bestiary filters creatures by faction", async ({ page }) => {
    await page.goto("/guide/creatures", { waitUntil: "domcontentloaded" });
    const infernoButton = page.getByRole("button", { name: /Braises Profanes/ });
    await expect(async () => {
      await infernoButton.click();
      await expect(page.getByText(/Braises Profanes —/)).toBeVisible({ timeout: 1_000 });
    }).toPass();
    // Inferno tier-1 creature (Diablotin) appears in the table after filtering.
    await expect(page.getByRole("cell", { name: /Diablotin/ }).first()).toBeVisible();
  });

  test("artifact view filters by class", async ({ page }) => {
    await page.goto("/guide/artefacts", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Relique", exact: true }).click();
    await expect(page.getByText("Lame du verdict céleste")).toBeVisible();
  });

  test("spell grimoire filters by school", async ({ page }) => {
    await page.goto("/guide/sorts", { waitUntil: "domcontentloaded" });
    // A water spell should be filtered out once "Feu" is selected. A click made
    // before React is ready is lost: repeat it until the list changes.
    await expect(async () => {
      await page.getByRole("button", { name: "Feu", exact: true }).click();
      await expect(page.getByRole("cell", { name: "Bouclier d'air" })).toHaveCount(0, { timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByRole("cell", { name: "Boule de feu" })).toBeVisible();
  });

  test("wiki search returns matching entries", async ({ page }) => {
    await page.goto("/guide/recherche", { waitUntil: "domcontentloaded" });
    const searchbox = page.getByRole("searchbox");
    const dragonLinks = page.getByRole("link").filter({ hasText: /dragon/i });
    // Text typed before React is ready is ignored: type again until results appear.
    await expect(async () => {
      await searchbox.fill("");
      await searchbox.fill("dragon");
      await expect(dragonLinks.first()).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(dragonLinks.first()).toBeVisible();
  });

  test("uses the browser English locale on guide pages", async ({ browser }) => {
    const context = await browser.newContext({ locale: "en-US" });
    const page = await context.newPage();
    try {
      await page.goto("/guide", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Welcome, heroes", exact: true })).toBeVisible();
      await expect(page.getByText("Game guide").first()).toBeVisible();
      await expect(page.getByRole("link", { name: /First steps/ }).first()).toBeVisible();

      await page.goto("/guide/recherche", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Search", exact: true })).toBeVisible();
      await expect(page.getByRole("searchbox")).toHaveAttribute("placeholder", /E\.g\. dragon/);
    } finally {
      await context.close();
    }
  });

  test("fits a mobile viewport without horizontal overflow", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
    const page = await context.newPage();
    try {
      await page.goto("/guide/creatures", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Bestiaire" })).toBeVisible();
      await page.waitForTimeout(500);
      await expectNoHorizontalOverflow(page);
    } finally {
      await context.close();
    }
  });
});

const MOBILE_VIEWPORTS = [
  { name: "phone portrait 390", width: 390, height: 844 },
  { name: "phone landscape 844", width: 844, height: 390 },
  { name: "phone portrait 430", width: 430, height: 932 },
  { name: "phone landscape 932", width: 932, height: 430 },
];

test.describe("Mobile smoke - core screens stay usable", () => {
  for (const viewport of MOBILE_VIEWPORTS) {
    test(`/auth/login fits ${viewport.name}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: true,
        hasTouch: true,
        locale: "fr-FR",
      });
      const page = await context.newPage();
      try {
        await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
        await expect(page.locator("#login-email")).toBeVisible();
        await expect(page.locator("#login-password")).toBeVisible();
        await expect(page.getByRole("button", { name: /se connecter/i })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      } finally {
        await context.close();
      }
    });

    for (const path of ["/dev/hud", "/dev/hud-build", "/dev/combat", "/dev/map-showcase"]) {
      test(`${path} supports ${viewport.name}`, async ({ browser }) => {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          isMobile: true,
          hasTouch: true,
          locale: "fr-FR",
        });
        const page = await context.newPage();
        try {
          await page.goto(path, { waitUntil: "domcontentloaded" });
          await expect(page.locator("body")).toBeVisible();
          await page.waitForTimeout(1000);
          await expectNoHorizontalOverflow(page);

          if (path === "/dev/hud" || path === "/dev/hud-build") {
            await expect(page.getByTestId("end-turn-mobile")).toBeVisible();
            await page.getByRole("button", { name: "Carte" }).click();
            await expect(page.getByLabel("Mini carte").last()).toBeVisible();
          }
        } finally {
          await context.close();
        }
      });
    }
  }
});

async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => {
    const documentWidth = document.documentElement.scrollWidth;
    const viewportWidth = document.documentElement.clientWidth;
    return documentWidth - viewportWidth;
  });
  expect(overflow).toBeLessThanOrEqual(2);
}
