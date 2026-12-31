// Builds the Windows app and its installer from `npm run build`:
//   node desktop/app/package.mjs             .desktop/package + the installer
//   node desktop/app/package.mjs --no-setup    the app folder only
//   node desktop/app/package.mjs --setup-only  the installer only
// Expects the tools listed in desktop/README.md under .desktop/.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { build } from "esbuild";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "..", "..");
const work = join(root, ".desktop");
const runtime = join(work, "runtime");
const out = join(work, "package", "My Heroes");
const resources = join(out, "resources");
// The one in Windows reads zip files; another tar may come first in PATH.
const tar = join(process.env.SystemRoot, "System32", "tar.exe");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const step = (text) => console.log(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
const copy = (from, to, filter) => cpSync(from, to, { recursive: true, dereference: true, filter }); // Links would point into this PC.
const walk = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));

/** The DLLs a Windows program needs to start, read from its import table. */
function importsOf(file) {
  const bytes = readFileSync(file);
  const pe = bytes.readUInt32LE(60);
  const optional = pe + 24;
  assert.equal(bytes.readUInt16LE(optional), 0x20b, `${file} must be a 64-bit program`);
  const sections = Array.from({ length: bytes.readUInt16LE(pe + 6) }, (_, index) => {
    const at = optional + bytes.readUInt16LE(pe + 20) + index * 40;
    return { start: bytes.readUInt32LE(at + 12), size: Math.max(bytes.readUInt32LE(at + 8), bytes.readUInt32LE(at + 16)), offset: bytes.readUInt32LE(at + 20) };
  });
  const locate = (address) => {
    const section = sections.find(({ start, size }) => address >= start && address < start + size);
    return address - section.start + section.offset;
  };
  const names = [];
  const table = bytes.readUInt32LE(optional + 112 + 8);
  for (let at = table && locate(table); at && bytes.readUInt32LE(at + 12); at += 20) {
    const name = locate(bytes.readUInt32LE(at + 12));
    names.push(bytes.toString("latin1", name, bytes.indexOf(0, name)).toLowerCase());
  }
  return names;
}

async function writeIcon(file) {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const images = await Promise.all(sizes.map((size) => sharp(join(root, "src", "app", "icon.png")).resize(size, size).png().toBuffer()));
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, index) => {
    const at = 6 + index * 16;
    header.writeUInt8(size % 256, at);
    header.writeUInt8(size % 256, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(images[index].length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += images[index].length;
  });
  writeFileSync(file, Buffer.concat([header, ...images]));
}

function copyDatabase() {
  const from = join(runtime, "pgsql");
  const to = join(resources, "runtime", "pgsql");
  const bin = join(to, "bin");
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(to, "lib"));
  // The only modules used by the game: its two extensions and full-text setup.
  for (const name of ["pgcrypto.dll", "plpgsql.dll", "dict_snowball.dll"]) cpSync(join(from, "lib", name), join(to, "lib", name));
  copy(join(from, "share"), join(to, "share"), (file) => relative(join(from, "share"), file) !== "locale");
  copy(join(runtime, "postgrest"), join(resources, "runtime", "postgrest"));
  const queue = ["postgres.exe", "initdb.exe", "pg_ctl.exe"].map((name) => join(from, "bin", name))
    .concat(walk(join(to, "lib")), walk(join(resources, "runtime", "postgrest")).filter((file) => file.endsWith(".exe")));
  const seen = new Set();
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (dirname(file) !== join(to, "lib") && !file.startsWith(resources)) cpSync(file, join(bin, basename(file).toLowerCase()));
    for (const name of importsOf(file)) {
      for (const candidate of [join(from, "bin", name), join(runtime, "vcruntime", name)]) if (existsSync(candidate)) queue.push(candidate);
    }
  }
}

function copyGame() {
  const from = join(root, ".next", "standalone");
  const to = join(resources, "game");
  assert.ok(existsSync(join(from, "server.js")), "run `npm run build` first");
  const skipped = new Set([join(from, ".next", "cache"), join(from, "public"), join(from, ".next", "static"), join(from, "node_modules", "@img", "sharp-win32-x64")]);
  copy(from, to, (file) => !skipped.has(file) && !basename(file).startsWith(".env"));
  copy(join(root, "public"), join(to, "public"));
  copy(join(root, ".next", "static"), join(to, ".next", "static"));
  // Next.js only traces the .node file and leaves out the image library it loads.
  copy(join(root, "node_modules", "@img", "sharp-win32-x64"), join(to, "node_modules", "@img", "sharp-win32-x64"));
  // The checks in desktop/ start the server from the build itself, which has neither.
  copy(join(root, "public"), join(from, "public"));
  copy(join(root, ".next", "static"), join(from, ".next", "static"));
}

function runPowerShell(script, ...args) {
  execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, script), ...args], { stdio: "inherit" });
}

async function copyApp() {
  const to = join(resources, "app");
  const desktop = join(to, "desktop");
  mkdirSync(desktop, { recursive: true });
  writeFileSync(join(to, "package.json"), JSON.stringify({ name: "my-heroes", productName: "My Heroes", version, type: "module", main: "desktop/main.js" }));
  await build({
    entryPoints: [join(import.meta.dirname, "main.mjs")], outfile: join(desktop, "main.js"), bundle: true,
    platform: "node", format: "esm", target: "node24", external: ["electron"], logLevel: "warning",
  });
  cpSync(join(import.meta.dirname, "splash.html"), join(desktop, "splash.html"));
  cpSync(join(root, "src", "app", "icon.png"), join(desktop, "icon.png"));
  for (const name of ["roles.sql", "bootstrap.sql"]) cpSync(join(root, "desktop", name), join(desktop, name));
  copy(join(root, "supabase", "migrations"), join(to, "supabase", "migrations"));
}

