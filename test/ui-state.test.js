import test from 'node:test';
import assert from 'node:assert/strict';

import {
  advanceUpdateOrder,
  focusScrollBehavior,
  visibleSelection,
  normalizeAgentHierarchy,
  agentHierarchy,
  explicitAgentModel,
  formatElapsed,
  agentElapsed,
  agentListViewportHeight,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/ui-state.js';

test('update order ignores stale and duplicate snapshots', () => {
  const initial = { updatedAt: 100, sequence: 2 };
  assert.equal(
    advanceUpdateOrder(initial, { updatedAt: '1970-01-01T00:00:00.100Z' }, 1),
    initial,
  );
  assert.deepEqual(
    advanceUpdateOrder(initial, { updatedAt: '1970-01-01T00:00:00.101Z' }, 1),
    { updatedAt: 101, sequence: 1 },
  );
  assert.equal(
    advanceUpdateOrder(initial, { updatedAt: '1970-01-01T00:00:00.100Z' }, 2),
    initial,
  );
});

test('UI selection and scroll helpers preserve valid behavior', () => {
  assert.equal(focusScrollBehavior(true), 'auto');
  assert.equal(focusScrollBehavior(false), 'smooth');
  assert.equal(agentListViewportHeight(900, 625), 259);
  assert.equal(agentListViewportHeight(300, 320), 0);
  assert.equal(
    visibleSelection('research-1', [{ agentId: 'research-1' }, { agentId: 'aro' }]),
    'research-1',
  );
  assert.equal(visibleSelection('missing', [{ agentId: 'aro' }]), '');
});

test('agent hierarchy adds the coordinator and marks orphaned links', () => {
  const normalized = normalizeAgentHierarchy([
    { agentId: 'research-1', role: 'specialist' },
    { agentId: 'aro', role: 'coordinator', parentAgentId: 'stale' },
  ]);
  assert.equal(normalized[1].role, 'coordinator');
  assert.equal(normalized[1].parentAgentId, undefined);
  assert.equal(normalized[0].parentAgentId, 'aro');

  const hierarchy = agentHierarchy([
    { agentId: 'aro', role: 'coordinator' },
    { agentId: 'research-1', role: 'specialist' },
    { agentId: 'missing-child', role: 'worker', parentAgentId: 'missing-parent' },
  ]);
  assert.equal(hierarchy.roots.length, 1);
  assert.equal(hierarchy.roots[0].children.length, 1);
  assert.equal(hierarchy.unlinked.length, 1);
  assert.equal(hierarchy.unlinked[0].orphan, true);
});

test('model, elapsed formatting, and agent elapsed remain state-aware', () => {
  assert.equal(explicitAgentModel({ model: '  claude-sonnet  ' }), 'claude-sonnet');
  assert.equal(explicitAgentModel({ model: '   ' }), '');
  assert.equal(formatElapsed(-10), '0s');
  assert.equal(formatElapsed(65_000), '1m 05s');
  assert.equal(formatElapsed(3_661_000), '1h 01m');

  assert.equal(agentElapsed({ status: 'idle', startedAt: '2026-01-01T00:00:00Z' }, 1000), null);
  assert.deepEqual(
    agentElapsed(
      { status: 'running', startedAt: '2026-01-01T00:00:00Z' },
      Date.parse('2026-01-01T00:01:05Z'),
    ),
    {
      live: true,
      since: Date.parse('2026-01-01T00:00:00Z'),
      milliseconds: 65_000,
    },
  );
  assert.deepEqual(
    agentElapsed(
      {
        status: 'completed',
        startedAt: '2026-01-01T00:00:00Z',
        completedAt: '2026-01-01T00:00:10Z',
      },
      0,
    ),
    {
      live: false,
      since: Date.parse('2026-01-01T00:00:00Z'),
      milliseconds: 10_000,
    },
  );
});
