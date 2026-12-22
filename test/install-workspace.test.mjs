import assert from "node:assert/strict";
import {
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
