import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SimulatedAroSession,
  previewScenario,
  previewScenarios,
} from '../scripts/preview.mjs';
import { AgentMonitor } from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import { agentCardSummary } from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';

function replayPreview(events) {
  const monitor = new AgentMonitor();
  const session = new SimulatedAroSession({ loop: false });
  session.on('agent.status', (event) => monitor.report(event.data));
  monitor.seedCoordinator();
  monitor.attachSession(session);
  for (const step of events) {
    session.emit(step.type, {
      ...step,
      timestamp: new Date().toISOString(),
      data: { ...step.data },
    });
  }
  return monitor;
}

test('preview scenarios emit detailed intermediate tool activities incrementally', () => {
  const scenarios = Object.keys(previewScenarios);
  assert.deepEqual(scenarios, ['happy-path', 'failure-path', 'all-idle']);

  for (const name of ['happy-path', 'failure-path']) {
    const scenario = previewScenarios[name];
    const starts = scenario.filter((step) => step.type === 'tool.execution_start');
    const completes = scenario.filter((step) => step.type === 'tool.execution_complete');

    assert.ok(starts.length >= 3, `${name} should emit several activity starts`);
    assert.ok(completes.length >= starts.length - 1, `${name} should emit incremental completions`);

    for (const complete of completes) {
      assert.equal(typeof complete.data.description, 'string');
      assert.ok(complete.data.description.length > 0);
    }
  }
});

test('happy preview preserves outcomes and existing subagent hierarchy', () => {
  const completed = previewScenario
    .filter((step) => step.type === 'subagent.completed')
    .map((step) => step.agentId);
  const failed = previewScenario
    .filter((step) => step.type === 'subagent.failed')
    .map((step) => step.agentId);

  assert.deepEqual(completed, [
    'planner-01',
    'implementer-01',
    'validator-01',
    'quality-judge-01',
    'aro-coordinator',
  ]);
  assert.deepEqual(failed, ['security-auditor-01']);

  for (const step of previewScenario) {
    if (step.data?.agentId) {
      assert.equal(
        step.data.parentAgentId ?? 'aro-coordinator',
        'aro-coordinator',
      );
    }
  }
});

test('running preview keeps the active tool visible alongside completed activity', () => {
  const plannerToolStarts = previewScenario
    .map((step, index) => ({ step, index }))
    .filter(({ step }) =>
      step.type === 'tool.execution_start' && step.agentId === 'planner-01');
  const secondToolStart = plannerToolStarts[1].index;
  const monitor = replayPreview(previewScenario.slice(0, secondToolStart + 1));

  const planner = monitor.snapshot().agents.find((agent) => agent.agentId === 'planner-01');
  assert.equal(planner.activityHistory.length, 2);
  assert.equal(agentCardSummary(planner).entries.length, 2);
  monitor.close();
});

test('completed happy preview visibly supplies three activity rows per active card', () => {
  const monitor = replayPreview(previewScenario);
  const expectedCounts = {
    'planner-01': 3,
    'implementer-01': 3,
    'validator-01': 3,
    'security-auditor-01': 3,
    'quality-judge-01': 3,
  };
  const agents = monitor.snapshot().agents;

  for (const [agentId, expected] of Object.entries(expectedCounts)) {
    const agent = agents.find((candidate) => candidate.agentId === agentId);
    assert.ok(agent, `${agentId} should be present`);
    const { entries } = agentCardSummary(agent);
    assert.equal(entries.slice(-3).length, expected, `${agentId} card row count`);
  }
  monitor.close();
});
