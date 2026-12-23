import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  AgentMonitor,
  MonitorServer,
  TERMINAL_RETENTION_MS,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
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
    assert.equal(snapshot.runningCount, 0);
    assert.equal(
      snapshot.agents.filter((agent) => agent.status === 'completed').length,
      previewScenario.filter((step) => step.type === 'subagent.completed').length,
    );
    for (const id of [
      'planner-01',
      'implementer-01',
      'validator-01',
      'quality-judge-01',
      'aro-coordinator',
    ]) {
      const agent = snapshot.agents.find((item) => item.agentId === id);
      assert.equal(agent.source, 'session-event');
      assert.equal(agent.status, 'completed');
      if (id !== 'aro-coordinator') {
        assert.equal(agent.parentAgentId, 'aro-coordinator');
      }
    }
    assert.equal(
      snapshot.agents.find((agent) => agent.agentId === 'security-auditor-01').status,
      'failed',
    );

    const page = await fetch(preview.url);
    assert.match(await page.text(), /Aro Agent Monitor/);
  } finally {
    await preview.close();
  }
});

test('preview serves the integrated background without overlay asset URLs', async () => {
  const preview = await startPreview({
    port: 0,
    timeScale: 0,
    log: () => {},
  });
  try {
    const background = await fetch(new URL('/office-background.png', preview.url));
    assert.equal(background.status, 200);
    assert.equal(background.headers.get('content-type'), 'image/png');
    await background.body.cancel();
    for (const name of [
      'domain-logo-code.png',
      'domain-logo-research.png',
      'domain-logo-architecture.png',
      'domain-logo-infrastructure.png',
      'domain-logo-security.png',
      'domain-logo-business.png',
      'hologram-table.png',
      'hologram-table-occlusion-mask.png',
      'office-foreground.png',
      'office-occlusion-mask.png',
    ]) {
      const response = await fetch(new URL(`/${name}`, preview.url));
      assert.equal(response.status, 404, name);
      await response.body.cancel();
    }
  } finally {
    await preview.close();
  }
});

test('preview scenario has distinct stages, models, failure, and judge review', () => {
  const statusSteps = previewScenario.filter((step) => step.type === 'agent.status');
  assert.equal(statusSteps[0].data.stage, 'route');
  assert.ok(statusSteps.some((step) => step.data.stage === 'dispatch'));
  assert.ok(statusSteps.some((step) => step.data.stage === 'review'));
  assert.ok(statusSteps.some((step) => step.data.role === 'judge'));
  assert.ok(new Set(statusSteps.map((step) => step.data.model)).size >= 4);
  assert.deepEqual(
    statusSteps.filter(({ data }) => data.domain).map(({ data }) => data.domain),
    ['Architecture', 'Code', 'Research', 'Security'],
  );
  assert.ok(
    statusSteps
      .filter(({ data }) => data.role === 'specialist' || data.role === 'judge')
      .every(({ data }) => data.parentAgentId === 'aro-coordinator'),
  );

  const failed = previewScenario.find((step) => step.type === 'subagent.failed');
  const judge = previewScenario.find(
    (step) => step.type === 'subagent.started' && step.agentId === 'quality-judge-01',
  );
  const final = previewScenario.at(-1);
  assert.ok(failed);
  assert.ok(previewScenario.indexOf(judge) > previewScenario.indexOf(failed));
  assert.deepEqual(
    { type: final.type, agentId: final.agentId },
    { type: 'subagent.completed', agentId: 'aro-coordinator' },
  );
});

test('preview exposes useful /api/state transitions and completes its project', async () => {
  const preview = await startPreview({
    port: 0,
    duration: 100,
    timeScale: 1,
    loop: false,
    log: () => {},
  });
  try {
    const states = [];
    const initial = await (await fetch(new URL('/api/state', preview.url))).json();
    states.push(initial);

    for (let index = 0; index < 40; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      states.push(await (await fetch(new URL('/api/state', preview.url))).json());
      if (states.at(-1).agents.some(
        (agent) => agent.agentId === 'aro-coordinator' && agent.status === 'completed',
      )) break;
    }

    assert.ok(states.some((state) => state.runningCount > 1));
    assert.ok(states.some((state) => state.agents.some(
      (agent) => agent.agentId === 'security-auditor-01' && agent.status === 'failed',
    )));
    assert.ok(states.some((state) => state.agents.some(
      (agent) => agent.agentId === 'quality-judge-01' && agent.status === 'running',
    )));
    await preview.simulation.completion;
    const final = states.at(-1);
    assert.equal(
      final.agents.find((agent) => agent.agentId === 'aro-coordinator').status,
      'completed',
    );
  } finally {
    await preview.close();
  }
});

