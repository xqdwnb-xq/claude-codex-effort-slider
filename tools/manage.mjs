import { createPackageWithOptions, extractAll, extractFile } from "@electron/asar";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import {
  copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync,
  rmSync, statSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT = resolve(HERE, "..");
const PLUGIN = join(PROJECT, "src", "plugin.js");
const MARKER = "CLAUDE_CODEX_EFFORT_SELECTOR_ADAPTER_V1";
const LOCAL = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
const STATE = join(LOCAL, "ClaudeEffortSlider");
const BUILD = join(STATE, "build");
const BACKUP_DIR = join(STATE, "backup");
const MANIFEST = join(STATE, "manifest.json");

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function fail(message) {
  console.error("\n[失败] " + message);
  process.exitCode = 1;
  throw new Error(message);
}

function candidates() {
  return [
    join(LOCAL, "Programs", "ClaudeZh", "app", "resources", "app.asar"),
    join(LOCAL, "Programs", "Claude", "app", "resources", "app.asar"),
    join(LOCAL, "Programs", "claude", "app", "resources", "app.asar"),
  ];
}

function targetFromArgs() {
  const i = process.argv.indexOf("--asar");
  const explicit = i >= 0 ? process.argv[i + 1] : process.env.CLAUDE_APP_ASAR;
  if (explicit) {
    const p = resolve(explicit);
    if (!existsSync(p)) fail(`找不到指定的 Claude 资源：${p}`);
    return p;
  }
  const found = candidates().filter(existsSync);
  if (!found.length) fail("没找到 Claude 桌面端。请用 --asar <路径> 指定 app.asar。");
  found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return found[0];
}

function claudeRunning() {
  try {
    const out = execFileSync("tasklist", ["/FI", "IMAGENAME eq claude.exe", "/NH"], { encoding: "utf8", windowsHide: true });
    return /claude\.exe/i.test(out);
  } catch { return false; }
}

function requireStopped() {
  if (claudeRunning()) fail("请先完全退出 Claude Desktop（托盘里也退出），再运行本命令。");
}

function stopClaude() {
  if (!claudeRunning()) return;
  console.log("正在关闭 Claude Desktop，安装完成后会自动重新打开…");
  try { execFileSync("taskkill", ["/IM", "claude.exe", "/F"], { stdio: "ignore", windowsHide: true }); } catch {}
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200);
  if (claudeRunning()) fail("Claude Desktop 未能自动退出，请从托盘退出后再运行。");
}

function launchClaude(asar) {
  const exe = join(dirname(dirname(asar)), "claude.exe");
  if (!existsSync(exe)) return false;
  const child = spawn(exe, [], { cwd: dirname(exe), detached: true, stdio: "ignore", windowsHide: false });
  child.unref();
  return true;
}

function archiveHasPlugin(asar) {
  if (!existsSync(asar)) return false;
  return readFileSync(asar).includes(Buffer.from(MARKER));
}

function backupPaths(asar) {
  const tag = basename(dirname(dirname(asar))).replace(/[^a-zA-Z0-9_.-]/g, "_") + "-" + sha256(asar).slice(0, 8);
  return {
    asar: join(BACKUP_DIR, `app-${tag}.original.asar`),
    unpacked: join(BACKUP_DIR, `app-${tag}.original.unpacked`),
  };
}

function manifestFor(asar) {
  if (!existsSync(MANIFEST)) return null;
  try {
    const m = JSON.parse(readFileSync(MANIFEST, "utf8"));
    return resolve(m.asar) === resolve(asar) ? m : null;
  } catch { return null; }
}

