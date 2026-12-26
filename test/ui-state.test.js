import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeAgentHierarchy,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/contract.js';
import {
  advanceConnection,
  advanceUpdateOrder,
  connectionNotice,
  focusScrollBehavior,
  focusTargetAgentId,
  INITIAL_CONNECTION,
  isMonitorSnapshot,
  RECONNECT_ATTEMPT_LIMIT,
  truncateCardText,
  visibleSelection,
  agentHierarchy,
  explicitAgentModel,
  formatElapsed,
  agentElapsed,
  agentListViewportHeight,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/ui-state.js';

test('card text keeps identifiers and punctuation and only collapses and truncates', () => {
  const task = 'Fix auth-token_v2.js [draft] #12: a > b, *.md and `npm test`';
  assert.equal(truncateCardText(task), task);
  assert.equal(truncateCardText('  Review\n\n the\tplan  '), 'Review the plan');
  assert.equal(truncateCardText('abcdefghij', 10), 'abcdefghij');
  assert.equal(truncateCardText('abcdefghijk', 10), 'abcdefghi…');
  assert.equal(truncateCardText(undefined), '');
});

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

const connectionAfter = (...events) => events.reduce(advanceConnection, INITIAL_CONNECTION);
const opened = { type: 'open' };
const received = { type: 'snapshot' };
const dropped = { type: 'error', closed: false };

test('connection keeps the last snapshot stale until a new one arrives', () => {
  const live = connectionAfter(opened, received);
  assert.deepEqual(live, {
    state: 'connected',
    failures: 0,
    stale: false,
    hasSnapshot: true,
  });
  assert.equal(connectionNotice(live), '');

  const lost = advanceConnection(live, dropped);
  assert.equal(lost.state, 'reconnecting');
  assert.equal(lost.stale, true);
  assert.equal(connectionNotice(lost), 'Reconnecting… Showing last known state.');

  // A snapshot fetched while the stream is down does not count as live data.
  assert.equal(advanceConnection(lost, received).stale, true);

  const reopened = advanceConnection(lost, opened);
  assert.equal(reopened.state, 'connected');
  assert.equal(reopened.stale, true);
  assert.equal(connectionNotice(reopened), '');
  assert.deepEqual(advanceConnection(reopened, received), live);
});

test('connection reads as disconnected once retries are exhausted or closed', () => {
  const retries = Array.from({ length: RECONNECT_ATTEMPT_LIMIT - 1 }, () => dropped);
  const retrying = connectionAfter(opened, received, ...retries);
  assert.equal(retrying.state, 'reconnecting');

  const exhausted = advanceConnection(retrying, dropped);
  assert.equal(exhausted.state, 'disconnected');
  assert.equal(connectionNotice(exhausted), 'Disconnected. Showing last known state.');
  assert.equal(advanceConnection(exhausted, opened).failures, 0);

  const closed = connectionAfter({ type: 'error', closed: true });
  assert.equal(closed.state, 'disconnected');
  assert.equal(closed.stale, false);
  assert.equal(connectionNotice(closed), 'Disconnected.');

  assert.equal(connectionNotice(connectionAfter(dropped)), 'Reconnecting…');
  assert.equal(connectionNotice(INITIAL_CONNECTION), '');
  assert.equal(advanceConnection(retrying, { type: 'unknown' }), retrying);
});

test('only payloads with an agent list count as monitor snapshots', () => {
  assert.equal(isMonitorSnapshot({ agents: [] }), true);
  for (const value of [null, undefined, 'agents', [], {}, { agents: {} }, { error: 'x' }]) {
    assert.equal(isMonitorSnapshot(value), false);
  }
});

test('focus stays on its agent or moves to the nearest surviving neighbor', () => {
  const before = ['aro', 'a', 'b', 'c'];
  assert.equal(focusTargetAgentId(before, 'b', ['b', 'aro']), 'b');
  assert.equal(focusTargetAgentId(before, 'b', ['aro', 'a', 'c']), 'c');
  assert.equal(focusTargetAgentId(before, 'b', ['aro', 'a']), 'a');
  assert.equal(focusTargetAgentId(before, 'c', ['aro', 'new']), 'aro');
  assert.equal(focusTargetAgentId(before, 'b', []), '');
  assert.equal(focusTargetAgentId(before, 'missing', ['aro']), '');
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
