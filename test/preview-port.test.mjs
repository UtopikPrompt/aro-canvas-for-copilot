import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import test from 'node:test';

function listenOnEphemeralPort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function waitForPreview(child) {
  return new Promise((resolve, reject) => {
    let output = '';
    let errors = '';
    const timeout = setTimeout(() => {
      reject(new Error(`Preview did not start.\n${output}${errors}`));
    }, 5000);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/Aro live preview ready at (http:\/\/127\.0\.0\.1:\d+\/)/);
      if (!match) return;
      clearTimeout(timeout);
      resolve(match[1]);
    });
    child.stderr.on('data', (chunk) => {
      errors += chunk;
    });
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Preview exited with ${code}.\n${output}${errors}`));
    });
  });
}

function stopChild(child) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  const exited = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Preview did not stop.')), 5000);
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal });
    });
  });
  child.kill('SIGTERM');
  return exited;
}

test('preview command falls back when the configured port is occupied', async () => {
  const occupied = await listenOnEphemeralPort();
  const preferredPort = occupied.address().port;
  const available = await listenOnEphemeralPort();
  const fallbackPort = available.address().port;
  await new Promise((resolve) => available.close(resolve));

  const child = spawn(
    process.execPath,
    ['scripts/preview.mjs', '--port', String(preferredPort), '--fallback-port', String(fallbackPort)],
    { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  let errors = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    errors += chunk;
  });

  try {
    const url = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Preview did not start.\n${output}${errors}`)), 5000);
      child.stdout.on('data', () => {
        const match = output.match(/Aro live preview ready at (http:\/\/127\.0\.0\.1:\d+\/)/);
        if (!match) return;
        clearTimeout(timeout);
        resolve(match[1]);
      });
      child.once('exit', (code) => {
        clearTimeout(timeout);
        reject(new Error(`Preview exited with ${code}.\n${output}${errors}`));
      });
    });

    assert.equal(url, `http://127.0.0.1:${fallbackPort}/`);
    assert.match(output, /retrying on fallback port/);
    assert.equal((await fetch(url)).status, 200);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => occupied.close(resolve));
  }
});

test('preview command selects an available temporary port when both configured ports are occupied', async () => {
  const preferred = await listenOnEphemeralPort();
  const fallback = await listenOnEphemeralPort();
  const preferredPort = preferred.address().port;
  const fallbackPort = fallback.address().port;
  const child = spawn(
    process.execPath,
    ['scripts/preview.mjs', '--port', String(preferredPort), '--fallback-port', String(fallbackPort)],
    { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });

  try {
    const url = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Preview did not find a temporary port.')), 5000);
      child.stdout.on('data', () => {
        const match = output.match(/Aro live preview ready at (http:\/\/127\.0\.0\.1:\d+\/)/);
        if (!match) return;
        clearTimeout(timeout);
        resolve(match[1]);
      });
      child.once('exit', (code) => {
        clearTimeout(timeout);
        reject(new Error(`Preview exited with ${code}.`));
      });
    });

    assert.notEqual(new URL(url).port, String(preferredPort));
    assert.notEqual(new URL(url).port, String(fallbackPort));
    assert.match(output, /available temporary port/);
    assert.equal((await fetch(url)).status, 200);
  } finally {
    child.kill('SIGTERM');
    await Promise.all([
      new Promise((resolve) => preferred.close(resolve)),
      new Promise((resolve) => fallback.close(resolve)),
    ]);
  }
});

test('strict preview command reports a port conflict without selecting another port', async () => {
  const occupied = await listenOnEphemeralPort();
  const preferredPort = occupied.address().port;
  const child = spawn(
    process.execPath,
    [
      'scripts/preview.mjs',
      '--port',
      String(preferredPort),
      '--fallback-port',
      '1',
      '--strict-port',
    ],
    { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  let errors = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    errors += chunk;
  });

  try {
    const code = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Strict preview did not exit.')), 5000);
      child.once('error', reject);
      child.once('exit', (value) => {
        clearTimeout(timeout);
        resolve(value);
      });
    });

    assert.equal(code, 1);
    assert.doesNotMatch(output, /Aro live preview ready/);
    assert.match(errors, new RegExp(`port ${preferredPort} is occupied`));
    assert.match(errors, /strict port mode does not select another port/);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => occupied.close(resolve));
  }
});

test('debug configurations install the real canvas and keep the simulator separate', async () => {
  const launch = JSON.parse(await readFile(
    new URL('../.vscode/launch.json', import.meta.url),
    'utf8',
  ));
  const tasks = JSON.parse(await readFile(
    new URL('../.vscode/tasks.json', import.meta.url),
    'utf8',
  ));
  const preview = launch.configurations.find(
    (configuration) => configuration.name === 'Aro: UI simulator',
  );
  const installer = launch.configurations.find(
    (configuration) => configuration.name === 'Aro: Install canvas',
  );
  const install = tasks.tasks.find(
    (task) => task.label === 'Aro: Install Workspace Canvas',
  );
  const copy = tasks.tasks.find(
    (task) => task.label === 'Aro: Copy Workspace Canvas',
  );
  const reload = tasks.tasks.find(
    (task) => task.label === 'Aro: Reload Copilot Extension Host',
  );

  assert.equal(installer.program, '${workspaceFolder}/scripts/install-workspace.mjs');
  assert.equal(installer.postDebugTask, 'Aro: Reload Copilot Extension Host');
  assert.equal(reload.args.includes('${command:workbench.action.restartExtensionHost}'), true);
  assert.equal(preview.program, '${workspaceFolder}/scripts/preview.mjs');
  assert.equal(preview.preLaunchTask, undefined);
  assert.equal(install.dependsOrder, 'sequence');
  assert.deepEqual(install.dependsOn, [
    'Aro: Copy Workspace Canvas',
    'Aro: Reload Copilot Extension Host',
  ]);
  assert.equal(copy.type, 'npm');
  assert.equal(copy.script, 'install-workspace');
  assert.equal(install.inAgents, undefined);
  assert.equal(preview.autoAttachChildProcesses, false);
  assert.equal(preview.runtimeExecutable, undefined);
  assert.equal(preview.env.ARO_PREVIEW_PORT, '4173');
  assert.equal(preview.env.ARO_PREVIEW_STRICT_PORT, '1');
});

test('strict preview releases its port when stopped and can restart on the same port', async () => {
  const reservation = await listenOnEphemeralPort();
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));

  const spawnPreview = () => spawn(
    process.execPath,
    ['scripts/preview.mjs', '--port', String(port), '--strict-port'],
    { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const first = spawnPreview();
  try {
    assert.equal(await waitForPreview(first), `http://127.0.0.1:${port}/`);
  } finally {
    await stopChild(first);
  }

  const second = spawnPreview();
  try {
    assert.equal(await waitForPreview(second), `http://127.0.0.1:${port}/`);
  } finally {
    await stopChild(second);
  }
});
