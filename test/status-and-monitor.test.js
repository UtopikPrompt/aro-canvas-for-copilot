import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AgentMonitor,
  ValidationError,
  normalizeSessionState,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';

test('status input validation rejects malformed reports and unknown fields', () => {
  assert.throws(
    () => validateStatusInput(null),
    (error) => error instanceof ValidationError && error.message === 'Input must be an object.',
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'agent/1',
      name: 'Agent',
      status: 'running',
    }),
    /unsupported characters/,
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'agent-1',
      name: 'Agent',
      status: 'paused',
    }),
    /status must be/,
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'agent-1',
      name: 'Agent',
      status: 'running',
      surprise: true,
    }),
    /Unknown field/,
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'same',
      parentAgentId: 'same',
      name: 'Agent',
      status: 'running',
    }),
    /different agent/,
  );
});

test('status input sanitizes strings, redacts activity, and infers behavior fields', () => {
  const value = validateStatusInput({
    agentId: ' agent-1 ',
    parentAgentId: ' aro ',
    name: '  Agent\u0007One  ',
    status: 'running',
    task: 'Inspect https://user:password@example.com/repo',
    detail: 'Bearer sk-secret-value',
  });

  assert.equal(value.agentId, 'agent-1');
  assert.equal(value.parentAgentId, 'aro');
  assert.equal(value.name, 'Agent One');
  assert.equal(value.status, 'running');
  assert.equal(value.role, 'specialist');
  assert.equal(value.stage, 'running');
  assert.match(value.task, /\[redacted\]/);
  assert.match(value.detail, /\[redacted\]/);
});

test('session state normalization accepts aliases and rejects unknown states', () => {
  assert.equal(normalizeSessionState('active'), 'running');
  assert.equal(normalizeSessionState({ state: 'canceled' }), 'cancelled');
  assert.equal(normalizeSessionState('stopped'), 'cancelled');
  assert.equal(normalizeSessionState('idle'), 'idle');
  assert.equal(normalizeSessionState('unknown'), '');
});

test('AgentMonitor reports, subscribes, snapshots, and closes terminal state', () => {
  const monitor = new AgentMonitor();
  monitor.seedCoordinator();

  const snapshots = [];
  const unsubscribe = monitor.subscribe((snapshot) => snapshots.push(snapshot));

  const running = monitor.report({
    agentId: 'research-1',
    name: 'Research Agent',
    status: 'running',
    task: 'Investigate behavior',
  });
  assert.equal(running.runningCount, 1);
  assert.equal(running.flow.running, 1);
  assert.equal(running.agents.find((agent) => agent.agentId === 'research-1').role, 'specialist');
  assert.equal(Object.hasOwn(running, 'operationalSafety'), false);

  const completed = monitor.report({
    agentId: 'research-1',
    name: 'Research Agent',
    status: 'completed',
  });
  assert.equal(completed.runningCount, 0);
  assert.equal(completed.flow.done, 1);
  assert.equal(completed.agents.find((agent) => agent.agentId === 'research-1').completedAt !== undefined, true);
  assert.ok(snapshots.length >= 3);

  unsubscribe();
  monitor.close();
});
