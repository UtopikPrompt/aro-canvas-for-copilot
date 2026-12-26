import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isExactSemver } from "./semver.mjs";

const pluginSchema = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const repositoryUrl = "https://github.com/UtopikPrompt/aro-canvas-for-copilot";
const extensionRoot = "com.github.copilot/extensions";
const canvasId = "aro-agent-monitor";
const canvasIcon = "./icon.png";
const pluginIcon = "./com.github.copilot/icon.png";
const pluginLogo = "assets/preview.png";
const pluginLogoWidth = 1875;
const pluginLogoHeight = 1500;
const failures = [];

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    failures.push(`${file} is not valid JSON: ${error.message}`);
    return {};
  }
}

function requireFile(file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) failures.push(`Missing required file: ${file}`);
}

function crc32(contents) {
  let crc = 0xffffffff;
  for (const byte of contents) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function validatePng(file, expectedWidth, expectedHeight) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return;

  const contents = fs.readFileSync(file);
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (contents.length < pngSignature.length || !contents.subarray(0, 8).equals(pngSignature)) {
    failures.push(`${file} must have a valid PNG signature.`);
    return;
  }

  let offset = pngSignature.length;
  let chunkIndex = 0;
  let sawIend = false;

  while (offset < contents.length && !sawIend) {
    if (contents.length - offset < 12) {
      failures.push(`${file} has an incomplete PNG chunk at byte ${offset}.`);
      return;
    }

    const length = contents.readUInt32BE(offset);
    const typeOffset = offset + 4;
    const dataOffset = typeOffset + 4;
    const dataEnd = dataOffset + length;
    const chunkEnd = dataEnd + 4;

    if (dataEnd > contents.length - 4) {
      failures.push(`${file} PNG chunk at byte ${offset} has an invalid length ${length}.`);
      return;
    }

    const typeBytes = contents.subarray(typeOffset, dataOffset);
    const type = typeBytes.toString("ascii");
    if (!/^[A-Za-z]{4}$/.test(type)) {
      failures.push(`${file} PNG chunk at byte ${offset} has an invalid type.`);
    }

    if (chunkIndex === 0 && (length !== 13 || type !== "IHDR")) {
      failures.push(`${file} must begin with a valid PNG IHDR chunk.`);
    } else if (type === "IHDR" && length === 13) {
      const width = contents.readUInt32BE(dataOffset);
      const height = contents.readUInt32BE(dataOffset + 4);
      if (width !== expectedWidth || height !== expectedHeight) {
        failures.push(
          `${file} dimensions must be exactly ${expectedWidth}x${expectedHeight}, got ${width}x${height}.`,
        );
      }
    }

    const expectedCrc = contents.readUInt32BE(dataEnd);
    const actualCrc = crc32(contents.subarray(typeOffset, dataEnd));
    if (actualCrc !== expectedCrc) {
      failures.push(`${file} PNG chunk ${type} at byte ${offset} has an invalid CRC.`);
    }

    if (type === "IEND") {
      sawIend = true;
      if (length !== 0) failures.push(`${file} IEND chunk must have zero length.`);
      if (chunkEnd !== contents.length) failures.push(`${file} has trailing bytes after IEND.`);
    }

    offset = chunkEnd;
    chunkIndex += 1;
  }

  if (!sawIend) {
    failures.push(`${file} is missing an IEND chunk.`);
  }
}

const manifest = readJson("plugin.json");
const packageManifest = readJson("package.json");
const packageLock = readJson("package-lock.json");

// Declared action enums must match the contract the monitor enforces.
async function validateContractEnums(contractPath, declarationPath, canvases) {
  let contract;
  try {
    contract = await import(pathToFileURL(path.resolve(contractPath)).href);
  } catch (error) {
    failures.push(`Unable to load ${contractPath}: ${error.message}`);
    return;
  }
  const expected = {
    status: contract.AGENT_STATUSES,
    role: contract.AGENT_ROLES,
    stage: contract.AGENT_STAGES,
    domain: contract.AGENT_DOMAINS,
  };
  const declared = new Set();
  for (const action of canvases.flatMap((canvas) => canvas.actions ?? [])) {
    for (const [field, values] of Object.entries(expected)) {
      const property = action.inputSchema?.properties?.[field];
      if (!property?.enum) continue;
      declared.add(field);
      if (JSON.stringify(property.enum) !== JSON.stringify(values)) {
        failures.push(
          `${declarationPath} action ${action.name} ${field} enum must match ${contractPath}.`,
        );
      }
    }
  }
  for (const field of Object.keys(expected)) {
    if (!declared.has(field)) failures.push(`${declarationPath} must declare the ${field} enum.`);
  }
}

