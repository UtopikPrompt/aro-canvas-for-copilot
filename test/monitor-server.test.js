import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import {
  AgentMonitor,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import { MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/server.js';
import { SimulatedAroSession } from '../scripts/preview.mjs';

const assetRoot = new URL(
  '../com.github.copilot/extensions/aro-agent-monitor/assets/',
  import.meta.url,
);
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
};
const nativePagePolicy = "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; "
  + "object-src 'none'; base-uri 'none'";
const restrictedAssetPolicy = `${nativePagePolicy}; frame-ancestors 'none'`;
// Bounds a missing response or stream frame so a regression fails instead of hanging.
const bounded = { timeout: 10_000 };

// node:http rather than fetch: paths are sent unnormalized and nothing is pooled.
function send(url, requestPath, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(url);
    const options = { hostname, port, path: requestPath, method, headers, agent: false };
    const outgoing = httpRequest(options, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks),
        json: () => JSON.parse(Buffer.concat(chunks).toString('utf8')),
      }));
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

async function* readFrames(response) {
  let buffer = '';
  for await (const chunk of response) {
    buffer += chunk;
    for (let end = buffer.indexOf('\n\n'); end >= 0; end = buffer.indexOf('\n\n')) {
      yield buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
    }
  }
}

function openStream(t, url, requestPath) {
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest(new URL(requestPath, url), { agent: false }, (response) => {
      response.setEncoding('utf8');
      const frames = readFrames(response);
      resolve({
        status: response.statusCode,
        headers: response.headers,
        next: () => frames.next(),
        close: () => outgoing.destroy(),
      });
    });
    outgoing.on('error', reject);
    outgoing.end();
    t.after(() => outgoing.destroy());
  });
}

async function nextData(stream) {
  const { value } = await stream.next();
  assert.match(value, /^data: /);
  return JSON.parse(value.slice('data: '.length));
}

async function startServer(t, options, monitor = new AgentMonitor()) {
  const server = new MonitorServer(monitor, 0, options);
  t.after(async () => {
    monitor.close();
    await server.close();
  });
  const url = await server.start();
  return { monitor, server, url };
}

// Removal is registered after the server's cleanup so the asset watcher closes first.
async function startAssetServer(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'aro-monitor-test-'));
  const root = path.join(directory, 'assets');
  await mkdir(root);
  const started = await startServer(t, { liveReload: true, assetRoot: root });
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { ...started, directory, root };
}

const report = { agentId: 'worker-1', name: 'Worker', status: 'running' };
const postJson = (url, requestPath, value, headers = {}) => send(url, requestPath, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof value === 'string' ? value : JSON.stringify(value),
});

test('MonitorServer binds an ephemeral loopback port and releases it on close', bounded, async (t) => {
  const { server, url } = await startServer(t);

  assert.match(url, /^http:\/\/127\.0\.0\.1:[1-9]\d*\/$/);
  assert.equal(server.server.address().address, '127.0.0.1');
  assert.equal(await server.start(), url);
  assert.equal((await send(url, '/api/state')).status, 200);

  const listener = server.server;
  await server.close();
  assert.equal(listener.listening, false);
  assert.equal(server.url, undefined);
  await server.close();
});

