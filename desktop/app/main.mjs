// The Windows app: one window showing the web game served from this PC.
import { app, BrowserWindow, dialog, Menu, powerSaveBlocker, screen, session, shell } from "electron";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readdir, rename, stat } from "node:fs/promises";
import { join } from "node:path";
import { startStack } from "../stack.mjs";

const MAX_LOG_BYTES = 5 * 1024 * 1024;
const ALLOWED_PERMISSIONS = new Set(["notifications", "fullscreen", "clipboard-sanitized-write"]);
const TEXTS = {
  fr: {
    failed: "My Heroes n'a pas pu démarrer.",
    stopped: "My Heroes s'est arrêté de façon inattendue.",
    safe: "Vos parties sont conservées sur ce PC. Relancez le jeu ; si le problème revient, le journal aidera à le comprendre.",
    restart: "Relancer", log: "Ouvrir le journal", quit: "Quitter",
  },
  en: {
    failed: "My Heroes could not start.",
    stopped: "My Heroes stopped unexpectedly.",
    safe: "Your games are safe on this PC. Restart the game; if the problem comes back, the log will help to understand it.",
    restart: "Restart", log: "Open the log", quit: "Quit",
  },
};

const baseDir = app.commandLine.getSwitchValue("data-dir")
  || join(process.env.LOCALAPPDATA ?? app.getPath("appData"), "My Heroes");
const dataDir = join(baseDir, "donnees");
const logDir = join(dataDir, "logs");
const windowFile = join(baseDir, "fenetre.json");
app.setPath("userData", join(baseDir, "navigateur"));
app.setAppUserModelId("fr.nthstudio.myheroes");
Menu.setApplicationMenu(null);

let window = null;
let starting = null;
let gameOrigin = "";
let startUrl = "";
let quitting = false;
let awake = null;
// Windows that show a friend's game, with the only address each may visit.
const friendWindows = new WeakMap();

function log(message, error) {
  try {
    mkdirSync(logDir, { recursive: true });
    appendFileSync(join(logDir, "app.log"), `${new Date().toISOString()} ${message}${error ? ` ${error.stack ?? error}` : ""}\n`);
  } catch { /* A full disk must not hide the original problem. */ }
}

async function rotateLogs() {
  for (const name of await readdir(logDir).catch(() => [])) {
    const file = join(logDir, name);
    if (name.endsWith(".log") && (await stat(file)).size > MAX_LOG_BYTES) await rename(file, `${file}.old`);
  }
}

function openExternal(url) {
  if (URL.parse(url)?.protocol === "https:") void shell.openExternal(url);
}

function savedWindow() {
  try {
    const { bounds, maximized } = JSON.parse(readFileSync(windowFile, "utf8"));
    const { workArea } = screen.getDisplayMatching(bounds);
    const visible = bounds.x < workArea.x + workArea.width - 100 && bounds.x + bounds.width > workArea.x + 100
      && bounds.y >= workArea.y - 10 && bounds.y < workArea.y + workArea.height - 100;
    return { bounds: visible ? bounds : {}, maximized };
  } catch {
    return { bounds: {}, maximized: true };
  }
}