for (const [label, version] of [
  ["plugin.json", manifest.version],
  ["package.json", packageManifest.version],
  ["package-lock.json", packageLock.version],
  ["package-lock.json root package", packageLock.packages?.[""]?.version],
]) {
  if (!isExactSemver(version)) failures.push(`${label} version must be exact SemVer.`);
}

if (
  manifest.version !== packageManifest.version ||
  packageManifest.version !== packageLock.version ||
  packageLock.packages?.[""]?.version !== packageManifest.version
) {
  failures.push("package.json, package-lock.json, and plugin.json versions must match.");
}

const allowedManifestKeys = new Set([
  "$schema",
  "name",
  "version",
  "description",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
]);

if (manifest.$schema !== pluginSchema) failures.push(`plugin.json must use ${pluginSchema}`);
if (manifest.name !== canvasId) failures.push(`plugin.json name must be ${canvasId}`);
if (
  !/^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(manifest.name ?? "")
) {
  failures.push("plugin.json name does not satisfy Agent Plugins 1.0 constraints.");
}
if (typeof manifest.description !== "string" || manifest.description.trim() === "") {
  failures.push("plugin.json requires a non-empty description.");
}
if (manifest.repository !== repositoryUrl) {
  failures.push(`plugin.json repository must be ${repositoryUrl}.`);
}
if (
  !manifest.extensions ||
  typeof manifest.extensions !== "object" ||
  Array.isArray(manifest.extensions) ||
  !Object.hasOwn(manifest.extensions, "com.github.copilot") ||
  !manifest.extensions["com.github.copilot"] ||
  typeof manifest.extensions["com.github.copilot"] !== "object" ||
  Array.isArray(manifest.extensions["com.github.copilot"])
) {
  failures.push("plugin.json must declare the com.github.copilot extension.");
}
if (manifest.extensions?.["com.github.copilot"]?.icon !== pluginIcon) {
  failures.push(`plugin.json must set the com.github.copilot icon to ${pluginIcon}.`);
}
if (manifest.extensions?.["com.github.copilot"]?.logo !== pluginLogo) {
  failures.push(`plugin.json must set the com.github.copilot logo to ${pluginLogo}.`);
}
for (const key of Object.keys(manifest)) {
  if (!allowedManifestKeys.has(key)) failures.push(`Unsupported plugin.json field: ${key}`);
}

if (packageManifest.name !== "aro-canvas-for-copilot") {
  failures.push("package.json name must be aro-canvas-for-copilot.");
}
if (
  packageManifest.repository?.url !== `${repositoryUrl}.git` &&
  packageManifest.repository?.url !== repositoryUrl
) {
  failures.push(`package.json repository must identify ${repositoryUrl}.`);
}
if (packageManifest.private !== true) failures.push("package.json must remain private.");
if (Object.keys(packageManifest.dependencies ?? {}).length > 0) {
  failures.push("This validation toolchain must not add runtime dependencies.");
}
if (process.env.RELEASE_TAG && process.env.RELEASE_TAG !== `v${manifest.version}`) {
  failures.push(`Release tag ${process.env.RELEASE_TAG} must exactly match v${manifest.version}.`);
}

for (const file of [
  "README.md",
  "plugin.json",
  "package.json",
  "package-lock.json",
  "scripts/semver.mjs",
  "scripts/validate.mjs",
  "scripts/sync-release-version.mjs",
  "com.github.copilot/icon.png",
  pluginLogo,
]) {
  requireFile(file);
}
validatePng(pluginLogo, pluginLogoWidth, pluginLogoHeight);

