import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  AGENT_DOMAINS,
  AGENT_ROLES,
  AGENT_STAGES,
  AGENT_STATUSES,
  isTerminalAgentStatus,
  normalizeAgentHierarchy,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/contract.js';
import {
  DOMAIN_OPEN_SPOT_NAMES,
  DOMAIN_PAD_NAMES,
  DOMAIN_WORK_SPOTS,
  STATUS_PRESENTATION,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';
import {
  AgentMonitor,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';

const extensionRoot = new URL(
  '../com.github.copilot/extensions/aro-agent-monitor/',
  import.meta.url,
);

test('the contract module loads in the browser without dependencies', async () => {
  const source = await readFile(new URL('assets/contract.js', extensionRoot), 'utf8');
  assert.doesNotMatch(
    source,
    /^\s*(?:import\b|export\b[^;]*\sfrom\s)|\bimport\s*\(|\brequire\s*\(|\bprocess\./m,
  );
});

test('monitor validation accepts exactly the contract values', () => {
  const base = { agentId: 'a', name: 'Agent', status: 'running' };
  for (const [field, values] of Object.entries({
    status: AGENT_STATUSES,
    role: AGENT_ROLES,
    stage: AGENT_STAGES,
    domain: AGENT_DOMAINS,
  })) {
    for (const value of values) {
      assert.equal(validateStatusInput({ ...base, [field]: value })[field], value);
    }
    assert.throws(() => validateStatusInput({ ...base, [field]: 'unknown' }), new RegExp(field));
  }
});

test('the office presents every contract status and domain', () => {
  assert.deepEqual(Object.keys(STATUS_PRESENTATION), [...AGENT_STATUSES]);
  assert.deepEqual([...DOMAIN_PAD_NAMES, ...DOMAIN_OPEN_SPOT_NAMES], [...AGENT_DOMAINS]);
  assert.deepEqual(DOMAIN_WORK_SPOTS.map((spot) => spot.domain), [...AGENT_DOMAINS]);
  assert.ok(DOMAIN_WORK_SPOTS.every((spot) => Number.isFinite(spot.x) && Number.isFinite(spot.y)));
});

test('terminal statuses are a subset of the contract statuses', () => {
  assert.deepEqual(
    AGENT_STATUSES.filter(isTerminalAgentStatus),
    ['completed', 'failed', 'cancelled'],
  );
});

test('browser hierarchy normalization leaves a monitor snapshot unchanged', (t) => {
  const monitor = new AgentMonitor();
  t.after(() => monitor.close());
  monitor.seedCoordinator();
  monitor.report({ agentId: 'worker', name: 'Worker', status: 'running', role: 'specialist' });
  monitor.report({ agentId: 'judge', name: 'Judge', status: 'idle', role: 'judge' });
  const { agents } = monitor.snapshot();

  assert.deepEqual(normalizeAgentHierarchy(agents), agents);
});
