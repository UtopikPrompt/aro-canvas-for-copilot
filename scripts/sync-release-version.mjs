import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compareSemver, parseSemver } from "./semver.mjs";

function hasLocalTag(tag, cwd) {
  try {
    execFileSync("git", ["rev-parse", "--verify", `refs/tags/${tag}`], {
      cwd,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function writeJsonIfChanged(file, value) {
  const next = `${JSON.stringify(value, null, 2)}\n`;
  if (fs.readFileSync(file, "utf8") === next) return;
  fs.writeFileSync(file, next);
}

export function syncReleaseVersion(releaseTag, cwd = process.cwd()) {
  const normalized = /^v/.test(releaseTag ?? "") ? releaseTag.slice(1) : releaseTag;
  const nextVersion = parseSemver(normalized);
  const packagePath = path.join(cwd, "package.json");
  const lockPath = path.join(cwd, "package-lock.json");
  const pluginPath = path.join(cwd, "plugin.json");
  const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  const plugin = JSON.parse(fs.readFileSync(pluginPath, "utf8"));
  const currentVersions = new Set([pkg.version, lock.version, lock.packages?.[""]?.version, plugin.version]);

  if (currentVersions.size !== 1) {
    throw new Error("Cannot sync release versions while package, lock, and plugin versions differ.");
  }

  const currentVersion = parseSemver(pkg.version);
  const comparison = compareSemver(nextVersion, currentVersion);
  if (comparison < 0) {
    throw new Error(`Release downgrade rejected: ${nextVersion.value} < ${currentVersion.value}.`);
  }
  if (comparison === 0 && hasLocalTag(`v${nextVersion.value}`, cwd)) {
    throw new Error(`Tag v${nextVersion.value} already exists; refusing a same-version sync.`);
  }
  if (comparison === 0) return nextVersion.value;

  pkg.version = nextVersion.value;
  lock.version = nextVersion.value;
  if (!lock.packages?.[""]) throw new Error("package-lock.json is missing its root package entry.");
  lock.packages[""].version = nextVersion.value;
  plugin.version = nextVersion.value;

  writeJsonIfChanged(packagePath, pkg);
  writeJsonIfChanged(lockPath, lock);
  writeJsonIfChanged(pluginPath, plugin);
  return nextVersion.value;
}

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(syncReleaseVersion(process.env.RELEASE_TAG));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