async function install() {
  const asar = targetFromArgs();
  stopClaude();
  const unpacked = asar + ".unpacked";
  if (!existsSync(PLUGIN)) fail("插件源文件 src/plugin.js 不存在。");

  mkdirSync(BACKUP_DIR, { recursive: true });
  let old = manifestFor(asar);
  let backup = old?.backupAsar || backupPaths(asar).asar;
  let backupUnpacked = old?.backupUnpacked || backupPaths(asar).unpacked;
  // After a Claude update the installed archive is a fresh, unpatched build.
  // Keep the old version's backup on disk, but point this install at a new
  // backup whose hash matches the newly installed archive.
  if (!archiveHasPlugin(asar) && old) {
    const fresh = backupPaths(asar);
    backup = fresh.asar; backupUnpacked = fresh.unpacked;
  }

  // Reinstall: put the unmodified app back first, so extraction never starts
  // from a previously patched file.
  if (archiveHasPlugin(asar)) {
    if (!existsSync(backup)) fail("当前 Claude 已带插件，但找不到原始备份；为避免破坏安装包，拒绝覆盖。");
    copyFileSync(backup, asar);
    if (existsSync(backupUnpacked)) {
      rmSync(unpacked, { recursive: true, force: true });
      cpSync(backupUnpacked, unpacked, { recursive: true });
    }
  }

  if (!existsSync(backup)) {
    copyFileSync(asar, backup);
    if (existsSync(unpacked)) cpSync(unpacked, backupUnpacked, { recursive: true });
  }

  rmSync(BUILD, { recursive: true, force: true });
  mkdirSync(BUILD, { recursive: true });
  const originalHash = sha256(asar);
  let version = "unknown";
  try { version = JSON.parse(extractFile(asar, "package.json").toString("utf8")).version || version; } catch {}

  console.log("[1/4] 解包原始 Claude 资源（只改主窗口预加载）…");
  extractAll(asar, join(BUILD, "extracted"));
  const mainView = join(BUILD, "extracted", ".vite", "build", "mainView.js");
  if (!existsSync(mainView)) fail("当前 Claude 版本结构与已验证版本不同：找不到 .vite/build/mainView.js。");
  const originalMain = readFileSync(mainView, "utf8");
  if (originalMain.includes(MARKER)) fail("解包后的 mainView.js 意外包含插件标记，已中止。");
  writeFileSync(mainView, originalMain + "\n;" + readFileSync(PLUGIN, "utf8") + "\n", "utf8");

  console.log("[2/4] 重新封装 app.asar…");
  const patched = join(BUILD, "app.patched.asar");
  await createPackageWithOptions(join(BUILD, "extracted"), patched, { unpack: "*.{node,dll,exe}" });
  const patchedUnpacked = patched + ".unpacked";
  if (existsSync(patchedUnpacked)) cpSync(patchedUnpacked, unpacked, { recursive: true, force: true });

  console.log("[3/4] 写入 Claude 并保留原始备份…");
  const incoming = asar + ".claude-effort.new";
  copyFileSync(patched, incoming);
  renameSync(incoming, asar);
  const manifest = {
    schema: 1, plugin: "claude-codex-effort-selector", adapter: MARKER,
    upstream: "ABING1111/dsh-codex-model-effort-selector@1.1.5",
    installedAt: new Date().toISOString(), targetVersion: version, asar, unpacked,
    backupAsar: backup, backupUnpacked, originalSha256: originalHash,
    installedSha256: sha256(asar), pluginSha256: sha256(PLUGIN),
  };
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2), "utf8");
  console.log("[4/4] 安装完成。重新打开 Claude Desktop 即可使用。");
  console.log(`Claude 版本：${version}`);
  console.log(`安装包：${asar}`);
  console.log(`原始备份：${backup}`);
  if (launchClaude(asar)) console.log("Claude Desktop 已自动重新打开。");
}

function uninstall() {
  const asar = targetFromArgs();
  stopClaude();
  const m = manifestFor(asar);
  if (!m || !existsSync(m.backupAsar)) fail("没找到这个 Claude 安装对应的原始备份，无法自动还原。");
  copyFileSync(m.backupAsar, asar);
  if (existsSync(m.backupUnpacked)) {
    rmSync(m.unpacked, { recursive: true, force: true });
    cpSync(m.backupUnpacked, m.unpacked, { recursive: true });
  }
  rmSync(MANIFEST, { force: true });
  console.log("已卸载：Claude 已还原为安装前的原始 app.asar。");
  console.log("原始备份仍保留在：" + m.backupAsar);
  if (launchClaude(asar)) console.log("Claude Desktop 已自动重新打开。");
}

function status() {
  const asar = targetFromArgs();
  const installed = archiveHasPlugin(asar);
  const m = manifestFor(asar);
  console.log(`Claude app.asar：${asar}`);
  console.log(`插件状态：${installed ? "已安装" : "未安装"}`);
  if (m) console.log(`安装时间：${m.installedAt}，适配 Claude ${m.targetVersion}`);
}

const action = process.argv[2] || "status";
try {
  if (action === "install") await install();
  else if (action === "uninstall") uninstall();
  else if (action === "status") status();
  else fail("用法：node tools/manage.mjs install|uninstall|status [--asar 路径]");
} catch (error) {
  if (!process.exitCode) console.error(String(error));
}
