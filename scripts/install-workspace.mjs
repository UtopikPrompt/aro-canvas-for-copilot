import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { hostname } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const canvasName = "aro-agent-monitor";
const scriptPath = fileURLToPath(import.meta.url);
const defaultWorkspaceRoot = path.resolve(path.dirname(scriptPath), "..");
const lockOwnerFile = "owner.json";
// Applies only when owner liveness cannot be checked. Installs take seconds.
const STALE_LOCK_AGE_MS = 10 * 60 * 1000;

export async function installWorkspaceCanvas({
  workspaceRoot = defaultWorkspaceRoot,
  reloadCanvas,
} = {}) {
  const source = path.join(
    workspaceRoot,
    "com.github.copilot",
    "extensions",
    canvasName,
  );
  const extensionRoot = path.join(workspaceRoot, ".github", "extensions");
  const destination = path.join(extensionRoot, canvasName);
  const lock = path.join(
    workspaceRoot,
    ".task-temp",
    "workspace-canvas-install.lock",
  );

  await validateCanvasSource(source);
  if (await directoriesEqual(source, destination)) {
    console.log(`Installed ${canvasName} is already current at ${destination}`);
    return { changed: false, destination, reloaded: false };
  }

  await mkdir(path.dirname(lock), { recursive: true });
  await mkdir(extensionRoot, { recursive: true });
  await acquireLock(lock);

  try {
    await writeFile(
      path.join(lock, lockOwnerFile),
      JSON.stringify({ pid: process.pid, host: hostname() }),
    );
    await mkdir(destination, { recursive: true });
    await syncDirectories(source, destination);
  } finally {
    await rm(lock, { recursive: true, force: true });
  }

  console.log(`Installed ${canvasName} into ${destination}`);
  let reloaded = false;
  if (typeof reloadCanvas === "function") {
    try {
      await reloadCanvas({ canvasName, destination, workspaceRoot });
      reloaded = true;
    } catch (error) {
      console.warn(
        `The canvas was installed, but the provider reload could not be triggered: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
  return { changed: true, destination, reloaded };
}

async function createDirectory(directory) {
  try {
    await mkdir(directory);
    return true;
  } catch (error) {
    if (error?.code === "EEXIST") return false;
    throw error;
  }
}

async function acquireLock(lock) {
  const busy = (held) =>
    new Error(`Another workspace canvas installation is already running (${held})`);
  if (await createDirectory(lock)) return;

  // Only one installer at a time may judge and replace an existing lock.
  const recovery = `${lock}.recovery`;
  if (!(await createDirectory(recovery))) throw busy(recovery);
  try {
    if (!(await isStaleLock(lock))) throw busy(lock);
    await rm(lock, { recursive: true, force: true });
    if (!(await createDirectory(lock))) throw busy(lock);
  } finally {
    await rm(recovery, { recursive: true, force: true });
  }
  console.warn(`Recovered a stale installation lock at ${lock}`);
}

async function isStaleLock(lock) {
  let owner;
  try {
    owner = JSON.parse(await readFile(path.join(lock, lockOwnerFile), "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT" && !(error instanceof SyntaxError)) throw error;
  }
  if (owner?.host === hostname() && Number.isInteger(owner.pid) && owner.pid > 0) {
    return !isProcessAlive(owner.pid);
  }
  try {
    return Date.now() - (await stat(lock)).mtimeMs >= STALE_LOCK_AGE_MS;
  } catch (error) {
    if (error?.code === "ENOENT") return true;
    throw error;
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== "ESRCH";
  }
}

async function syncDirectories(source, destination) {
  const sourceEntries = await readdir(source, { withFileTypes: true });
  const destinationEntries = await readdir(destination, { withFileTypes: true });
  const sourceNames = new Set(sourceEntries.map((entry) => entry.name));

  for (const destinationEntry of destinationEntries) {
    if (!sourceNames.has(destinationEntry.name)) {
      await rm(path.join(destination, destinationEntry.name), {
        recursive: destinationEntry.isDirectory(),
        force: true,
      });
    }
  }

  for (const sourceEntry of sourceEntries) {
    const sourcePath = path.join(source, sourceEntry.name);
    const destinationPath = path.join(destination, sourceEntry.name);
    if (sourceEntry.isDirectory()) {
      await mkdir(destinationPath, { recursive: true });
      await syncDirectories(sourcePath, destinationPath);
    } else if (sourceEntry.isFile()) {
      await copyFile(sourcePath, destinationPath);
    }
  }
}

async function directoriesEqual(left, right) {
  let leftEntries;
  let rightEntries;
  try {
    [leftEntries, rightEntries] = await Promise.all([
      readdir(left, { withFileTypes: true }),
      readdir(right, { withFileTypes: true }),
    ]);
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }

  leftEntries.sort((a, b) => a.name.localeCompare(b.name));
  rightEntries.sort((a, b) => a.name.localeCompare(b.name));
  if (leftEntries.length !== rightEntries.length) return false;

  for (let index = 0; index < leftEntries.length; index += 1) {
    const leftEntry = leftEntries[index];
    const rightEntry = rightEntries[index];
    if (
      leftEntry.name !== rightEntry.name ||
      leftEntry.isDirectory() !== rightEntry.isDirectory()
    ) {
      return false;
    }

    const leftPath = path.join(left, leftEntry.name);
    const rightPath = path.join(right, rightEntry.name);
    if (leftEntry.isDirectory()) {
      if (!(await directoriesEqual(leftPath, rightPath))) return false;
    } else if (leftEntry.isFile() && rightEntry.isFile()) {
      const [leftContents, rightContents] = await Promise.all([
        readFile(leftPath),
        readFile(rightPath),
      ]);
      if (!leftContents.equals(rightContents)) return false;
    } else {
      return false;
    }
  }
  return true;
}

async function validateCanvasSource(source) {
  const declarationPath = path.join(source, "extension.json");
  const modulePath = path.join(source, "extension.mjs");
  const declaration = JSON.parse(await readFile(declarationPath, "utf8"));
  await readFile(modulePath, "utf8");

  if (
    declaration.initialization !== "module" ||
    !declaration.canvases?.some((canvas) => canvas.id === canvasName)
  ) {
    throw new Error(`Invalid canvas source at ${source}`);
  }
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  installWorkspaceCanvas().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
