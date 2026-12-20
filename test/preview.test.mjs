import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AgentMonitor, MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import {
  DEFAULT_PREVIEW_PORT,
  previewScenario,
  SimulatedAroSession,
  startPreview,
} from '../scripts/preview.mjs';

test('preview seeds the coordinator and follows the bounded session scenario', async () => {
  const output = [];
  const preview = await startPreview({
    port: 0,
    timeScale: 0,
    log: (message) => output.push(message),
  });
  try {
    assert.match(preview.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    assert.equal(DEFAULT_PREVIEW_PORT, 4173);
    assert.match(output[0], /preview ready/i);

    const initial = await (await fetch(new URL('/api/state', preview.url))).json();
    assert.equal(initial.agents[0].agentId, 'aro-coordinator');

    await preview.simulation.completion;
    const snapshot = preview.monitor.snapshot();
    assert.equal(snapshot.runningCount, 1);
    assert.equal(
      snapshot.agents.filter((agent) => agent.status === 'completed').length,
      previewScenario.filter((step) => step.type === 'subagent.completed').length,
    );
    for (const id of ['planner-01', 'implementer-01', 'validator-01']) {
      const agent = snapshot.agents.find((item) => item.agentId === id);
      assert.equal(agent.source, 'session-event');
      assert.equal(agent.status, 'completed');
    }

    const page = await fetch(preview.url);
    assert.match(await page.text(), /Aro Agent Monitor/);
  } finally {
    await preview.close();
  }
});

test('preview serves injected reload client without changing production HTML', async () => {
  const preview = await startPreview({ port: 0, timeScale: 0 });
  try {
    const previewPage = await (await fetch(preview.url)).text();
    assert.match(previewPage, /\/__preview\/reload\.js/);
    const reloadScript = await fetch(new URL('/__preview/reload.js', preview.url));
    assert.equal(reloadScript.status, 200);
    assert.match(await reloadScript.text(), /EventSource/);
  } finally {
    await preview.close();
  }

  const server = new MonitorServer(new AgentMonitor());
  const url = await server.start();
  try {
    const productionPage = await (await fetch(url)).text();
    assert.doesNotMatch(productionPage, /__preview/);
    assert.equal((await fetch(new URL('/__preview/events', url))).status, 404);
  } finally {
    await server.close();
  }
});

test('preview hot reload watches assets and delivers reload SSE events', async () => {
  const assetRoot = await mkdtemp(path.join(os.tmpdir(), 'aro-preview-'));
  await writeFile(path.join(assetRoot, 'index.html'), '<!doctype html><body>preview</body>');
  await writeFile(path.join(assetRoot, 'app.js'), 'export {};');
  const server = new MonitorServer(new AgentMonitor(), { hotReload: true, assetRoot });
  const url = await server.start();
  try {
    const response = await fetch(new URL('/__preview/events', url));
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const ready = decoder.decode((await reader.read()).value);
    assert.match(ready, /preview reload ready/);

    const image = await fetch(new URL('/image.png', url));
    assert.equal(image.status, 404);
    await writeFile(path.join(assetRoot, 'image.png'), 'image fixture');
    const servedImage = await fetch(new URL('/image.png', url));
    assert.equal(servedImage.status, 200);
    assert.equal(servedImage.headers.get('content-type'), 'image/png');

    const event = decoder.decode((await reader.read()).value);
    assert.match(event, /event: reload/);
    assert.match(event, /image\.png/);
    await reader.cancel();
  } finally {
    await server.close();
  }
});

test('preview closes cleanly and a closed simulated session stays quiet', async () => {
  const preview = await startPreview({ port: 0, timeScale: 1 });
  const url = preview.url;
  await preview.close();
  await preview.close();
  await assert.rejects(fetch(new URL('/api/state', url)));

  const session = new SimulatedAroSession();
  let received = 0;
  session.on('subagent.started', () => {
    received += 1;
  });
  session.close();
  session.emit('subagent.started', {});
  assert.equal(received, 0);
});
