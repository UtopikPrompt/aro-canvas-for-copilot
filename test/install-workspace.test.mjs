import assert from "node:assert/strict";
import {
  cp,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { installWorkspaceCanvas } from "../scripts/install-workspace.mjs";

test("workspace installer replaces stale canvas files with the plugin source", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "aro-workspace-install-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));

  const source = path.join(
    workspace,
    "com.github.copilot",
    "extensions",
    "aro-agent-monitor",
  );
  const destination = path.join(
    workspace,
    ".github",
    "extensions",
    "aro-agent-monitor",
  );
  await mkdir(path.join(source, "assets"), { recursive: true });
  await mkdir(destination, { recursive: true });
  await writeFile(
    path.join(source, "extension.json"),
    JSON.stringify({
      version: 1,
      initialization: "module",
      canvases: [{ id: "aro-agent-monitor" }],
    }),
  );
  await writeFile(path.join(source, "extension.mjs"), "export {};\n");
  await writeFile(path.join(source, "assets", "current.txt"), "current\n");
  await writeFile(path.join(destination, "stale.txt"), "stale\n");

  await installWorkspaceCanvas({ workspaceRoot: workspace });

  assert.deepEqual(
    (await readdir(destination)).sort(),
    ["assets", "extension.json", "extension.mjs"],
  );
  assert.equal(
    await readFile(path.join(destination, "assets", "current.txt"), "utf8"),
    "current\n",
  );
  assert.deepEqual(await readdir(path.join(workspace, ".task-temp")), []);
});

test("workspace installer leaves an already-current running canvas directory untouched", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "aro-workspace-install-noop-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));

  const source = path.join(
    workspace,
    "com.github.copilot",
    "extensions",
    "aro-agent-monitor",
  );
  const destination = path.join(
    workspace,
    ".github",
    "extensions",
    "aro-agent-monitor",
  );
  await mkdir(path.join(source, "assets"), { recursive: true });
  await mkdir(destination, { recursive: true });
  const declaration = JSON.stringify({
    version: 1,
    initialization: "module",
    canvases: [{ id: "aro-agent-monitor" }],
  });
  await writeFile(path.join(source, "extension.json"), declaration);
  await writeFile(path.join(source, "extension.mjs"), "export {};\n");
  await writeFile(path.join(source, "assets", "current.txt"), "current\n");
  await cp(source, destination, { recursive: true });

  await installWorkspaceCanvas({ workspaceRoot: workspace });

  assert.equal(
    await readFile(path.join(destination, "extension.mjs"), "utf8"),
    "export {};\n",
  );
  await assert.rejects(
    () => readdir(path.join(workspace, ".task-temp")),
    (error) => error?.code === "ENOENT",
  );
});

test("workspace installer rejects a concurrent stale-canvas installation", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "aro-workspace-install-lock-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));

  const source = path.join(
    workspace,
    "com.github.copilot",
    "extensions",
    "aro-agent-monitor",
  );
  const destination = path.join(
    workspace,
    ".github",
    "extensions",
    "aro-agent-monitor",
  );
  await mkdir(path.join(source, "assets"), { recursive: true });
  await mkdir(destination, { recursive: true });
  await writeFile(
    path.join(source, "extension.json"),
    JSON.stringify({
      version: 1,
      initialization: "module",
      canvases: [{ id: "aro-agent-monitor" }],
    }),
  );
  await writeFile(path.join(source, "extension.mjs"), "export {};\n");
  await writeFile(path.join(destination, "extension.mjs"), "stale\n");

  const results = await Promise.allSettled([
    installWorkspaceCanvas({ workspaceRoot: workspace }),
    installWorkspaceCanvas({ workspaceRoot: workspace }),
  ]);

  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.equal(
    results.filter((result) =>
      result.status === "rejected" &&
      result.reason?.message?.includes("Another workspace canvas installation")
    ).length,
    1,
  );
});

test("workspace installer reports changed installs and triggers an optional reload hook", async (t) => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), "aro-workspace-install-reload-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));

  const source = path.join(
    workspace,
    "com.github.copilot",
    "extensions",
    "aro-agent-monitor",
  );
  await mkdir(path.join(source, "assets"), { recursive: true });
  await writeFile(
    path.join(source, "extension.json"),
    JSON.stringify({
      version: 1,
      initialization: "module",
      canvases: [{ id: "aro-agent-monitor" }],
    }),
  );
  await writeFile(path.join(source, "extension.mjs"), "export {};\n");

  let reloadInput;
  const result = await installWorkspaceCanvas({
    workspaceRoot: workspace,
    reloadCanvas: async (input) => {
      reloadInput = input;
    },
  });

  assert.equal(result.changed, true);
  assert.equal(result.reloaded, true);
  assert.equal(reloadInput.canvasName, "aro-agent-monitor");
  assert.equal(reloadInput.destination, path.join(
    workspace,
    ".github",
    "extensions",
    "aro-agent-monitor",
  ));
});
