import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import test from 'node:test';

function listenOnEphemeralPort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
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
