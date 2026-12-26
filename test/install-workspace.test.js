import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';

import { installWorkspaceCanvas } from '../scripts/install-workspace.mjs';

async function createWorkspace(t) {
  const workspaceRoot = await mkdtemp(path.join(tmpdir(), 'aro-install-'));
  t.after(() => rm(workspaceRoot, { recursive: true, force: true }));
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const source = path.join(workspaceRoot, 'com.github.copilot', 'extensions', 'aro-agent-monitor');
  await mkdir(source, { recursive: true });
  await writeFile(path.join(source, 'extension.json'), JSON.stringify({
    initialization: 'module',
    canvases: [{ id: 'aro-agent-monitor' }],
  }));
  await writeFile(path.join(source, 'extension.mjs'), 'export {};\n');
  const taskTemp = path.join(workspaceRoot, '.task-temp');
  return {
    workspaceRoot,
    taskTemp,
    lock: path.join(taskTemp, 'workspace-canvas-install.lock'),
    installed: path.join(workspaceRoot, '.github', 'extensions', 'aro-agent-monitor'),
  };
}

async function holdLock(lock, owner) {
  await mkdir(lock, { recursive: true });
  if (owner) await writeFile(path.join(lock, 'owner.json'), JSON.stringify(owner));
}

async function age(directory, milliseconds) {
  const then = new Date(Date.now() - milliseconds);
  await utimes(directory, then, then);
}

function exitedPid() {
  return spawnSync(process.execPath, ['-e', '']).pid;
}

async function assertRefused({ workspaceRoot, installed }, heldPath) {
  await assert.rejects(
    installWorkspaceCanvas({ workspaceRoot }),
    (error) => error.message.includes('already running') && error.message.includes(heldPath),
  );
  await assert.rejects(readdir(installed), { code: 'ENOENT' });
}

test('installer copies the canvas, releases its lock, and skips a current install', async (t) => {
  const { workspaceRoot, taskTemp, installed } = await createWorkspace(t);

  assert.equal((await installWorkspaceCanvas({ workspaceRoot })).changed, true);
  assert.equal(await readFile(path.join(installed, 'extension.mjs'), 'utf8'), 'export {};\n');
  assert.deepEqual(await readdir(taskTemp), []);
  assert.equal((await installWorkspaceCanvas({ workspaceRoot })).changed, false);
});

test('installer never takes a lock from a running owner, however old', async (t) => {
  const workspace = await createWorkspace(t);
  await holdLock(workspace.lock, { pid: process.pid, host: hostname() });
  await age(workspace.lock, 24 * 60 * 60 * 1000);

  await assertRefused(workspace, workspace.lock);
  assert.deepEqual(await readdir(workspace.lock), ['owner.json']);
  assert.deepEqual(await readdir(workspace.taskTemp), [path.basename(workspace.lock)]);
});

test('installer recovers a lock whose owner process has exited', async (t) => {
  const { workspaceRoot, taskTemp, lock } = await createWorkspace(t);
  await holdLock(lock, { pid: exitedPid(), host: hostname() });

  assert.equal((await installWorkspaceCanvas({ workspaceRoot })).changed, true);
  assert.deepEqual(await readdir(taskTemp), []);
});

test('installer only expires an unverifiable lock after a bounded age', async (t) => {
  for (const owner of [undefined, { pid: exitedPid(), host: `not-${hostname()}` }]) {
    const workspace = await createWorkspace(t);
    await holdLock(workspace.lock, owner);

    await assertRefused(workspace, workspace.lock);

    await age(workspace.lock, 11 * 60 * 1000);
    assert.equal((await installWorkspaceCanvas(workspace)).changed, true);
    assert.deepEqual(await readdir(workspace.taskTemp), []);
  }
});

test('installer leaves a stale lock alone while another recovery is in progress', async (t) => {
  const workspace = await createWorkspace(t);
  await holdLock(workspace.lock, { pid: exitedPid(), host: hostname() });
  await mkdir(`${workspace.lock}.recovery`);

  await assertRefused(workspace, `${workspace.lock}.recovery`);
  assert.deepEqual(await readdir(workspace.lock), ['owner.json']);
});