test('MonitorServer stores status reports and serves the resulting snapshot', bounded, async (t) => {
  const { url } = await startServer(t);

  const posted = await postJson(url, '/api/status', report);
  assert.equal(posted.status, 200);
  assert.equal(posted.json().runningCount, 1);

  const state = await send(url, '/api/state');
  assert.equal(state.status, 200);
  assert.equal(state.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(state.headers['cache-control'], 'no-store');
  assert.equal(state.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(state.json(), posted.json());
  assert.deepEqual(state.json().agents.map(({ agentId }) => agentId), ['worker-1']);
});

test('MonitorServer exposes the repository plugin version to the canvas', bounded, async (t) => {
  const manifest = JSON.parse(
    await readFile(new URL('../plugin.json', import.meta.url), 'utf8'),
  );
  const { url } = await startServer(t);

  const state = await send(url, '/api/state');
  assert.equal(state.status, 200);
  assert.equal(state.json().version, manifest.version);

  const page = await send(url, '/');
  assert.match(page.body.toString('utf8'), /id="plugin-version"/);
  assert.match(
    page.body.toString('utf8'),
    /id="plugin-version"[^>]*><\/span>\s*<span id="updated-at"/,
  );
  const app = await send(url, '/app.js');
  assert.match(app.body.toString('utf8'), /snapshot\.version/);
});

test('MonitorServer rejects invalid status requests without changing state', bounded, async (t) => {
  const lines = [];
  const { monitor, url } = await startServer(t, { log: (line) => lines.push(line) });

  for (const [body, expected] of [
    ['{not json', 'Request body must be valid JSON.'],
    [{ ...report, surprise: true }, 'Unknown field: surprise.'],
    [{ agentId: 'worker-1', status: 'running' }, 'name must be a string.'],
    ['x'.repeat(8193), 'Request body is too large.'],
  ]) {
    const rejected = await postJson(url, '/api/status', body);
    assert.equal(rejected.status, 400, expected);
    assert.deepEqual(rejected.json(), { error: expected });
  }

  const wrongType = await send(url, '/api/status', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(report),
  });
  assert.equal(wrongType.status, 415);
  assert.equal((await send(url, '/api/state', { method: 'DELETE' })).status, 405);
  assert.equal((await send(url, '/api/status', { method: 'PUT' })).status, 405);

  assert.deepEqual(monitor.snapshot().agents, []);
  assert.deepEqual(lines, []);
});

test('MonitorServer streams snapshots and unsubscribes disconnected clients', bounded, async (t) => {
  const { monitor, server, url } = await startServer(t);

  const stream = await openStream(t, url, '/api/events');
  assert.equal(stream.status, 200);
  assert.equal(stream.headers['content-type'], 'text/event-stream');
  assert.equal(stream.headers['cache-control'], 'no-cache, no-transform');
  assert.deepEqual((await nextData(stream)).agents, []);

  monitor.report(report);
  const update = await nextData(stream);
  assert.deepEqual(update.agents.map(({ agentId }) => agentId), ['worker-1']);
  assert.equal(update.runningCount, 1);

  stream.close();
  while (server.clients.size > 0 || monitor.listeners.size > 0) await delay(5);
});

test('MonitorServer.close ends open event streams', bounded, async (t) => {
  const { monitor, server, url } = await startServer(t);
  const stream = await openStream(t, url, '/api/events');
  await nextData(stream);

  await server.close();
  assert.equal((await stream.next()).done, true);
  while (monitor.listeners.size > 0) await delay(5);
});

test('MonitorServer only offers preview reload streams with live reload', bounded, async (t) => {
  const { url } = await startServer(t);
  for (const requestPath of ['/api/preview-events', '/__preview/events']) {
    assert.equal((await send(url, requestPath)).status, 404, requestPath);
  }
});

test('MonitorServer pushes a reload event when a preview asset changes', bounded, async (t) => {
  const { url, root } = await startAssetServer(t);

  const app = await openStream(t, url, '/api/preview-events');
  const preview = await openStream(t, url, '/__preview/events');
  assert.equal((await app.next()).value, 'event: connected\ndata: {}');
  assert.equal((await preview.next()).value, ': preview reload ready');

  await writeFile(path.join(root, 'ignored.txt'), 'not an asset');
  await writeFile(path.join(root, 'styles.css'), 'body {}');
  const reload = 'event: reload\ndata: {"fileName":"styles.css"}';
  assert.equal((await app.next()).value, reload);
  assert.equal((await preview.next()).value, reload);
});

test('MonitorServer serves every asset the canvas page references', bounded, async (t) => {
  const { url } = await startServer(t);

  const index = await readFile(new URL('index.html', assetRoot));
  for (const requestPath of ['/', '/.//index.html']) {
    const page = await send(url, requestPath);
    assert.equal(page.status, 200, requestPath);
    assert.ok(page.body.equals(index), requestPath);
    assert.equal(page.headers['content-security-policy'], nativePagePolicy, requestPath);
    assert.equal(page.headers['referrer-policy'], 'no-referrer', requestPath);
    assert.equal(page.headers['cache-control'], 'no-store', requestPath);
    assert.equal(page.headers['x-content-type-options'], 'nosniff', requestPath);
  }

  // Follow references from the page so the server allow-list cannot drift from the UI.
  const referenced = new Set(['index.html']);
  for (const name of referenced) {
    const asset = await send(url, `/${name}`);
    assert.equal(asset.status, 200, name);
    assert.equal(asset.headers['content-type'], contentTypes[path.extname(name)], name);
    const expectedPolicy = name === 'index.html' ? nativePagePolicy : restrictedAssetPolicy;
    assert.equal(asset.headers['content-security-policy'], expectedPolicy, name);
    assert.ok(asset.body.equals(await readFile(new URL(name, assetRoot))), name);
    if (name.endsWith('.png')) {
      assert.ok(asset.body.subarray(0, 8).equals(pngSignature), name);
      continue;
    }
    const references = asset.body
      .toString('utf8')
      .matchAll(/["'](?:\.?\/)?([\w-]+\.(?:css|js|png))["']/g);
    for (const [, reference] of references) referenced.add(reference);
  }
  const images = (await readdir(assetRoot)).filter((name) => name.endsWith('.png'));
  for (const name of ['styles.css', 'app.js', 'office.js', 'ui-state.js', 'contract.js', ...images]) {
    assert.ok(referenced.has(name), `${name} should be reachable from the page`);
  }
});

test('MonitorServer answers HEAD requests with headers only', bounded, async (t) => {
  const { url } = await startServer(t);
  for (const [requestPath, name] of [
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/.//index.html', 'index.html'],
    ['/app.js', 'app.js'],
    ['/office-background.png', 'office-background.png'],
  ]) {
    const head = await send(url, requestPath, { method: 'HEAD' });
    assert.equal(head.status, 200, requestPath);
    assert.equal(head.headers['content-type'], contentTypes[path.extname(name)]);
    const expectedPolicy = name === 'index.html' ? nativePagePolicy : restrictedAssetPolicy;
    assert.equal(head.headers['content-security-policy'], expectedPolicy, requestPath);
    assert.equal(
      Number(head.headers['content-length']),
      (await readFile(new URL(name, assetRoot))).length,
    );
    assert.equal(head.body.length, 0);
  }
});

test('MonitorServer does not serve files outside the asset allow-list', bounded, async (t) => {
  const { url } = await startServer(t);
  for (const requestPath of [
    '/monitor.js',
    '/server.js',
    '/extension.mjs',
    '/extension.json',
    '/../monitor.js',
    '/%2e%2e/monitor.js',
    '/..%2fmonitor.js',
    '/assets/app.js',
    '/missing.png',
    '/preview-controls.js',
    '/__preview/controls.js',
    '/__preview/controls.css',
    '/__preview/api/state',
  ]) {
    const missing = await send(url, requestPath);
    assert.equal(missing.status, 404, requestPath);
    assert.deepEqual(missing.json(), { error: 'Not found.' });
  }
});

test('MonitorServer confines a custom preview asset root', bounded, async (t) => {
  const { url, directory, root } = await startAssetServer(t);
  const secret = path.join(directory, 'secret.txt');
  await writeFile(path.join(root, 'extra.png'), pngSignature);
  await writeFile(secret, 'outside the asset root');

  const extra = await send(url, '/extra.png');
  assert.equal(extra.status, 200);
  assert.equal(extra.headers['content-type'], 'image/png');
  assert.equal(extra.headers['content-security-policy'], undefined);
  assert.ok(extra.body.equals(pngSignature));

  for (const requestPath of [
    '/../secret.txt',
    '/%2e%2e%2fsecret.txt',
    '/..%5csecret.txt',
    `/${secret.replaceAll('\\', '/').replace(/^\/+/, '')}`,
  ]) {
    const escaped = await send(url, requestPath);
    assert.equal(escaped.status, 404, requestPath);
    assert.doesNotMatch(escaped.body.toString('utf8'), /outside the asset root/);
  }
});

test('MonitorServer injects preview tooling only with live reload', bounded, async (t) => {
  const { url } = await startServer(t, { liveReload: true });

  const previewAssets = [
    '/__preview/controls.css',
    '/__preview/reload.js',
    '/__preview/controls.js',
  ];
  for (const requestPath of ['/', '/index.html', '/.//index.html']) {
    const page = await send(url, requestPath);
    assert.equal(page.status, 200, requestPath);
    assert.equal(page.headers['content-security-policy'], restrictedAssetPolicy, requestPath);
    assert.equal(Number(page.headers['content-length']), page.body.length);
    const html = page.body.toString('utf8');
    for (const reference of previewAssets) assert.ok(html.includes(reference), reference);

    const head = await send(url, requestPath, { method: 'HEAD' });
    assert.equal(head.status, 200, requestPath);
    assert.equal(head.headers['content-security-policy'], restrictedAssetPolicy, requestPath);
    assert.equal(head.body.length, 0, requestPath);
  }
  for (const reference of previewAssets) {
    const asset = await send(url, reference);
    assert.equal(asset.status, 200, reference);
    assert.equal(asset.headers['content-security-policy'], restrictedAssetPolicy, reference);
  }
});

test('MonitorServer preview controls drive the simulator for same-origin callers', bounded, async (t) => {
  const monitor = new AgentMonitor();
  const session = new SimulatedAroSession({ loop: false });
  session.on('agent.status', (event) => monitor.report(event.data));
  session.on('simulation.reset', () => monitor.reset());
  monitor.attachSession(session);
  t.after(() => session.close());
  const { url } = await startServer(t, { liveReload: true, previewController: session }, monitor);
  const { origin } = new URL(url);
  const control = (value) => postJson(url, '/__preview/api/control', value, { Origin: origin });
  const applied = async (value) => {
    const response = await control(value);
    assert.equal(response.status, 200, value.action);
    return response.json();
  };

  assert.equal((await postJson(url, '/__preview/api/control', { action: 'step' })).status, 403);
  assert.equal((await send(url, '/__preview/api/control', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'text/plain' },
    body: '{"action":"step"}',
  })).status, 415);
  assert.equal(session.state().step, 0);

  assert.equal((await applied({ action: 'step' })).step, 1);
  assert.equal(monitor.snapshot().agents.length, 1);
  assert.equal((await applied({ action: 'speed', value: 2 })).speed, 2);
  assert.equal((await applied({ action: 'loop', value: true })).loop, true);
  const switched = await applied({ action: 'scenario', value: 'failure-path' });
  assert.equal(switched.scenario, 'failure-path');
  assert.equal(switched.step, 0);
  assert.deepEqual(monitor.snapshot().agents, []);
  assert.equal((await applied({ action: 'play' })).playing, true);
  assert.equal((await applied({ action: 'pause' })).playing, false);
  assert.equal((await applied({ action: 'reset' })).step, 0);

  const before = session.state();
  for (const [value, expected] of [
    ['[]', /^Input must be an object\.$/],
    [{ action: 'step', surprise: true }, /^Unknown field: surprise\.$/],
    [{ action: 'launch' }, /^action is not supported\.$/],
    [{ action: 'step', value: 1 }, /^value is not valid for step\.$/],
    [{ action: 'speed', value: '2' }, /^value must be a number\.$/],
    [{ action: 'speed', value: 100 }, /^speed must be a number from/],
    [{ action: 'scenario', value: 'unknown' }, /^scenario must be one of/],
  ]) {
    const rejected = await control(value);
    assert.equal(rejected.status, 400, String(expected));
    assert.match(rejected.json().error, expected);
  }
  assert.deepEqual(session.state(), before);

  const state = await send(url, '/__preview/api/state', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  });
  assert.deepEqual(state.json(), before);
  assert.equal((await send(url, '/__preview/api/control')).status, 405);
  assert.equal(
    (await send(url, '/__preview/api/state', { method: 'POST', headers: { Origin: origin } }))
      .status,
    405,
  );
});
