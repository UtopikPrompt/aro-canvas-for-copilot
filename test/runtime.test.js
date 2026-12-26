import test from 'node:test';
import assert from 'node:assert/strict';

import { createCanvasRuntime } from '../com.github.copilot/extensions/aro-agent-monitor/runtime.js';

class StubCanvasError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

test('canvas runtime opens one instance, reports status, refreshes, and closes', async () => {
  class StubMonitor {
    constructor() {
      this.closed = false;
      this.seeded = false;
      this.session = undefined;
    }
    seedCoordinator() { this.seeded = true; }
    async attachSession(session) { this.session = session; }
    close() { this.closed = true; }
    report(input) { return { reported: input.agentId }; }
    snapshot() { return { agents: [] }; }
  }
  class StubServer {
    constructor(monitor) {
      this.monitor = monitor;
      this.closed = false;
      this.started = false;
    }
    async start() { this.started = true; return 'http://127.0.0.1:4173/'; }
    async close() { this.closed = true; }
  }

  const runtime = createCanvasRuntime({
    AgentMonitor: StubMonitor,
    MonitorServer: StubServer,
    CanvasError: StubCanvasError,
  });

  const session = { id: 'session-1' };
  const opened = await runtime.openInstance({ instanceId: 'canvas-1', session });
  assert.equal(opened.url, 'http://127.0.0.1:4173/');
  assert.equal(opened.title, 'Aro Agent Monitor');

  assert.deepEqual(
    runtime.actionHandlers.update_agent_status({
      instanceId: 'canvas-1',
      input: { agentId: 'agent-1', name: 'Agent', status: 'running' },
    }),
    { reported: 'agent-1' },
  );
  assert.deepEqual(
    runtime.actionHandlers.refresh_status({ instanceId: 'canvas-1' }),
    { agents: [] },
  );

  await runtime.onClose({ instanceId: 'canvas-1' });
  await runtime.onClose({ instanceId: 'canvas-1' });
  assert.throws(
    () => runtime.actionHandlers.refresh_status({ instanceId: 'canvas-1' }),
    (error) => error instanceof StubCanvasError && error.code === 'monitor_not_open',
  );
});

test('runtime preserves error causes and logs start failures without secrets', async () => {
  const startError = new Error('connect failed: password=hunter2');
  const reportError = new Error('invalid test status');
  class StubMonitor {
    async attachSession(session) { if (session.fail) throw startError; }
    close() {}
    report() { throw reportError; }
  }
  class StubServer {
    async start() { return 'http://127.0.0.1:4173/'; }
    async close() {}
  }
  const lines = [];
  const runtime = createCanvasRuntime({
    AgentMonitor: StubMonitor,
    MonitorServer: StubServer,
    CanvasError: StubCanvasError,
    log: (line) => lines.push(line),
  });

  await assert.rejects(
    runtime.openInstance({ instanceId: 'broken', session: { fail: true } }),
    (error) => error.cause === startError
      && !Object.keys(error).includes('cause')
      && !error.message.includes('hunter2'),
  );
  assert.deepEqual(lines, [
    '[aro-agent-monitor] Monitor start failed: Error: connect failed: password=[redacted]',
  ]);

  await runtime.openInstance({ instanceId: 'ready', session: {} });
  assert.throws(
    () => runtime.actionHandlers.update_agent_status({ instanceId: 'ready', input: {} }),
    (error) => error.code === 'invalid_status' && error.cause === reportError,
  );
});

test('runtime converts report failures and opening failures into canvas errors', async () => {
  class FailingMonitor {
    seedCoordinator() {}
    async attachSession() {}
    close() {}
    report() { throw new Error('invalid test status'); }
  }
  class FailingServer {
    constructor() {}
    async start() { throw new Error('port unavailable'); }
    async close() {}
  }

  const runtime = createCanvasRuntime({
    AgentMonitor: FailingMonitor,
    MonitorServer: FailingServer,
    CanvasError: StubCanvasError,
  });

  await assert.rejects(
    runtime.openInstance({ instanceId: 'broken', session: {} }),
    (error) => error instanceof StubCanvasError
      && error.code === 'monitor_start_failed'
      && /could not start/.test(error.message),
  );

  class ReadyMonitor {
    seedCoordinator() {}
    async attachSession() {}
    close() {}
    report() { throw new Error('invalid test status'); }
    snapshot() { return {}; }
  }
  class ReadyServer {
    constructor() {}
    async start() { return 'http://127.0.0.1:4173/'; }
    async close() {}
  }
  const readyRuntime = createCanvasRuntime({
    AgentMonitor: ReadyMonitor,
    MonitorServer: ReadyServer,
    CanvasError: StubCanvasError,
  });
  await readyRuntime.openInstance({ instanceId: 'ready', session: {} });
  assert.throws(
    () => readyRuntime.actionHandlers.update_agent_status({
      instanceId: 'ready',
      input: {},
    }),
    (error) => error instanceof StubCanvasError
      && error.code === 'invalid_status'
      && error.message === 'invalid test status',
  );
});
