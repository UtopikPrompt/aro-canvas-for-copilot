import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  AgentMonitor,
  MonitorServer,
  ValidationError,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import {
  bindCanvasDeclarations,
  createCanvasRuntime,
} from '../com.github.copilot/extensions/aro-agent-monitor/runtime.js';
import {
  assignDeskSlots,
  hashAgentId,
  statusPresentation,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';
import {
  advanceUpdateOrder,
  EMPTY_UPDATE_ORDER,
  focusScrollBehavior,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/ui-state.js';

class TestCanvasError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

test('validates and normalizes agent status reports', () => {
  assert.deepEqual(
    validateStatusInput({
      agentId: 'agent:42',
      name: '  Quality Judge  ',
      status: 'running',
      task: 'Check implementation',
    }),
    {
      agentId: 'agent:42',
      name: 'Quality Judge',
      status: 'running',
      task: 'Check implementation',
      model: undefined,
      detail: undefined,
    },
  );
  assert.throws(
    () => validateStatusInput({ agentId: '<script>', name: 'Agent', status: 'running' }),
    ValidationError,
  );
  assert.throws(
    () => validateStatusInput({ agentId: '42', name: 'Agent', status: 'waiting' }),
    ValidationError,
  );
});

test('monitor tracks reported state without pretending a registry exists', () => {
  const monitor = new AgentMonitor();
  monitor.report({ agentId: 'worker-1', name: 'Worker', status: 'running' });
  const snapshot = monitor.snapshot();
  assert.equal(snapshot.runningCount, 1);
  assert.equal(snapshot.agents[0].source, 'reported');
  assert.match(snapshot.limitation, /no authoritative live-agent registry/i);
});

test('workflow office maps agent states and desk positions deterministically', () => {
  assert.equal(hashAgentId('worker-1'), hashAgentId('worker-1'));
  assert.notEqual(hashAgentId('worker-1'), hashAgentId('worker-2'));
  const ids = ['worker-c', 'worker-a', 'worker-b'];
  const first = assignDeskSlots(ids, 8);
  const second = assignDeskSlots([...ids].reverse(), 8);
  assert.deepEqual([...first], [...second]);
  assert.equal(new Set(first.values()).size, ids.length);
  assert.deepEqual(statusPresentation('running'), {
    label: 'Running',
    color: '#50f6d1',
    action: 'working',
  });
  assert.equal(statusPresentation('unknown').label, 'Idle');
});

test('monitor UI accepts state updates in timestamp and local sequence order', () => {
  const initial = { updatedAt: '2026-01-01T00:00:00.000Z', agents: [] };
  const newer = { updatedAt: '2026-01-01T00:00:01.000Z', agents: [] };

  const initialFirst = advanceUpdateOrder(EMPTY_UPDATE_ORDER, initial, 1);
  assert.notEqual(initialFirst, EMPTY_UPDATE_ORDER);
  const laterSse = advanceUpdateOrder(initialFirst, newer, 2);
  assert.notEqual(laterSse, initialFirst);

  const sseFirst = advanceUpdateOrder(EMPTY_UPDATE_ORDER, newer, 2);
  assert.equal(advanceUpdateOrder(sseFirst, initial, 1), sseFirst);
  assert.equal(advanceUpdateOrder(sseFirst, newer, 2), sseFirst);
  assert.notEqual(advanceUpdateOrder(sseFirst, newer, 3), sseFirst);
});

test('monitor focus scrolling respects reduced motion', () => {
  assert.equal(focusScrollBehavior(true), 'auto');
  assert.equal(focusScrollBehavior(false), 'smooth');
});

test('session attachment failure is cleaned up and opening can be retried', async () => {
  let attachments = 0;
  const monitorInstances = [];
  const serverInstances = [];

  class FailingOnceMonitor {
    constructor() {
      this.closed = 0;
      monitorInstances.push(this);
    }

    attachSession() {
      attachments += 1;
      if (attachments === 1) throw new Error('attach failed');
    }

    close() {
      this.closed += 1;
    }
  }

  class TestServer {
    constructor() {
      this.closed = 0;
      serverInstances.push(this);
    }

    async start() {
      return 'http://127.0.0.1:12345/';
    }

    async close() {
      this.closed += 1;
    }
  }

  const runtime = createCanvasRuntime({
    AgentMonitor: FailingOnceMonitor,
    MonitorServer: TestServer,
    CanvasError: TestCanvasError,
  });

  await assert.rejects(
    runtime.openInstance({ instanceId: 'retry', session: {} }),
    (error) => error instanceof TestCanvasError && error.code === 'monitor_start_failed',
  );
  assert.equal(monitorInstances[0].closed, 1);
  assert.equal(serverInstances[0].closed, 1);

  const opened = await runtime.openInstance({ instanceId: 'retry', session: {} });
  assert.equal(opened.url, 'http://127.0.0.1:12345/');
  assert.equal(attachments, 2);
  await runtime.onClose({ instanceId: 'retry' });
});

test('partial session attachment cleanup occurs when a subscription throws', () => {
  const monitor = new AgentMonitor();
  let unsubscribed = 0;
  let subscriptions = 0;
  const session = {
    on() {
      subscriptions += 1;
      if (subscriptions === 2) throw new Error('subscribe failed');
      return () => {
        unsubscribed += 1;
      };
    },
  };

  assert.throws(() => monitor.attachSession(session), /subscribe failed/);
  assert.equal(unsubscribed, 1);
  monitor.close();
  assert.equal(unsubscribed, 1);
});

test('close during an in-flight open prevents late session or server installation', async () => {
  let resolveStart;
  const started = new Promise((resolve) => {
    resolveStart = resolve;
  });
  const monitorInstances = [];
  const serverInstances = [];

  class DeferredMonitor {
    constructor() {
      this.attached = false;
      this.closed = 0;
      monitorInstances.push(this);
    }

    attachSession() {
      this.attached = true;
    }

    close() {
      this.closed += 1;
      this.attached = false;
    }
  }

  class DeferredServer {
    constructor() {
      this.started = false;
      this.closed = 0;
      serverInstances.push(this);
    }

    async start() {
      await started;
      this.started = true;
      return 'http://127.0.0.1:23456/';
    }

    async close() {
      this.closed += 1;
      this.started = false;
    }
  }

  const runtime = createCanvasRuntime({
    AgentMonitor: DeferredMonitor,
    MonitorServer: DeferredServer,
    CanvasError: TestCanvasError,
  });
  const opening = runtime.openInstance({ instanceId: 'closing', session: {} });
  await Promise.resolve();
  const closing = runtime.onClose({ instanceId: 'closing' });
  resolveStart();

  await assert.rejects(
    opening,
    (error) => error instanceof TestCanvasError && error.code === 'monitor_open_cancelled',
  );
  await closing;
  assert.equal(monitorInstances[0].attached, false);
  assert.equal(monitorInstances[0].closed >= 2, true);
  assert.equal(serverInstances[0].started, false);
  assert.equal(serverInstances[0].closed >= 2, true);

  const reopened = runtime.openInstance({ instanceId: 'closing', session: {} });
  assert.equal((await reopened).url, 'http://127.0.0.1:23456/');
  await runtime.onClose({ instanceId: 'closing' });
});

test('action handlers update and refresh the opened monitor', async () => {
  class ReadyServer {
    async start() {
      return 'http://127.0.0.1:34567/';
    }

    async close() {}
  }

  const runtime = createCanvasRuntime({
    AgentMonitor,
    MonitorServer: ReadyServer,
    CanvasError: TestCanvasError,
  });
  await runtime.openInstance({ instanceId: 'actions', session: {} });

  const updated = runtime.actionHandlers.update_agent_status({
    instanceId: 'actions',
    input: { agentId: 'worker-1', name: 'Worker', status: 'running' },
  });
  assert.equal(updated.runningCount, 1);
  assert.deepEqual(
    runtime.actionHandlers.refresh_status({ instanceId: 'actions' }),
    updated,
  );
  assert.throws(
    () =>
      runtime.actionHandlers.update_agent_status({
        instanceId: 'actions',
        input: { agentId: 'bad id', name: 'Worker', status: 'running' },
      }),
    (error) => error instanceof TestCanvasError && error.code === 'invalid_status',
  );
  await runtime.onClose({ instanceId: 'actions' });
});

test('extension declaration actions are bound to extension runtime handlers', async () => {
  const declaration = JSON.parse(
    await readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/extension.json',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  const extensionSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/extension.mjs', import.meta.url),
    'utf8',
  );
  const runtime = createCanvasRuntime({
    AgentMonitor,
    MonitorServer: MonitorServer,
    CanvasError: TestCanvasError,
  });
  const canvases = bindCanvasDeclarations({
    canvases: declaration.canvases,
    createCanvas: (canvas) => canvas,
    runtime,
  });

  assert.match(extensionSource, /bindCanvasDeclarations/);
  assert.equal(canvases.length, declaration.canvases.length);
  for (const canvas of canvases) {
    assert.equal(canvas.id, 'aro-agent-monitor');
    assert.equal(canvas.open, runtime.openInstance);
    assert.equal(canvas.onClose, runtime.onClose);
    for (const action of canvas.actions) {
      assert.equal(action.handler, runtime.actionHandlers[action.name]);
    }
  }
});

test('ephemeral server validates status input and serves the UI', async () => {
  const monitor = new AgentMonitor();
  const server = new MonitorServer(monitor);
  const url = await server.start();
  try {
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const page = await fetch(url);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Aro Agent Monitor/);
    const officeModule = await fetch(new URL('/office.js', url));
    assert.equal(officeModule.status, 200);
    assert.match(await officeModule.text(), /export class WorkflowOffice/);
    const uiStateModule = await fetch(new URL('/ui-state.js', url));
    assert.equal(uiStateModule.status, 200);
    assert.match(await uiStateModule.text(), /advanceUpdateOrder/);

    const invalid = await fetch(new URL('/api/status', url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'bad id', name: 'Agent', status: 'running' }),
    });
    assert.equal(invalid.status, 400);

    const valid = await fetch(new URL('/api/status', url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'worker-1',
        name: 'Worker',
        status: 'running',
        task: 'Validate canvas',
      }),
    });
    assert.equal(valid.status, 200);
    assert.equal((await valid.json()).runningCount, 1);
  } finally {
    await server.close();
  }
});

test('SSE endpoint sends the initial snapshot and dynamic updates', async () => {
  const monitor = new AgentMonitor();
  const server = new MonitorServer(monitor);
  const url = await server.start();
  const response = await fetch(new URL('/api/events', url));
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  try {
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/event-stream/);
    const initial = decoder.decode((await reader.read()).value);
    assert.match(initial, /"agents":\[\]/);

    monitor.report({ agentId: 'stream-agent', name: 'Stream Agent', status: 'running' });
    const dynamic = decoder.decode((await reader.read()).value);
    assert.match(dynamic, /"agentId":"stream-agent"/);
    assert.match(dynamic, /"status":"running"/);
  } finally {
    await reader.cancel().catch(() => {});
    await server.close();
  }
});
