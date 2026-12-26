import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AgentMonitor,
  TERMINAL_RETENTION_MS,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import { SimulatedAroSession } from '../scripts/preview.mjs';

// Only the clock is controlled; the monitor's own removal timers do the work.
function attach(t, { state } = {}) {
  t.mock.timers.enable({
    apis: ['setTimeout', 'Date'],
    now: Date.parse('2026-01-01T00:00:00.000Z'),
  });
  const session = new SimulatedAroSession({ loop: false });
  const monitor = new AgentMonitor();
  monitor.seedCoordinator();
  // The simulator's state() reports playback, so a host session state is passed separately.
  monitor.attachSession({ state, on: (type, listener) => session.on(type, listener) });
  t.after(() => {
    monitor.close();
    session.close();
  });
  return { monitor, session };
}

const timestamp = () => new Date().toISOString();

function emitSubagent(session, type, agentId, data = {}) {
  return session.emit(type, {
    agentId,
    timestamp: timestamp(),
    data: { agentId, agentDisplayName: `Agent ${agentId}`, ...data },
  });
}

const agentById = (monitor, agentId) =>
  monitor.snapshot().agents.find((agent) => agent.agentId === agentId);

test('subagent cancellation stops only the cancelled agents', (t) => {
  const { monitor, session } = attach(t);
  for (const agentId of ['worker-1', 'worker-2', 'worker-3']) {
    emitSubagent(session, 'subagent.started', agentId);
  }
  t.mock.timers.tick(1000);

  emitSubagent(session, 'subagent.cancelled', 'worker-1');
  emitSubagent(session, 'subagent.completed', 'worker-2', { cancelled: true });

  for (const agentId of ['worker-1', 'worker-2']) {
    const agent = agentById(monitor, agentId);
    assert.equal(agent.status, 'cancelled', agentId);
    assert.equal(agent.stage, 'review', agentId);
    assert.equal(agent.task, `Stopped Agent ${agentId}`);
    assert.equal(agent.completedAt, timestamp());
    assert.deepEqual(agent.activityHistory.at(-1), {
      kind: 'error',
      text: `Stopped Agent ${agentId}`,
    });
  }
  assert.equal(agentById(monitor, 'worker-3').status, 'running');
  assert.equal(agentById(monitor, 'aro').status, 'idle');
  const { flow, runningCount } = monitor.snapshot();
  assert.equal(flow.cancelled, 2);
  assert.equal(runningCount, 1);
});

for (const status of ['completed', 'failed', 'cancelled']) {
  test(`a ${status} subagent is removed when the retention window ends`, (t) => {
    const { monitor, session } = attach(t);
    emitSubagent(session, 'subagent.started', 'worker-1');
    emitSubagent(session, `subagent.${status}`, 'worker-1');
    const snapshots = [];
    monitor.subscribe((snapshot) => snapshots.push(snapshot));

    t.mock.timers.tick(TERMINAL_RETENTION_MS - 1);
    assert.equal(monitor.agents.get('worker-1')?.status, status);
    assert.equal(snapshots.length, 1);

    t.mock.timers.tick(1);
    // Read the map directly: snapshot() would also prune and hide a missing timer.
    assert.equal(monitor.agents.has('worker-1'), false);
    assert.equal(snapshots.length, 2);
    assert.deepEqual(snapshots[1].agents.map(({ agentId }) => agentId), ['aro']);
    assert.equal(monitor.terminalTimers.size, 0);
  });
}

test('late events neither revive a cancelled subagent nor extend its retention', (t) => {
  const { monitor, session } = attach(t);
  emitSubagent(session, 'subagent.started', 'worker-1');
  emitSubagent(session, 'subagent.cancelled', 'worker-1');
  const { completedAt } = agentById(monitor, 'worker-1');

  t.mock.timers.tick(10_000);
  for (const type of ['tool.execution_start', 'tool.execution_complete', 'subagent.started']) {
    emitSubagent(session, type, 'worker-1', { toolName: 'view' });
    assert.equal(agentById(monitor, 'worker-1').status, 'cancelled', type);
    assert.equal(agentById(monitor, 'worker-1').completedAt, completedAt, type);
  }

  t.mock.timers.tick(TERMINAL_RETENTION_MS - 10_000);
  assert.equal(monitor.agents.has('worker-1'), false);
});