test('preview serves injected reload client without changing production HTML', async () => {
  const preview = await startPreview({ port: 0, timeScale: 0 });
  try {
    const previewResponse = await fetch(preview.url);
    const previewPage = await previewResponse.text();
    assert.match(previewPage, /\/__preview\/reload\.js/);
    assert.match(previewPage, /\/__preview\/controls\.js/);
    assert.match(previewPage, /\/__preview\/controls\.css/);
    assert.match(
      previewResponse.headers.get('content-security-policy'),
      /style-src 'self'/,
    );
    const reloadScript = await fetch(new URL('/__preview/reload.js', preview.url));
    assert.equal(reloadScript.status, 200);
    assert.match(await reloadScript.text(), /EventSource/);
    const controlsScript = await fetch(new URL('/__preview/controls.js', preview.url));
    assert.equal(controlsScript.status, 200);
    const controlsSource = await controlsScript.text();
    assert.match(controlsSource, /aro-preview-controls/);
    assert.match(controlsSource, /data-action="step"/);
    assert.doesNotMatch(controlsSource, /createElement\(['"]style['"]\)/);
    const controlsStyles = await fetch(new URL('/__preview/controls.css', preview.url));
    assert.equal(controlsStyles.status, 200);
    assert.match(controlsStyles.headers.get('content-type'), /^text\/css/);
    assert.match(await controlsStyles.text(), /#aro-preview-controls/);
  } finally {
    await preview.close();
  }

  const server = new MonitorServer(new AgentMonitor());
  const url = await server.start();
  try {
    const productionPage = await (await fetch(url)).text();
    assert.doesNotMatch(productionPage, /__preview/);
    assert.equal((await fetch(new URL('/__preview/events', url))).status, 404);
    assert.equal((await fetch(new URL('/__preview/controls.js', url))).status, 404);
    assert.equal((await fetch(new URL('/__preview/controls.css', url))).status, 404);
    assert.equal(
      (await fetch(new URL('/__preview/api/state', url), {
        headers: { Origin: url },
      })).status,
      404,
    );
    assert.equal(
      (await fetch(new URL('/__preview/api/control', url), {
        method: 'POST',
        headers: { Origin: url, 'Content-Type': 'application/json' },
        body: '{"action":"play"}',
      })).status,
      404,
    );
  } finally {
    await server.close();
  }
});

test('preview controls validate same-origin operations and update simulation state', async () => {
  const preview = await startPreview({
    port: 0,
    duration: 10000,
    interval: 0,
    timeScale: 1,
    loop: false,
    log: () => {},
  });
  const origin = new URL(preview.url).origin;
  const control = (input, headers = {}) => fetch(
    new URL('/__preview/api/control', preview.url),
    {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(input),
    },
  );
  const state = () => fetch(new URL('/__preview/api/state', preview.url), {
    headers: { Origin: origin },
  }).then((response) => response.json());

  try {
    let response = await control({ action: 'pause' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).playing, false);

    const pausedStep = (await state()).step;
    response = await control({ action: 'step' });
    assert.equal((await response.json()).step, pausedStep + 1);
    assert.equal((await state()).playing, false);

    response = await control({ action: 'restart' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).step, 0);
    assert.equal((await state()).playing, false);

    response = await control({ action: 'play' });
    assert.equal((await response.json()).playing, true);
    response = await control({ action: 'reset' });
    let value = await response.json();
    assert.equal(value.playing, false);
    assert.equal(value.step, 0);
    assert.equal(preview.monitor.snapshot().agents.length, 0);

    value = await (await control({ action: 'speed', value: 2 })).json();
    assert.equal(value.speed, 2);
    value = await (await control({ action: 'loop', value: true })).json();
    assert.equal(value.loop, true);
    value = await (await control({ action: 'scenario', value: 'all-idle' })).json();
    assert.equal(value.scenario, 'all-idle');
    assert.equal(value.totalSteps, 4);

    assert.equal((await control({ action: 'scenario', value: 'missing' })).status, 400);
    assert.equal((await control({ action: 'speed', value: 'fast' })).status, 400);
    assert.equal((await control({ action: 'step', value: 1 })).status, 400);
    assert.equal((await control({ action: 'unknown' })).status, 400);
    assert.equal((await control({ surprise: true })).status, 400);
    assert.equal((await control({ action: 'play' }, { Origin: 'https://example.test' })).status, 403);
    assert.equal(
      (await control({ action: 'play' }, { 'Content-Type': 'text/plain' })).status,
      415,
    );
  } finally {
    await preview.close();
  }
});

test('simulation scenarios and direct play/pause controls preserve cleanup state', async () => {
  const events = [];
  const session = new SimulatedAroSession({
    duration: 10000,
    timeScale: 1,
    loop: false,
    scenario: 'failure-path',
  });
  for (const type of ['agent.status', 'subagent.started', 'subagent.failed', 'subagent.completed']) {
    session.on(type, (event) => events.push(event));
  }
  try {
    session.start();
    assert.equal(events.length, 1);
    assert.equal(session.pause().playing, false);
    assert.equal(session.state().step, 1);
    session.step();
    assert.equal(session.state().step, 2);
    assert.equal(session.reset().step, 0);
    assert.equal(session.setScenario('all-idle').scenario, 'all-idle');
    assert.equal(session.setSpeed(4).speed, 4);
    assert.equal(session.setLoop(true).loop, true);
    assert.deepEqual(session.state().scenarios, ['happy-path', 'failure-path', 'all-idle']);
    session.play();
    assert.equal(session.state().playing, true);
  } finally {
    session.close();
  }
  assert.equal(session.state().playing, false);
  assert.equal(session.waits.size, 0);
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
  assert.equal(session.waits.size, 0);
  assert.equal(session.listeners.size, 0);
});

test('disabling loop during terminal retention cannot start another cycle', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const session = new SimulatedAroSession({
    duration: 0,
    interval: 0,
    timeScale: 0,
    loop: true,
  });
  let resets = 0;
  session.on('simulation.reset', () => {
    resets += 1;
  });
  try {
    session.start();
    await session.completion;
    assert.equal(session.state().cycles, 1);
    assert.equal(session.waitingAfterCycle, true);

    assert.equal(session.setLoop(false).loop, false);
    t.mock.timers.tick(TERMINAL_RETENTION_MS + 1);
    assert.equal(session.state().playing, false);
    assert.equal(session.state().cycles, 1);
    assert.equal(resets, 0);
    assert.equal(session.waits.size, 0);
  } finally {
    session.close();
  }
});
