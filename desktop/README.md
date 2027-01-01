# My Heroes for Windows

The Windows app runs the unmodified web game on the player's PC. It contains no
game rule, screen or AI of its own: change the game in `src/`, then rebuild.

| Part | Files |
| --- | --- |
| Window, waiting screen, installer | `app/` |
| Local servers (PostgreSQL, PostgREST, sign-in, game) | `stack.mjs`, `database.mjs`, `gateway.mjs` |
| Saves | `saves.mjs` |
| Games opened to friends | `friends.mjs`, `relay.mjs` (calls the [gateway](../passerelle/README.md)), `router.mjs` (UPnP), `certificate.mjs`, player's guide in `JOUER-ENTRE-AMIS.md` |

## Build

```powershell
npm run desktop:build
```

The result is `.desktop/package/My-Heroes-<version>-Setup.exe`. The version comes
from `package.json`. Needed once in `.desktop/` (ignored by git):

| Path | Content |
| --- | --- |
| `runtime/electron` | Electron 45.8.2, win32-x64 |
| `runtime/nsis/nsis-3.13` | NSIS 3.13 |
| `runtime/pgsql`, `downloads/pg.zip` | PostgreSQL 17.12 binaries, EDB zip |
| `runtime/postgrest` | PostgREST 16.8, Windows x64 |
| `runtime/node` | Node.js 24.24.0, for the checks |
| `runtime/vcruntime` | `vcruntime140.dll`, `vcruntime140_1.dll`, `msvcp140.dll` from Microsoft's Visual C++ Redistributable x64 |

## Check

Run `npm run desktop:build` first: it also adds `public` and `.next/static` to
`.next/standalone`, where the checks start the game.

| Command | Proves |
| --- | --- |
| `node desktop/check.mjs` | the web gameplay test passes on the local servers |
| `npx tsx desktop/play.mjs` | a full offline game against the AI |
| `npx tsx desktop/ai-speed.mjs` | nothing to pass: prints where the time of each AI turn goes |
| `npx tsx desktop/rules-check.mjs` | difficulty, specialties, Scholar, Learning and week events on the local database |
| `npx tsx desktop/campaign-check.mjs` | campaign missions, starting bonuses, victory, and every kind of quest on the local database |
| `node desktop/saves-check.mjs` | saves, restore, crash and power cut |
| `node desktop/friends-check.mjs` | two players, closed doors, restart. Needs a network |
| `node desktop/loopback-check.mjs` | local connections still open on a PC where Windows always gives the same port |
| `node desktop/router-check.mjs` | opening and closing a port, on a pretend router |
| `node desktop/relay-check.mjs` | online play through a gateway started on this PC, its traffic and memory |
| `node desktop/internet-check.mjs` | online play by direct link, and what a stranger can reach. Opens nothing to the Internet |
| `node desktop/app/check.mjs` | the packaged app: launch, isolation, close, kill |
| `node desktop/app/installer-check.mjs` | install, update, uninstall. Refuses to run where the game is installed |

## On the player's PC

- Game: `%LOCALAPPDATA%\Programs\My Heroes`, no administrator rights.
- Games, saves and logs: `%LOCALAPPDATA%\My Heroes`, kept when uninstalling.