function writeLicenses() {
  const to = join(out, "licences");
  mkdirSync(to);
  cpSync(join(root, "LICENSE"), join(to, "My Heroes.txt"));
  cpSync(join(runtime, "electron", "LICENSE"), join(to, "Electron.txt"));
  cpSync(join(runtime, "electron", "LICENSES.chromium.html"), join(to, "Chromium.html"));
  cpSync(join(runtime, "pgsql", "server_license.txt"), join(to, "PostgreSQL.txt"));
  cpSync(join(import.meta.dirname, "PostgREST-LICENSE.txt"), join(to, "PostgREST.txt"));
  execFileSync(tar, ["-xf", join(work, "downloads", "pg.zip"), "-C", to, "--strip-components=1", "pgsql/commandlinetools_3rd_party_licenses.txt"]);
  const npm = join(runtime, "node", "node_modules", "npm", "bin", "npm-cli.js");
  const packages = execFileSync(process.execPath, [npm, "ls", "--omit=dev", "--all", "--parseable"], { cwd: root, encoding: "utf8", maxBuffer: 1e8 })
    .split(/\r?\n/).filter((dir) => dir && dir !== root);
  const missing = [];
  const texts = packages.map((dir) => {
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const files = readdirSync(dir).filter((name) => /^(licen[cs]e|copying|notice)/i.test(name) && statSync(join(dir, name)).isFile());
    if (!files.length) missing.push(`${manifest.name} (${manifest.license})`);
    return `${"=".repeat(72)}\n${manifest.name} ${manifest.version} - ${JSON.stringify(manifest.license)}\n${manifest.homepage ?? ""}\n\n`
      + files.map((name) => readFileSync(join(dir, name), "utf8")).join("\n");
  });
  writeFileSync(join(to, "Bibliotheques JavaScript.txt"), texts.join("\n\n"));
  step(`${packages.length} library licenses${missing.length ? `, without a license file: ${missing.join(", ")}` : ""}`);
}

/** A PC without developer tools must find every DLL in the app or in Windows. */
function checkPrograms() {
  const programs = walk(out).filter((file) => /\.(exe|dll|node)$/i.test(file));
  const missing = [];
  for (const file of programs) {
    const folders = [dirname(file), join(resources, "runtime", "pgsql", "bin")];
    for (const name of importsOf(file)) {
      if (folders.some((folder) => existsSync(join(folder, name)))) continue;
      if (/^(vcruntime|msvcp|concrt|vcomp)/.test(name)) missing.push(`${basename(file)}: ${name}`);
      else if (!/^(api|ext)-ms-/.test(name) && !existsSync(join(process.env.SystemRoot, "System32", name))) missing.push(`${basename(file)}: ${name}`);
    }
  }
  assert.deepEqual(missing, [], "missing DLLs");
  step(`${programs.length} programs find their DLLs`);
}

function buildInstaller() {
  // Left by a trial run from this folder.
  rmSync(join(resources, "game", ".next", "cache"), { recursive: true, force: true });
  const files = walk(out).map((file) => relative(out, file));
  const folders = readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isDirectory())
    .map((entry) => relative(out, join(entry.parentPath, entry.name))).sort((a, b) => b.length - a.length);
  // The uninstaller removes these files only, never what the player added.
  const quote = (path) => `"$INSTDIR\\${path.replaceAll("$", "$$$$")}"`;
  writeFileSync(join(work, "package", "remove.nsh"), `\uFEFF${[
    ...files.map((file) => `Delete ${quote(file)}`), ...folders.map((folder) => `RMDir ${quote(folder)}`),
  ].join("\r\n")}\r\n`);
  const setup = join(work, "package", `My-Heroes-${version}-Setup.exe`);
  const size = Math.round(walk(out).reduce((sum, file) => sum + statSync(file).size, 0) / 1024);
  execFileSync(join(runtime, "nsis", "nsis-3.13", "makensis.exe"), ["/V2", "/INPUTCHARSET", "UTF8", `/DVERSION=${version}`, `/DNUMBERS=${version.split("-")[0]}`, `/DSOURCE=${out}`,
    `/DREMOVE=${join(work, "package", "remove.nsh")}`, `/DICON=${join(work, "package", "icon.ico")}`, `/DSETUP=${setup}`, `/DSIZE=${size}`,
    join(import.meta.dirname, "installer.nsi")], { stdio: "inherit" });
  step(`${setup}: ${Math.round(statSync(setup).size / 1024 / 1024)} MB, ${Math.round(size / 1024)} MB installed, ${files.length} files`);
}

async function buildAppFolder() {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  copy(join(runtime, "electron"), out, (file) => !/default_app\.asar$|[\\/]LICENSE(S\.chromium\.html)?$/.test(file)
    && !(/[\\/]locales[\\/]/.test(file) && !/(fr|en-US)\.pak$/.test(file)));
  cpSync(join(out, "electron.exe"), join(out, "My Heroes.exe"));
  rmSync(join(out, "electron.exe"));
  await writeIcon(join(work, "package", "icon.ico"));
  runPowerShell("brand-exe.ps1", "-Exe", join(out, "My Heroes.exe"), "-Icon", join(work, "package", "icon.ico"), "-Version", version);
  copyDatabase();
  runPowerShell("embed-manifest.ps1", "-Manifest", join(import.meta.dirname, "utf8.manifest"),
    "-Folder", join(resources, "runtime", "pgsql", "bin"), "-Names", "postgres.exe,initdb.exe,pg_ctl.exe");
  copyGame();
  await copyApp();
  writeLicenses();
  checkPrograms();
  step("app folder ready");
}

if (!process.argv.includes("--setup-only")) await buildAppFolder();
if (!process.argv.includes("--no-setup")) buildInstaller();