test('an explicitly restarted agent cancels its pending removal', (t) => {
  const { monitor } = attach(t);
  const report = (status, extra) =>
    monitor.report({ agentId: 'worker-1', name: 'Worker', status, ...extra });

  report('completed');
  t.mock.timers.tick(20_000);
  report('running', { stage: 'running' });
  assert.equal(monitor.terminalTimers.has('worker-1'), false);
  t.mock.timers.tick(TERMINAL_RETENTION_MS * 2);
  assert.equal(monitor.agents.get('worker-1').status, 'running');

  report('cancelled');
  t.mock.timers.tick(TERMINAL_RETENTION_MS - 1);
  assert.equal(monitor.agents.has('worker-1'), true);
  t.mock.timers.tick(1);
  assert.equal(monitor.agents.has('worker-1'), false);
});

for (const [type, data] of [
  ['session.cancelled'],
  ['session.canceled'],
  ['session.stopped'],
  ['session.status', { status: 'canceled' }],
  ['session.state', { state: 'stopped' }],
]) {
  test(`${type} cancels active agents and retains only the coordinator`, (t) => {
    const { monitor, session } = attach(t);
    emitSubagent(session, 'subagent.started', 'active');
    emitSubagent(session, 'subagent.started', 'finished');
    emitSubagent(session, 'subagent.completed', 'finished');
    t.mock.timers.tick(1000);
    const cancelledAt = timestamp();

    session.emit(type, { timestamp: cancelledAt, data });

    assert.equal(monitor.snapshot().sessionState, 'cancelled');
    assert.equal(monitor.snapshot().runningCount, 0);
    for (const agentId of ['aro', 'active']) {
      const agent = agentById(monitor, agentId);
      assert.equal(agent.status, 'cancelled', agentId);
      assert.equal(agent.stage, 'review', agentId);
      assert.equal(agent.detail, 'Session stopped', agentId);
      assert.equal(agent.completedAt, cancelledAt, agentId);
    }
    assert.equal(agentById(monitor, 'finished').status, 'completed');

    session.emit('session.running', { timestamp: timestamp() });
    session.emit('session.resumed', { timestamp: timestamp() });
    assert.equal(monitor.snapshot().sessionState, 'cancelled');
    monitor.report({ agentId: 'late', name: 'Late', status: 'running' });
    assert.equal(agentById(monitor, 'late').status, 'cancelled');

    t.mock.timers.tick(TERMINAL_RETENTION_MS);
    assert.deepEqual([...monitor.agents.keys()], ['aro']);
    t.mock.timers.tick(TERMINAL_RETENTION_MS * 10);
    assert.deepEqual([...monitor.agents.keys()], ['aro']);
    assert.equal(monitor.terminalTimers.size, 0);
  });
}

test('attaching to an already stopped session cancels later activity', (t) => {
  const { monitor, session } = attach(t, { state: 'stopped' });
  assert.equal(monitor.snapshot().sessionState, 'cancelled');

  emitSubagent(session, 'subagent.started', 'worker-1');

  assert.equal(agentById(monitor, 'worker-1').status, 'cancelled');
  assert.equal(monitor.snapshot().runningCount, 0);
});

test('an idle session parks agents without scheduling their removal', (t) => {
  const { monitor, session } = attach(t);
  emitSubagent(session, 'subagent.started', 'worker-1');

  session.emit('session.idle', { timestamp: timestamp() });
  t.mock.timers.tick(TERMINAL_RETENTION_MS * 2);

  assert.equal(agentById(monitor, 'worker-1').status, 'idle');
  assert.equal(monitor.terminalTimers.size, 0);
});

test('closing the monitor detaches the session and cancels removal timers', (t) => {
  const { monitor, session } = attach(t);
  emitSubagent(session, 'subagent.started', 'worker-1');
  emitSubagent(session, 'subagent.completed', 'worker-1');
  const snapshots = [];
  monitor.subscribe((snapshot) => snapshots.push(snapshot));
  assert.equal(monitor.terminalTimers.size, 1);

  monitor.close();

  assert.equal(session.listeners.size, 0);
  assert.equal(monitor.terminalTimers.size, 0);
  assert.equal(emitSubagent(session, 'subagent.started', 'worker-2'), false);
  t.mock.timers.tick(TERMINAL_RETENTION_MS * 2);
  assert.equal(snapshots.length, 1);
  assert.equal(monitor.agents.has('worker-2'), false);
});
