import { cp, mkdir, readFile, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const canvasName = "aro-agent-monitor";
const scriptPath = fileURLToPath(import.meta.url);
const defaultWorkspaceRoot = path.resolve(path.dirname(scriptPath), "..");

export async function installWorkspaceCanvas({
  workspaceRoot = defaultWorkspaceRoot,
} = {}) {
  const source = path.join(
    workspaceRoot,
    "com.github.copilot",
    "extensions",
    canvasName,
  );
  const extensionRoot = path.join(workspaceRoot, ".github", "extensions");
  const destination = path.join(extensionRoot, canvasName);
  const taskRoot = path.join(
    workspaceRoot,
    ".task-temp",
    `workspace-canvas-${process.pid}-${randomUUID()}`,
  );
  const staged = path.join(taskRoot, "staged");
  const backup = path.join(taskRoot, "backup");
  const lock = path.join(
    workspaceRoot,
    ".task-temp",
    "workspace-canvas-install.lock",
  );
  let destinationMoved = false;
  let lockHeld = false;
  let preserveTaskRoot = false;

  await validateCanvasSource(source);
  if (await directoriesEqual(source, destination)) {
    console.log(`Installed ${canvasName} is already current at ${destination}`);
    return;
  }

  await mkdir(path.dirname(taskRoot), { recursive: true });
  await mkdir(extensionRoot, { recursive: true });
  try {
    await mkdir(lock);
    lockHeld = true;
  } catch (error) {
    if (error?.code === "EEXIST") {
      throw new Error(
        `Another workspace canvas installation is already running (${lock})`,
      );
    }
    throw error;
  }

  try {
    await cp(source, staged, { recursive: true });
    try {
      await rename(destination, backup);
      destinationMoved = true;
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }

    try {
      await rename(staged, destination);
    } catch (error) {
      if (destinationMoved) {
        try {
          await rename(backup, destination);
          destinationMoved = false;
        } catch (rollbackError) {
          preserveTaskRoot = true;
          throw new AggregateError(
            [error, rollbackError],
            `Installation failed and the previous canvas could not be restored. Backup preserved at ${backup}`,
          );
        }
      }
      throw error;
    }
  } finally {
    if (!preserveTaskRoot) {
      await rm(taskRoot, { recursive: true, force: true });
    }
    if (lockHeld) {
      await rm(lock, { recursive: true, force: true });
    }
  }

  console.log(`Installed ${canvasName} into ${destination}`);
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