if (!fs.existsSync(extensionRoot) || !fs.statSync(extensionRoot).isDirectory()) {
  failures.push(`Missing extension directory: ${extensionRoot}`);
} else {
  const extensionDirectories = fs
    .readdirSync(extensionRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(extensionRoot, entry.name));
  const canvasIds = new Set();

  if (extensionDirectories.length === 0) failures.push(`No SDK extensions found in ${extensionRoot}.`);

  for (const directory of extensionDirectories) {
    const declarationPath = path.join(directory, "extension.json");
    const modulePath = path.join(directory, "extension.mjs");
    const runtimePath = path.join(directory, "runtime.js");
    const contractPath = path.join(directory, "assets", "contract.js");
    const declaration = readJson(declarationPath);

    requireFile(modulePath);
    requireFile(runtimePath);
    requireFile(contractPath);
    requireFile(path.join(directory, "server.js"));
    requireFile(path.join(directory, "icon.png"));
    requireFile(path.join(directory, "assets", "index.html"));
    requireFile(path.join(directory, "assets", "styles.css"));
    requireFile(path.join(directory, "assets", "app.js"));

    if (declaration.version !== 1) failures.push(`${declarationPath} version must be 1.`);
    if (declaration.initialization !== "module") {
      failures.push(`${declarationPath} initialization must be module.`);
    }
    if (!Array.isArray(declaration.canvases) || declaration.canvases.length === 0) {
      failures.push(`${declarationPath} must declare at least one canvas.`);
      continue;
    }
    if (fs.existsSync(contractPath)) {
      await validateContractEnums(contractPath, declarationPath, declaration.canvases);
    }

    for (const canvas of declaration.canvases) {
      if (typeof canvas.id !== "string" || canvas.id.trim() === "") {
        failures.push(`${declarationPath} has a canvas with a missing id.`);
        continue;
      }
      if (canvasIds.has(canvas.id)) failures.push(`Duplicate canvas id: ${canvas.id}`);
      canvasIds.add(canvas.id);
      if (canvas.id !== canvasId) failures.push(`Expected canvas id ${canvasId}, got ${canvas.id}.`);
      if (typeof canvas.displayName !== "string" || canvas.displayName.trim() === "") {
        failures.push(`Canvas ${canvas.id} requires a displayName.`);
      }
      if (typeof canvas.description !== "string" || canvas.description.trim() === "") {
        failures.push(`Canvas ${canvas.id} requires a description.`);
      }
      if (canvas.icon !== canvasIcon) {
        failures.push(`Canvas ${canvas.id} must set icon to ${canvasIcon}.`);
      }
      if (!Array.isArray(canvas.actions)) {
        failures.push(`Canvas ${canvas.id} must declare an actions array.`);
        continue;
      }

      const actionNames = new Set();
      for (const action of canvas.actions) {
        if (typeof action.name !== "string" || action.name.trim() === "") {
          failures.push(`Canvas ${canvas.id} has an action with a missing name.`);
          continue;
        }
        if (actionNames.has(action.name)) {
          failures.push(`Canvas ${canvas.id} has duplicate action name ${action.name}.`);
        }
        actionNames.add(action.name);
        if (typeof action.description !== "string" || action.description.trim() === "") {
          failures.push(`Canvas ${canvas.id} action ${action.name} requires a description.`);
        }
        if (
          action.inputSchema !== undefined &&
          (!action.inputSchema ||
            typeof action.inputSchema !== "object" ||
            Array.isArray(action.inputSchema))
        ) {
          failures.push(`Canvas ${canvas.id} action ${action.name} inputSchema must be an object.`);
        }
      }
    }

    if (fs.existsSync(modulePath)) {
      const moduleSource = fs.readFileSync(modulePath, "utf8");
      if (!/bindCanvasDeclarations\s*\(/.test(moduleSource) || !/joinSession\s*\(/.test(moduleSource)) {
        failures.push(`${modulePath} must bind declared actions and join the SDK session.`);
      }
    }

    if (fs.existsSync(runtimePath) && Array.isArray(declaration.canvases)) {
      try {
        const runtimeModule = await import(pathToFileURL(path.resolve(runtimePath)).href);
        class StubCanvasError extends Error {}
        const runtime = runtimeModule.createCanvasRuntime({
          AgentMonitor: class {},
          MonitorServer: class {},
          CanvasError: StubCanvasError,
        });
        const bound = runtimeModule.bindCanvasDeclarations({
          canvases: declaration.canvases,
          createCanvas: (canvas) => canvas,
          runtime,
        });
        for (const canvas of bound) {
          for (const action of canvas.actions ?? []) {
            if (action.handler !== runtime.actionHandlers[action.name]) {
              failures.push(`Action ${canvas.id}.${action.name} is not bound to its runtime handler.`);
            }
          }
        }
      } catch (error) {
        failures.push(`Unable to bind actions from ${runtimePath}: ${error.message}`);
      }
    }
  }

  if (!canvasIds.has(canvasId)) failures.push(`No ${canvasId} canvas declaration was found.`);
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Validated plugin ${manifest.version} and the ${canvasId} canvas extension.`);
