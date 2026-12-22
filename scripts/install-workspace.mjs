import { cp, mkdir, readFile, rename, rm } from "node:fs/promises";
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
  let destinationMoved = false;

  await validateCanvasSource(source);
  await mkdir(path.dirname(taskRoot), { recursive: true });
  await mkdir(extensionRoot, { recursive: true });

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
        await rename(backup, destination);
        destinationMoved = false;
      }
      throw error;
    }
  } finally {
    await rm(taskRoot, { recursive: true, force: true });
  }

  console.log(`Installed ${canvasName} into ${destination}`);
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