function createWindow() {
  const { bounds, maximized } = savedWindow();
  window = new BrowserWindow({
    width: 1280, height: 800, ...bounds, minWidth: 960, minHeight: 600,
    show: false, title: "My Heroes", backgroundColor: "#0c0a09",
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  if (maximized) window.maximize();
  window.once("ready-to-show", () => window?.show());
  window.on("close", () => {
    try {
      writeFileSync(windowFile, JSON.stringify({ bounds: window.getNormalBounds(), maximized: window.isMaximized() }));
    } catch (error) {
      log("window position not saved", error);
    }
  });
  window.on("closed", () => { window = null; });
  return window.loadFile(join(import.meta.dirname, "splash.html"), { query: { lang: language() } });
}

const language = () => (app.getLocale().startsWith("fr") ? "fr" : "en");

async function reportFailure(message, detail) {
  if (quitting) return;
  const text = TEXTS[language()];
  const options = {
    type: "error", title: "My Heroes", message: text[message], detail: `${text.safe}\n\n${detail}`,
    buttons: [text.restart, text.log, text.quit], defaultId: 0, cancelId: 2, noLink: true,
  };
  const { response } = await (window ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options));
  if (response === 0) app.relaunch();
  if (response === 1) await shell.openPath(logDir);
  app.quit();
}

/** Address of a friend's game, if this is an invitation to one on a private network. */
function invitationOrigin(url) {
  const target = URL.parse(url);
  if (target?.protocol !== "http:" || !target.pathname.startsWith("/invitation/")) return null;
  const [first, second] = target.hostname.split(".").map(Number);
  const isPrivate = first === 10 || (first === 172 && second >= 16 && second < 32) || (first === 192 && second === 168)
    || (first === 100 && second >= 64 && second < 128);
  return isPrivate && /^\d+\.\d+\.\d+\.\d+$/.test(target.hostname) ? target.origin : null;
}

// Every page stays inside the game; other sites open in the player's browser.
app.on("web-contents-created", (_event, contents) => {
  const guard = (event, url) => {
    const friend = friendWindows.get(contents);
    if (friend ? URL.parse(url)?.origin === friend : URL.parse(url)?.origin === gameOrigin || url === startUrl) return;
    event.preventDefault();
    openExternal(url);
  };
  contents.on("will-navigate", (event) => guard(event, event.url));
  contents.on("will-redirect", (event) => guard(event, event.url));
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    const home = friendWindows.get(contents) ?? gameOrigin;
    const isFriend = home === gameOrigin && invitationOrigin(url);
    if (home && (isFriend || URL.parse(url)?.origin === home)) {
      return { action: "allow", overrideBrowserWindowOptions: { width: isFriend ? 1280 : 1100, height: 800, title: "My Heroes" } };
    }
    openExternal(url);
    return { action: "deny" };
  });
  contents.on("did-create-window", (child, { url }) => {
    const origin = friendWindows.get(contents) ?? invitationOrigin(url);
    if (origin) friendWindows.set(child.webContents, origin);
  });
  contents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.isAutoRepeat) return;
    const target = BrowserWindow.fromWebContents(contents);
    if (input.key === "F11") target?.setFullScreen(!target.isFullScreen());
    else if (input.key === "F5") contents.reload();
    else return;
    event.preventDefault();
  });
  contents.on("render-process-gone", (_goneEvent, details) => {
    log(`display process gone: ${details.reason}`);
    if (!quitting && details.reason !== "clean-exit") contents.reload();
  });
});

async function main() {
  const isAllowed = (permission, origin) => ALLOWED_PERMISSIONS.has(permission) && URL.parse(origin)?.origin === gameOrigin;
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => callback(isAllowed(permission, contents.getURL())));
  session.defaultSession.setPermissionCheckHandler((_contents, permission, origin) => isAllowed(permission, origin));
  await createWindow();
  try {
    await rotateLogs();
    log(`starting ${app.getVersion()}`);
    starting = startStack({
      dataDir,
      runtimeDir: join(process.resourcesPath, "runtime"),
      appDir: join(process.resourcesPath, "game"),
      onFriends: (open) => {
        // Friends lose the game if this PC falls asleep.
        if (awake !== null) powerSaveBlocker.stop(awake);
        awake = open ? powerSaveBlocker.start("prevent-app-suspension") : null;
      },
      onCrash: (name, code) => {
        log(`${name} stopped with code ${code}`);
        void reportFailure("stopped", `${name} (${code})`);
      },
    });
    const stack = await starting;
    log("ready");
    gameOrigin = new URL(stack.url).origin;
    startUrl = stack.startUrl;
    await window?.loadURL(startUrl);
  } catch (error) {
    // Closing the window while the game loads is not a failure.
    if (window && !quitting) {
      log("start failed", error);
      await reportFailure("failed", error.message);
    }
  }
}

if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.on("second-instance", () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());
  // The database must be closed before the app goes away.
  app.on("will-quit", (event) => {
    if (quitting) return;
    event.preventDefault();
    quitting = true;
    void Promise.resolve(starting)
      .then((stack) => stack?.stop(), () => {})
      .catch((error) => log("stop failed", error))
      .finally(() => app.exit(0));
  });
  process.on("uncaughtException", (error) => {
    log("unexpected error", error);
    void reportFailure("stopped", error.message);
  });

  // Not awaited: Electron is only ready once this file has finished loading.
  void app.whenReady().then(main);
}
