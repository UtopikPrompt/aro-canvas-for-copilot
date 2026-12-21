import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import {
  AgentMonitor,
  AGENT_DOMAINS,
  MonitorServer,
  ValidationError,
  activityKindFromEvent,
  activityTextFromEvent,
  actionSummaryFromEvent,
  TERMINAL_RETENTION_MS,
  terminalAgentExpired,
  deriveAgentStage,
  inferAgentRole,
  inferAgentDomain,
  normalizeAgentName,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import {
  bindCanvasDeclarations,
  createCanvasRuntime,
} from '../com.github.copilot/extensions/aro-agent-monitor/runtime.js';
import {
  OFFICE_WIDTH,
  OFFICE_HEIGHT,
  OFFICE_STATION_GEOMETRY,
  DOMAIN_PAD_CENTERS,
  DOMAIN_AREA_RADIUS,
  DOMAIN_PAD_NAMES,
  DOMAIN_OPEN_SPOT_NAMES,
  DOMAIN_PAD_LAYOUTS,
  DOMAIN_OPEN_WORK_SPOTS,
  DOMAIN_WORK_SPOTS,
  domainWorkPointFor,
  STATION_APPROACH_BOUNDS,
  ROBOT_FRAME_COUNT,
  ROBOT_ROW_COUNT,
  AGENT_WORK_AREAS,
  COORDINATOR_STAND_POSITION,
  DISPATCH_INTERACTION_POINT,
  PERIPHERAL_DIAGNOSTIC_POINTS,
  DISPATCH_VISIT_DURATION_MS,
  CHARACTER_ROLE_CONFIG,
  REVIEW_ROOM_GEOMETRY,
  REVIEW_ROOM_PAD_GEOMETRY,
  WorkflowOffice,
  advanceAgentMovement,
  agentHitAreaFor,
  activityKindForAgent,
  agentSpriteObstacleFor,
  agentPositionFor,
  createAgentMovementState,
  facingDirectionFor,
  agentRoutePointFor,
  agentRouteFor,
  agentTargetsCollide,
  AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS,
  agentChatBubbleAnchorFor,
  agentChatBubbleAnchorOffsetFor,
  agentChatBubbleBottomFor,
  agentChatBubbleDimensionsFor,
  agentChatBubbleRows,
  agentChatBubbleTailXFor,
  activityIconForEntry,
  actionNameForEntry,
  ACTION_LABEL_DURATION_MS,
  appendAgentActionLog,
  activeAgentActionLog,
  overheadAgentActionEntries,
  actionFrameForKind,
  agentChatOpacity,
  agentChatText,
  agentLabelSecondaryText,
  characterRenderAnchorFor,
  wrapChatLines,
  assignStationSlots,
  depthSortedAgents,
  depthBandForY,
  flowTimeline,
  hashAgentId,
  judgeReviewTargetFor,
  labelScaleForAgent,
  fitCanvasText,
  nearestDiagnosticPointFor,
  movementPoseFor,
  OFFICE_DEPTH_BANDS,
  OFFICE_OBJECT_BOUNDS,
  IDLE_CORNER_POSITIONS,
  TERMINAL_CORNER_POSITIONS,
  perspectiveScaleForY,
  placeAgentChatBubble,
  robotFrameFor,
  robotBodySpriteBounds,
  robotRoleRowFor,
  robotRoleScaleFor,
  normalizeOfficeAgentName,
  selectedAgentBubbleEntries,
  selectedAgentBubbleLines,
  separateAgentTargets,
  stationSafePosition,
  statusPresentation,
  visibleSpriteBounds,
  spriteBodyDestinationFor,
  spriteDestinationFor,
  transitionAgentMovement,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';
import {
  advanceUpdateOrder,
  EMPTY_UPDATE_ORDER,
  focusScrollBehavior,
  visibleSelection,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/ui-state.js';

function readPngRgba(image) {
  let offset = 8;
  let width;
  let height;
  let bitDepth;
  let colorType;
  const compressed = [];
  while (offset < image.length) {
    const length = image.readUInt32BE(offset);
    const type = image.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    if (type === 'IHDR') {
      width = image.readUInt32BE(dataStart);
      height = image.readUInt32BE(dataStart + 4);
      bitDepth = image[dataStart + 8];
      colorType = image[dataStart + 9];
    } else if (type === 'IDAT') {
      compressed.push(image.subarray(dataStart, dataStart + length));
    }
    offset += length + 12;
  }
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 6);
  const bytes = inflateSync(Buffer.concat(compressed));
  const stride = width * 4;
  const pixels = Buffer.alloc(height * stride);
  let cursor = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = bytes[cursor++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const raw = bytes[cursor++];
      const left = x >= 4 ? pixels[rowStart + x - 4] : 0;
      const up = y > 0 ? pixels[rowStart + x - stride] : 0;
      const upLeft = y > 0 && x >= 4 ? pixels[rowStart + x - stride - 4] : 0;
      if (filter === 0) pixels[rowStart + x] = raw;
      else if (filter === 1) pixels[rowStart + x] = (raw + left) & 255;
      else if (filter === 2) pixels[rowStart + x] = (raw + up) & 255;
      else if (filter === 3) pixels[rowStart + x] = (raw + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        pixels[rowStart + x] = (raw + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 255;
      } else assert.fail(`Unsupported PNG filter ${filter}`);
    }
  }
  return { width, height, pixels };
}

class TestCanvasError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

test('validates and normalizes agent status reports', () => {
  const redacted = validateStatusInput({
    agentId: 'agent:42',
    name: 'Quality Judge',
    status: 'running',
    task: 'Review token=secret',
    detail: 'Detail token=secret',
  });
  assert.equal(redacted.task, 'Review token=[redacted]');
  assert.equal(redacted.detail, 'Detail token=[redacted]');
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
      role: 'judge',
      stage: 'running',
      domain: 'Code',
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
  assert.throws(
    () => validateStatusInput({ agentId: '42', name: 'Agent', status: 'running', role: 'worker' }),
    ValidationError,
  );
  assert.throws(
    () => validateStatusInput({ agentId: '42', name: 'Agent', status: 'running', stage: 'queued' }),
    ValidationError,
  );
  assert.throws(
    () => validateStatusInput({ agentId: '42', name: 'Agent', status: 'running', domain: 'Ops' }),
    /domain must be one of/,
  );
});

test('agent domains use the exact ordered ten-domain allowlist', () => {
  assert.deepEqual(AGENT_DOMAINS, [
    'Code',
    'Research',
    'Architecture',
    'Infrastructure',
    'Security',
    'Business',
    'General',
    'Data',
    'AI',
    'Content',
  ]);
  assert.deepEqual(inferAgentDomain({ task: 'Implement a TypeScript refactor' }), 'Code');
  assert.deepEqual(inferAgentDomain({ task: 'Investigate platform benchmarks' }), 'Infrastructure');
  assert.deepEqual(inferAgentDomain({ task: 'Prepare launch documentation' }), 'Content');
  assert.deepEqual(inferAgentDomain({ task: 'Unclassified assistance' }), 'General');
});

test('reported task and detail are redacted in state and bubble text', () => {
  const monitor = new AgentMonitor();
  const snapshot = monitor.report({
    agentId: 'reported-agent',
    name: 'Reported Agent',
    status: 'running',
    task: 'Review token=secret',
    detail: 'Finish token=secret before review',
  });
  const agent = snapshot.agents[0];
  const bubbles = selectedAgentBubbleLines(agent);

  assert.equal(agent.task, 'Review token=[redacted]');
  assert.equal(agent.detail, 'Finish token=[redacted] before review');
  assert.deepEqual(bubbles, ['Finish token=[redacted] before review']);
  assert.doesNotMatch(JSON.stringify({ agent, bubbles }), /token=secret/i);
});

test('normalizes optional roles and stages while preserving explicit reports', () => {
  assert.equal(inferAgentRole({ agentId: 'aro', name: 'Aro' }), 'coordinator');
  assert.equal(
    inferAgentRole({ agentId: 'aro-coordinator', name: 'Aro Coordinator' }),
    'coordinator',
  );
  assert.equal(
    inferAgentRole({
      agentId: 'aro-agents:ImplementationSpecialist',
      name: 'Aro · Implementation Specialist',
    }),
    'specialist',
  );
  assert.equal(
    inferAgentRole({
      agentId: 'aro-agents:PreflightJudge',
      name: 'Aro · Preflight Judge',
    }),
    'judge',
  );
  assert.equal(inferAgentRole({ agentId: 'review-preflight', name: 'Preflight' }), 'judge');
  assert.equal(inferAgentRole({ agentId: 'quality-judge', name: 'Quality Judge' }), 'judge');
  assert.equal(inferAgentRole({ agentId: 'final-review', name: 'Final Review' }), 'judge');
  assert.equal(inferAgentRole({ agentId: 'api-worker', name: 'API Worker' }), 'specialist');
  assert.equal(deriveAgentStage('idle'), 'dispatch');
  assert.equal(deriveAgentStage('running'), 'running');
  assert.equal(deriveAgentStage('completed'), 'done');
  assert.equal(deriveAgentStage('failed'), 'review');
  assert.equal(deriveAgentStage('cancelled'), 'review');

  const monitor = new AgentMonitor();
  const snapshot = monitor.report({
    agentId: 'aro',
    name: 'Aro',
    status: 'running',
    role: 'coordinator',
    stage: 'route',
  });
  assert.equal(snapshot.agents[0].role, 'coordinator');
  assert.equal(snapshot.agents[0].stage, 'route');
  assert.equal(snapshot.flow.route, 1);
  assert.equal(snapshot.flow.running, 0);

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'completed' });
  assert.equal(monitor.snapshot().agents[0].stage, 'done');
  monitor.report({ agentId: 'aro', name: 'Aro', status: 'running' });
  assert.equal(
    monitor.snapshot().agents[0].stage,
    'done',
    'derived reports must not move an existing stage backwards',
  );
  monitor.report({ agentId: 'aro', name: 'Aro', status: 'running', stage: 'route' });
  assert.equal(
    monitor.snapshot().agents[0].stage,
    'route',
    'an explicit manual report can correct the flow stage',
  );
});

test('terminal agents expire after a short retention period', () => {
  assert.equal(TERMINAL_RETENTION_MS, 30_000);
  const completedAt = 10000;
  assert.equal(terminalAgentExpired(
    { status: 'completed', completedAt: new Date(completedAt).toISOString() },
    completedAt + 29_999,
  ), false);
  assert.equal(terminalAgentExpired(
    { status: 'completed', completedAt: new Date(completedAt).toISOString() },
    completedAt + 30_000,
  ), true);
  assert.equal(terminalAgentExpired(
    { status: 'running', completedAt: new Date(completedAt).toISOString() },
    completedAt + 30_000,
  ), false);
});

test('Aro terminal auto-dismiss timer follows visibility and is cleaned up on close', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const monitor = new AgentMonitor();

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'completed' });
  assert.equal(monitor.terminalTimers.size, 1);
  t.mock.timers.tick(TERMINAL_RETENTION_MS - 1);
  assert.equal(monitor.snapshot().agents.some((agent) => agent.agentId === 'aro'), true);
  t.mock.timers.tick(1);
  assert.equal(monitor.snapshot().agents.some((agent) => agent.agentId === 'aro'), false);
  assert.equal(monitor.terminalTimers.size, 0);

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'running' });
  assert.equal(monitor.terminalTimers.size, 0);

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'completed' });
  assert.equal(monitor.terminalTimers.size, 1);

  monitor.close();
  assert.equal(monitor.terminalTimers.size, 0);
});

test('monitor seeds Aro as the local idle coordinator only when opened', () => {
  const monitor = new AgentMonitor();
  assert.deepEqual(monitor.snapshot().agents, []);
  monitor.seedCoordinator();
  const aro = monitor.snapshot().agents.find((agent) => agent.agentId === 'aro');
  assert.equal(aro.status, 'idle');
  assert.equal(aro.role, 'coordinator');
  assert.equal(aro.stage, 'dispatch');
  assert.equal(aro.source, 'local-coordinator');
});

test('monitor tracks reported state without pretending a registry exists', () => {
  const monitor = new AgentMonitor();
  monitor.report({ agentId: 'worker-1', name: 'Worker', status: 'running' });
  monitor.report({ agentId: 'worker-2', name: 'Idle Worker', status: 'idle' });
  const snapshot = monitor.snapshot();
  assert.equal(snapshot.runningCount, 1);
  assert.equal(snapshot.agents.length, 2);
  assert.equal(snapshot.agents[0].source, 'reported');
  assert.equal(snapshot.agents.find((agent) => agent.status === 'idle').agentId, 'worker-2');
  assert.match(snapshot.limitation, /no authoritative live-agent registry/i);
  assert.deepEqual(snapshot.flow, {
    route: 0,
    dispatch: 1,
    running: 1,
    review: 0,
    done: 0,
    failed: 0,
    cancelled: 0,
  });
});

test('snapshot flow counts actual stages and terminal outcomes separately', () => {
  const monitor = new AgentMonitor();
  monitor.report({
    agentId: 'routed',
    name: 'Coordinator',
    status: 'idle',
    stage: 'route',
  });
  monitor.report({ agentId: 'working', name: 'Worker', status: 'running' });
  monitor.report({ agentId: 'failed', name: 'Worker', status: 'failed' });
  monitor.report({ agentId: 'cancelled', name: 'Worker', status: 'cancelled' });
  monitor.report({ agentId: 'done', name: 'Worker', status: 'completed' });

  assert.deepEqual(monitor.snapshot().flow, {
    route: 1,
    dispatch: 0,
    running: 1,
    review: 2,
    done: 1,
    failed: 1,
    cancelled: 1,
  });
});

test('agent names normalize prefixes and terminal slots stay unique', () => {
  assert.equal(normalizeAgentName('Aro · Project Assessment Expert'), 'Project Assessment Expert');
  assert.equal(normalizeOfficeAgentName('Aro · Project Assessment Expert'), 'Project Assessment Expert');
  assert.equal(new Set(TERMINAL_CORNER_POSITIONS.map(({ x, y }) => `${x}:${y}`)).size, 12);
});

test('live tool events create action-focused agent activity text', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  assert.equal(activityTextFromEvent({
    data: { toolName: 'rg', detail: 'Searching office implementation' },
  }), 'Searching office implementation');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'rg',
      arguments: { pattern: 'character placement', paths: 'assets/office.js' },
    },
  }, 'tool-start'), 'Search for character placement');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'apply_patch',
      arguments: { path: 'C:/repo/com.github.copilot/extensions/aro-agent-monitor/assets/office.js' },
    },
  }, 'tool-start'), 'Edit aro-agent-monitor/assets/office.js');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'skill',
      arguments: { skill: 'troubleshoot' },
    },
  }, 'tool-start'), 'Read skill troubleshoot');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'view',
      arguments: { path: 'C:/Users/Steeve/.copilot/logs/session-events.json' },
    },
  }, 'tool-start'), 'Read C:/Users/Steeve/.copilot/logs/session-events.json');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'view',
      arguments: {
        path: 'com.github.copilot/extensions/aro-agent-monitor/monitor.js',
        view_range: [84, 120],
      },
    },
  }, 'tool-start'), 'Read com.github.copilot/extensions/aro-agent-monitor/monitor.js, lines 84 to 120');
  assert.equal(activityKindFromEvent({
    data: { toolName: 'rg' },
  }), 'search');
  assert.doesNotMatch(
    actionSummaryFromEvent({ data: { detail: 'Working on the implementation' } }, 'tool-start'),
    /Using Action|Doing Action/,
  );

  handlers.get('subagent.started')({
    agentId: 'implementation-specialist',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      agentDescription: 'Implementing the canvas',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'implementation-specialist',
    data: { toolName: 'rg', detail: 'Searching office implementation' },
  });
  const specialist = monitor.snapshot().agents.find(
    (agent) => agent.agentId === 'implementation-specialist',
  );
  assert.equal(specialist.status, 'running');
  assert.equal(specialist.role, 'specialist');
  assert.equal(specialist.task, 'Searching office implementation');
  assert.equal(specialist.detail, 'Searching office implementation');
});

test('live mixed activity kinds are retained as distinct per-agent bubble rows', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('subagent.started')({
    agentId: 'implementation-specialist',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      agentDescription: 'Inspecting 93 uncommitted changes',
    },
  });
  for (const data of [
    { toolName: 'rg', detail: 'Search for validateRecoveryException' },
    { toolName: 'rg', detail: 'Search for recovery approval flow' },
    { toolName: 'view', detail: 'Read | # package.json | lines 1 to 160' },
    { toolName: 'view', detail: 'Read | # evolutionApprovalTrust.js' },
    { toolName: 'powershell', detail: 'gh auth login --hostname github.com' },
  ]) {
    handlers.get('tool.execution_start')({
      agentId: 'implementation-specialist',
      data,
    });
  }
  handlers.get('tool.execution_start')({
    agentId: 'implementation-specialist',
    data: { toolName: 'powershell', detail: 'gh auth login --hostname github.com' },
  });
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: {
      toolName: 'view',
      arguments: { path: 'C:/repo/package.json' },
    },
  });

  const agent = monitor.snapshot().agents[0];
  assert.deepEqual(agent.activityHistory, [
    { kind: 'agent', text: 'Inspecting 93 uncommitted changes' },
    { kind: 'search', text: 'Search for validateRecoveryException' },
    { kind: 'search', text: 'Search for recovery approval flow' },
    { kind: 'read', text: 'Read | # package.json | lines 1 to 160' },
    { kind: 'read', text: 'Read | # evolutionApprovalTrust.js', completed: true },
    { kind: 'terminal', text: 'gh auth login --hostname github.com' },
    { kind: 'terminal', text: 'gh auth login --hostname github.com' },
  ]);
  assert.deepEqual(
    selectedAgentBubbleLines(agent),
    agent.activityHistory.map(({ text }) => text),
  );
  assert.ok(agent.activityHistory.every(
    (row) => !/\b(?:token|secret|password)=\S+/i.test(row.text),
  ));
});

test('successful action completion keeps the action row and marks it complete', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('subagent.started')({
    agentId: 'implementation-specialist',
    data: {
      agentDisplayName: 'Implementation Specialist',
      agentDescription: 'Inspecting implementation',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'implementation-specialist',
    data: { toolName: 'view', detail: 'Read package.json' },
  });
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: {
      toolName: 'view',
      detail: 'Read package.json',
      durationMs: 42,
    },
  });

  const agent = monitor.snapshot().agents[0];
  assert.equal(agent.activityHistory.length, 2);
  assert.deepEqual(agent.activityHistory.at(-1), {
    kind: 'read',
    text: 'Read package.json',
    completed: true,
  });
  assert.equal(agent.task, 'Read package.json');
  assert.equal(agent.detail, 'Read package.json');
  assert.deepEqual(selectedAgentBubbleEntries(agent).at(-1), {
    text: 'Read package.json',
    icon: 'read',
    completed: true,
  });
  assert.doesNotMatch(agent.activityHistory.map(({ text }) => text).join('\n'), /finished/i);
});

test('subagent completion marks its existing action without adding a finish label', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('subagent.started')({
    agentId: 'implementation-specialist',
    data: {
      agentDisplayName: 'Implementation Specialist',
      agentDescription: 'Implementing the requested UI change',
    },
  });
  handlers.get('subagent.completed')({
    agentId: 'implementation-specialist',
    data: { durationMs: 125 },
  });

  const agent = monitor.snapshot().agents[0];
  assert.equal(agent.status, 'completed');
  assert.deepEqual(agent.activityHistory, [{
    kind: 'agent',
    text: 'Implementing the requested UI change',
    completed: true,
  }]);
  assert.equal(agent.task, 'Dispatching Implementation Specialist');
  assert.doesNotMatch(agent.task, /finished/i);
  assert.deepEqual(selectedAgentBubbleEntries(agent), [{
    text: 'Implementing the requested UI change',
    icon: 'agent',
    completed: true,
  }]);
});

test('overhead and card activity rows preserve every history entry in source order', () => {
  const history = Array.from({ length: 14 }, (_, index) => ({
    kind: ['search', 'read', 'edit', 'terminal'][index % 4],
    text: `Action ${index + 1}: ${'long detail '.repeat(8)}`,
  }));
  const agent = { activityHistory: history };
  const expected = selectedAgentBubbleEntries(agent);
  const log = appendAgentActionLog([], [], expected, 1000);
  const overhead = overheadAgentActionEntries(agent, log, 2_000);

  assert.equal(overhead.length, history.length);
  assert.deepEqual(
    overhead.map(({ icon, text }) => ({ icon, text })),
    history.map((entry) => ({ icon: entry.kind, text: entry.text.trim().slice(0, 500) })),
  );
  assert.equal(overhead[0].text, history[0].text.trim());
  assert.equal(overhead.at(-1).text, history.at(-1).text.trim());
});

test('activity history redacts sensitive values before state and bubbles expose them', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  handlers.get('subagent.started')({
    agentId: 'implementation-specialist',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      agentDescription: 'Inspecting changes',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'implementation-specialist',
    data: {
      toolName: 'powershell',
      detail: 'gh auth token=super-secret-value --hostname github.com',
    },
  });

  const agent = monitor.snapshot().agents[0];
  assert.match(agent.task, /token=\[redacted\]/i);
  assert.match(agent.detail, /token=\[redacted\]/i);
  assert.match(agent.activityHistory.at(-1).text, /token=\[redacted\]/i);
  assert.doesNotMatch(JSON.stringify(agent), /super-secret-value/);
});

test('session events normalize roles and stages without inventing route events', () => {
  const monitor = new AgentMonitor();
  const baseMs = Date.now();
  const startedAt = new Date(baseMs).toISOString();
  const completedAt = new Date(baseMs + 1000).toISOString();
  const staleFailedAt = new Date(baseMs - 1000).toISOString();
  const otherFailedAt = new Date(baseMs + 2000).toISOString();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('subagent.started')({
    agentId: 'judge-preflight',
    data: { agentDisplayName: 'Aro · Preflight Quality Judge' },
    timestamp: startedAt,
  });
  let agent = monitor.snapshot().agents[0];
  assert.equal(agent.role, 'judge');
  assert.equal(agent.stage, 'running');
  assert.deepEqual(monitor.snapshot().flow, {
    route: 0,
    dispatch: 0,
    running: 1,
    review: 0,
    done: 0,
    failed: 0,
    cancelled: 0,
  });

  handlers.get('subagent.completed')({
    agentId: 'judge-preflight',
    data: { durationMs: 12 },
    timestamp: completedAt,
  });
  agent = monitor.snapshot().agents[0];
  assert.equal(agent.stage, 'done');
  assert.equal(agent.status, 'completed');

  handlers.get('subagent.failed')({
    agentId: 'judge-preflight',
    data: { error: 'stale failure event' },
    timestamp: staleFailedAt,
  });
  agent = monitor.snapshot().agents[0];
  assert.equal(agent.stage, 'done', 'session events must not regress a completed stage');
  assert.equal(agent.completedAt, completedAt);

  handlers.get('subagent.failed')({
    agentId: 'judge-failed',
    data: { agentDisplayName: 'Final Review' },
    timestamp: otherFailedAt,
  });
  const failed = monitor.snapshot().agents.find((item) => item.agentId === 'judge-failed');
  assert.equal(failed.role, 'judge');
  assert.equal(failed.stage, 'review');
  assert.equal(monitor.snapshot().flow.failed, 1);
});

test('Aro-prefixed specialist tool events do not route to the coordinator', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('tool.execution_start')({
    agentId: 'aro-agents:ImplementationSpecialist',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      toolName: 'rg',
      detail: 'Searching specialist implementation',
    },
  });

  const agents = monitor.snapshot().agents;
  assert.equal(agents.length, 1);
  assert.equal(agents[0].agentId, 'aro');
  assert.equal(agents[0].task, 'Coordinate agent workflow');
  assert.equal(agents[0].role, 'coordinator');
});

test('agent chat bubbles show verbose wrapped activity', () => {
  assert.equal(
    agentChatText({
      task: 'Running rg',
      detail: 'Searching office implementation for character placement',
    }),
    'Searching office implementation for character placement',
  );
  const lines = wrapChatLines(
    'Running rg — Searching office implementation for character placement',
    28,
    3,
  );
  assert.ok(lines.length >= 2);
  assert.ok(lines.every((line) => line.length <= 28));
});

test('agent chat bubbles use live logs and expire after five seconds', () => {
  assert.equal(
    agentChatText({ status: 'running', task: 'Dispatch specialist', detail: 'Reviewing implementation' }),
    'Reviewing implementation',
  );
  assert.equal(
    agentChatText({ status: 'running', task: 'Inspecting current tool activity', detail: 'Local coordinator' }),
    'Inspecting current tool activity',
  );
  assert.equal(
    agentChatText({ status: 'running', task: 'working', detail: 'Running' }),
    '',
  );
  assert.equal(agentChatOpacity(1000, 1000), 0);
  assert.equal(agentChatOpacity(1100, 1000), 0.4);
  assert.equal(agentChatOpacity(3000, 1000), 1);
  assert.equal(agentChatOpacity(6000, 1000), 0);
  assert.equal(agentChatOpacity(7000, 1000), 0);
  assert.equal(agentChatOpacity(3000, 1000, 5000, true), 1);
  assert.equal(agentChatOpacity(9000, 1000, 5000, false, true), 1);
});

test('action log keeps full-text icon rows and expires transient entries independently', () => {
  const entries = [
    { text: 'Search all implementation details', icon: 'search' },
    { text: 'Read a very long source file path', icon: 'read' },
    { text: 'Edit office.js', icon: 'edit' },
    { text: 'Run npm test', icon: 'terminal' },
    { text: 'Failed validation', icon: 'error' },
  ];
  const log = appendAgentActionLog([], [], entries, 1000);
  assert.equal(log.length, 5);
  assert.deepEqual(log.map(({ text }) => text), entries.map(({ text }) => text));
  assert.deepEqual(actionNameForEntry(entries[0]), 'Search');
  assert.equal(activeAgentActionLog(log, 5999).length, 5);
  assert.equal(activeAgentActionLog(log, 6001).length, 3);
  assert.equal(activeAgentActionLog(log, 6004).length, 0);

  const next = [
    ...entries.slice(1),
    { text: 'Edit final styles', icon: 'edit' },
  ];
  const merged = appendAgentActionLog(log, entries, next, 7000);
  assert.equal(merged.at(-1).name, 'Edit');
  assert.equal(merged.at(-1).observedAt, 7000);
  assert.equal(merged.at(-2).observedAt, 1004);
});

test('overhead action labels expire while agent history remains available', () => {
  assert.equal(ACTION_LABEL_DURATION_MS, 5_000);
  const entries = [
    { text: 'Read a source file', icon: 'read' },
    { text: 'Run npm test', icon: 'terminal' },
  ];
  const agent = { activityHistory: entries };
  const log = appendAgentActionLog([], [], entries, 1_000);

  assert.equal(overheadAgentActionEntries(agent, log, 5_999).length, 2);
  assert.equal(overheadAgentActionEntries(agent, log, 6_000).length, 1);
  assert.equal(overheadAgentActionEntries(agent, log, 6_001).length, 0);
  assert.equal(selectedAgentBubbleEntries(agent).length, 2);
  assert.equal(activeAgentActionLog(log, 6_001).length, 0);
});

test('character role profiles are immutable and unknown roles use specialist defaults', () => {
  const x = 320;
  const y = 300;
  const renderScale = 1.25;

  assert.equal(Object.isFrozen(CHARACTER_ROLE_CONFIG), true);
  for (const profile of Object.values(CHARACTER_ROLE_CONFIG)) {
    assert.equal(Object.isFrozen(profile), true);
    assert.equal(Object.isFrozen(profile.renderOffset), true);
    assert.equal(Object.isFrozen(profile.bubbleOffset), true);
  }
  assert.deepEqual(CHARACTER_ROLE_CONFIG.coordinator, {
    spriteRow: 0,
    fixedScale: 1,
    perspective: false,
    renderOffset: { x: 0, y: 0 },
    bubbleOffset: { x: 0, y: 30 },
  });
  assert.deepEqual(CHARACTER_ROLE_CONFIG.judge, {
    spriteRow: 1,
    fixedScale: 1,
    perspective: false,
    renderOffset: { x: 0, y: 0 },
    bubbleOffset: { x: 0, y: 10 },
  });
  assert.deepEqual(CHARACTER_ROLE_CONFIG.specialist, {
    spriteRow: 2,
    fixedScale: 1,
    perspective: false,
    renderOffset: { x: 0, y: 0 },
    bubbleOffset: { x: 0, y: 0 },
  });
  assert.deepEqual(AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS, {
    coordinator: { x: 0, y: 30 },
    judge: { x: 0, y: 10 },
    specialist: { x: 0, y: 0 },
  });
  assert.equal(Object.isFrozen(AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS), true);
  assert.notEqual(
    AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS.coordinator,
    AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS.judge,
  );
  assert.notEqual(
    AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS.judge,
    AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS.specialist,
  );
  assert.equal(
    agentChatBubbleAnchorOffsetFor('unknown-role'),
    AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS.specialist,
  );
  assert.deepEqual(
    agentChatBubbleAnchorFor('coordinator', x, y, renderScale),
    { x: 320, y: 172.5 },
  );
  assert.deepEqual(
    agentChatBubbleAnchorFor('judge', x, y, renderScale),
    { x: 320, y: 197.5 },
  );
  assert.deepEqual(
    agentChatBubbleAnchorFor('specialist', x, y, renderScale),
    { x: 320, y: 210 },
  );
  const coordinatorAnchor = characterRenderAnchorFor('coordinator', 480, 275, 1);
  assert.deepEqual(coordinatorAnchor, { x: 480, y: 275 });
  assert.deepEqual(
    characterRenderAnchorFor('judge', 346, 142, 0.82),
    { x: 346, y: 142 },
  );
  assert.deepEqual(
    characterRenderAnchorFor('specialist', 280, 170, 0.82),
    { x: 280, y: 170 },
  );
  const visibleFootBottom = coordinatorAnchor.y;
  const standCenterY = 275;
  assert.ok(
    Math.abs(visibleFootBottom - standCenterY) < 0.1,
    'coordinator sprite feet must align with the drawn stand center',
  );
  assert.deepEqual(
    agentChatBubbleAnchorFor('unknown-role', x, y, renderScale),
    agentChatBubbleAnchorFor('specialist', x, y, renderScale),
  );
  assert.equal(agentChatBubbleBottomFor('judge', y, renderScale), 197.5);
  assert.equal(agentChatBubbleBottomFor('coordinator', y, renderScale), 172.5);
});

test('selected agent bubble shows every captured activity entry with meaningful icons', () => {
  assert.deepEqual(selectedAgentBubbleLines({
    name: 'Aro',
    status: 'running',
    stage: 'route',
    task: 'Dispatch specialist',
    detail: 'Reviewing the implementation',
    model: 'GPT-5.2',
  }), ['Reviewing the implementation']);
  assert.deepEqual(selectedAgentBubbleLines({
    status: 'running',
    task: 'working',
    detail: 'Running',
    model: 'GPT-5.2',
  }), []);
  assert.deepEqual(selectedAgentBubbleLines({
    status: 'running',
    task: 'gh auth login',
    detail: 'gh auth login',
    activityHistory: [
      'Inspecting 93 uncommitted changes',
      'Search for validateRecoveryException',
      'Search for recovery approval flow',
      'Search for recovery approval flow',
      'Read | # package.json | lines 1 to 160',
    ],
  }), [
    'Inspecting 93 uncommitted changes',
    'Search for validateRecoveryException',
    'Search for recovery approval flow',
    'Search for recovery approval flow',
    'Read | # package.json | lines 1 to 160',
  ]);
  assert.deepEqual(selectedAgentBubbleEntries({
    activityHistory: [
      { kind: 'search', text: 'Search for validateRecoveryException' },
      { kind: 'read', text: 'Read src/monitor.js, lines 84 to 120' },
      { kind: 'terminal', text: 'Run npm test' },
      { kind: 'edit', text: 'Edit src/office.js' },
      { kind: 'complete', text: 'Completed specialist' },
    ],
  }), [
    { text: 'Search for validateRecoveryException', icon: 'search' },
    { text: 'Read src/monitor.js, lines 84 to 120', icon: 'read' },
    { text: 'Run npm test', icon: 'terminal' },
    { text: 'Edit src/office.js', icon: 'edit' },
    { text: 'Completed specialist', icon: 'complete' },
  ]);
  assert.deepEqual(selectedAgentBubbleEntries({
    activityHistory: [
      { kind: 'edit', text: 'Edit office.js', completed: true },
      { kind: 'error', text: 'Failed: Run npm test' },
    ],
  }), [
    { text: 'Edit office.js', icon: 'edit', completed: true },
    { text: 'Failed: Run npm test', icon: 'error' },
  ]);
  assert.equal(activityIconForEntry({ text: 'Read package.json' }), 'read');
  assert.equal(activityIconForEntry({ text: 'Search for activity event' }), 'search');
  const fullPath = 'C:/repo/com.github.copilot/extensions/aro-agent-monitor/very-long-filename.js';
  const [readRow] = agentChatBubbleRows([
    { text: `Read ${fullPath}, lines 84 to 120`, icon: 'read' },
  ], 32);
  assert.equal(readRow.icon, 'read');
  assert.equal(readRow.lines.join(''), `Read${fullPath}, lines 84 to 120`);
  assert.deepEqual(selectedAgentBubbleLines(null), []);
});

test('canvas label text fits the available width with an ellipsis fallback', () => {
  const measure = (value) => Array.from(value).length * 4;
  assert.equal(fitCanvasText('short task', 40, measure), 'short task');
  assert.equal(
    fitCanvasText('Inspecting a very long task description', 40, measure),
    'Inspectin…',
  );
  assert.equal(fitCanvasText('abcdefgh', 9, measure), 'a…');
  assert.equal(
    fitCanvasText(
      'abcdefgh',
      12,
      (value) => value === '…' ? 100 : Array.from(value).length * 4,
    ),
    '...',
  );
});

test('subagent labels show an open-chat action and center a measured model capsule above them', () => {
  const originalWindow = globalThis.window;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  const labels = [];
  const capsules = [];
  const measuredModels = [];
  const context = {
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    setTransform() {},
    fillRect() {},
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    roundRect(x, y, width, height) {
      if (height >= 12 && height <= 15) {
        capsules.push({ x, y, width, height });
      }
    },
    ellipse() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText(value) {
      labels.push(String(value));
    },
    measureText(value) {
      measuredModels.push(String(value));
      return { width: String(value).length * 4.25 };
    },
    setLineDash() {},
    translate() {},
    scale() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 1024 }),
    addEventListener() {},
  };

  globalThis.window = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  globalThis.ResizeObserver = class {
    observe() {}
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    const office = new WorkflowOffice(canvas);
    office.update([
      {
        agentId: 'worker-model',
        name: 'Model Worker With A Very Long Agent Label',
        status: 'running',
        stage: 'running',
        task: 'Inspecting label text while investigating an exceptionally long task description',
        model: 'Claude Sonnet 4.5',
        role: 'specialist',
      },
      {
        agentId: 'worker-fallback',
        name: 'Fallback Worker',
        status: 'idle',
        stage: 'dispatch',
        task: '',
        detail: 'Reviewing an exceptionally long detail payload that must not flood the label',
        role: 'specialist',
      },
    ]);

    assert.ok(labels.some(
      (label) => label.startsWith('Model Worker') && label.endsWith('…'),
    ));
    assert.ok(labels.includes('Claude Sonnet 4.5'));
    assert.equal(labels.filter((label) => label === 'Open subagent chat').length, 2);
    assert.ok(!labels.includes('Inspecting label text while investigating an exceptionally long task description'));
    assert.equal(
      agentLabelSecondaryText({
        role: 'coordinator',
        status: 'running',
        task: 'Active tool: Search for function evidenceOperationMapping',
      }),
      'Active tool: Search for function evidenceOperationMapping',
    );
    assert.ok(!labels.includes('thinking'));
    assert.ok(measuredModels.includes('Claude Sonnet 4.5'));
    assert.equal(capsules.length, 1);
    const record = office.agents.get('worker-model');
    const scale = record.renderFrame.labelScale;
    const modelWidth = Math.round(('Claude Sonnet 4.5'.length * 4.25) + 12 * scale);
    assert.equal(capsules[0].width, modelWidth);
    assert.ok(capsules[0].width < 114 * scale);
    assert.ok(
      Math.abs((capsules[0].x + capsules[0].width / 2) - record.renderFrame.x) <= 1,
      'the model capsule must remain centered above the agent',
    );
    assert.equal(
      Math.round(capsules[0].y + capsules[0].height),
      Math.round(record.renderFrame.y + 17 * scale),
    );
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalResizeObserver === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = originalResizeObserver;
    if (originalRequestAnimationFrame === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    if (originalCancelAnimationFrame === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  }
});

test('agent selection remains valid while all statuses stay visible', () => {
  const agents = [
    { agentId: 'worker-running', status: 'running' },
    { agentId: 'worker-idle', status: 'idle' },
    { agentId: 'worker-completed', status: 'completed' },
    { agentId: 'worker-idle-2', status: 'idle' },
  ];

  assert.equal(visibleSelection('worker-idle', agents), 'worker-idle');
  assert.equal(visibleSelection('worker-running', agents), 'worker-running');
  assert.equal(visibleSelection('missing-agent', agents), '');
});

test('monitor UI omits the page header and idle filter while keeping every agent visible', async () => {
  const [index, app, styles] = await Promise.all([
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/index.html',
        import.meta.url,
      ),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css', import.meta.url),
      'utf8',
    ),
  ]);

  assert.doesNotMatch(index, /Isometric workflow map/);
  assert.doesNotMatch(index, /class="page-header"|Session activity|<h1\b|running-count/);
  assert.doesNotMatch(app, /#running-count|runningCount\.textContent/);
  assert.doesNotMatch(styles, /page-header|\.eyebrow|\.running-summary/);
  assert.doesNotMatch(index, /show-idle|idle-filter|Hide idle|Show idle/i);
  assert.doesNotMatch(index, /office-agent-controls/);
  assert.doesNotMatch(app, /renderOfficeControls|office-agent-button/);
  assert.doesNotMatch(styles, /idle-filter|show-idle/i);
  assert.doesNotMatch(app, /filterAgentVisibility|idleFilterLabel|showIdle|visibleAgents|latestSnapshot/);
  assert.match(app, /office\.update\(allAgents, snapshot\.flow\)/);
  assert.match(app, /compactCardActivity/);
  assert.match(app, /detail !== task/);
  assert.match(app, /card\.role = 'button'/);
  assert.match(app, /card\.tabIndex = 0/);
  assert.match(app, /card\.addEventListener\('click'/);
  assert.match(app, /event\.key !== 'Enter' && event\.key !== ' '/);
  assert.doesNotMatch(app, /className = 'agent-focus'/);
  assert.match(app, /entry\.completed/);
  assert.match(app, /agent-activity-checkmark/);
  assert.match(styles, /\.agent-card:focus-visible/);
  assert.match(styles, /\.agent-card\[aria-pressed="true"\]/);
  assert.match(styles, /\.agent-activity-checkmark/);
});

test('monitor UI keeps data limitations accessible without the event banner', async () => {
  const [index, styles, app] = await Promise.all([
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/index.html',
        import.meta.url,
      ),
      'utf8',
    ),
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css',
        import.meta.url,
      ),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
  ]);

  assert.doesNotMatch(index, /Event-driven visualization/);
  assert.doesNotMatch(
    index,
    /Select an agent or use the status buttons below to focus its details\. The office represents reported and live events; it is a visual map, not direct observation or integrations\./,
  );
  assert.match(index, /aria-describedby="limitation"/);
  assert.match(index, /id="limitation" class="visually-hidden"/);
  assert.match(styles, /\.visually-hidden/);
  assert.match(app, /limitation\.textContent = snapshot\.limitation \|\| ''/);
});

test('workflow office maps agent states and station positions deterministically', () => {
  assert.equal(hashAgentId('worker-1'), hashAgentId('worker-1'));
  assert.notEqual(hashAgentId('worker-1'), hashAgentId('worker-2'));
  const ids = ['worker-c', 'worker-a', 'worker-b'];
  const first = assignStationSlots(ids, 6);
  const second = assignStationSlots([...ids].reverse(), 6);
  assert.deepEqual([...first], [...second]);
  assert.equal(new Set(first.values()).size, ids.length);
  assert.deepEqual(statusPresentation('running'), {
    label: 'Running',
    color: '#50f6d1',
    action: 'working',
  });
  assert.deepEqual(
    judgeReviewTargetFor([
      { x: 530, y: 370, status: 'running', stage: 'running' },
      { x: 350, y: 150, status: 'idle', stage: 'review' },
    ]),
    { x: 496, y: 348 },
  );
  assert.equal(agentRoutePointFor({ x: 210, y: 300 }, { x: 750, y: 900 }).direct, true);
  assert.deepEqual(agentRoutePointFor({ x: 280, y: 170 }, { x: 680, y: 170 }), {
    x: 680,
    y: 170,
    direct: true,
  });
  assert.equal(statusPresentation('unknown').label, 'Idle');
  assert.deepEqual(
    flowTimeline({
      route: 1,
      dispatch: 2,
      running: 3,
      review: -1,
      done: 4.9,
      failed: 99,
    }).map(({ label, count }) => [label, count]),
    [
      ['ROUTE', 1],
      ['DISPATCH', 2],
      ['RUNNING', 3],
      ['REVIEW', 0],
      ['DONE', 4],
    ],
  );
});

test('workflow office deterministically separates shared route and coordinator targets', () => {
  const records = [
    {
      agentId: 'specialist-b',
      role: 'specialist',
      target: agentPositionFor('specialist', 'dispatch', 0),
    },
    {
      agentId: 'aro',
      role: 'coordinator',
      target: agentPositionFor('coordinator', 'dispatch', 0),
    },
    {
      agentId: 'specialist-a',
      role: 'specialist',
      target: agentPositionFor('specialist', 'route', 0),
    },
    {
      agentId: 'coordinator-copy',
      role: 'coordinator',
      target: agentPositionFor('coordinator', 'route', 4),
    },
  ];
  const first = separateAgentTargets(records);
  const second = separateAgentTargets([...records].reverse());
  assert.deepEqual([...first], [...second]);
  assert.deepEqual(first.get('aro'), COORDINATOR_STAND_POSITION);
  const resolved = [...first.values()];
  for (let index = 0; index < resolved.length; index += 1) {
    for (let other = index + 1; other < resolved.length; other += 1) {
      assert.equal(agentTargetsCollide(resolved[index], resolved[other]), false);
    }
  }
  assert.notEqual(first.get('specialist-a').x, first.get('specialist-b').x);
  assert.notEqual(first.get('coordinator-copy').x, first.get('aro').x);
});

test('workflow office places bubbles away from agents and other bubbles', () => {
  const agentObstacle = {
    left: 300,
    top: 180,
    right: 390,
    bottom: 240,
  };
  const first = placeAgentChatBubble(
    { x: 345, bottom: 240 },
    210,
    50,
    [agentObstacle],
  );
  assert.equal(first.x, 345);
  assert.equal(first.bottom, 302);
  assert.ok(
    first.left >= agentObstacle.right
    || first.right <= agentObstacle.left
    || first.top >= agentObstacle.bottom
    || first.bottom <= agentObstacle.top,
  );
  const second = placeAgentChatBubble(
    { x: first.x, bottom: first.bottom },
    210,
    50,
    [],
    [first],
  );
  assert.equal(second.x, first.x);
  assert.equal(second.bottom, first.top - 12);
  assert.ok(
    second.left >= first.right
    || second.right <= first.left
    || second.top >= first.bottom
    || second.bottom <= first.top,
  );
  assert.equal(
    agentChatBubbleTailXFor(345, { left: 300, right: 510 }),
    345,
  );
  assert.equal(
    agentChatBubbleTailXFor(100, { left: 300, right: 510 }),
    308,
  );
  assert.equal(
    agentChatBubbleTailXFor(700, { left: 300, right: 510 }),
    502,
  );
});

test('workflow office uses the nearest clear blocker edge for bubble placement', () => {
  const tallObstacle = {
    left: 100,
    top: 100,
    right: 140,
    bottom: 300,
  };
  const placement = placeAgentChatBubble(
    { x: 220, bottom: 190 },
    210,
    50,
    [tallObstacle],
  );
  assert.equal(placement.left, tallObstacle.right + 12);
  assert.equal(placement.bottom, 190);
  assert.ok(Math.abs(placement.x - 220) < 40);
});

test('workflow office chat bubbles may cover labels when the sprite is clear', () => {
  const label = {
    left: 300,
    top: 160,
    right: 390,
    bottom: 210,
  };
  const spriteObstacle = agentSpriteObstacleFor({
    left: 300,
    top: 100,
    right: 390,
    bottom: 160,
  });
  const placement = placeAgentChatBubble(
    { x: 345, bottom: 210 },
    90,
    40,
    [spriteObstacle],
  );

  assert.equal(placement.bottom, 210);
  assert.ok(
    placement.left >= spriteObstacle.right
    || placement.right <= spriteObstacle.left
    || placement.top >= spriteObstacle.bottom
    || placement.bottom <= spriteObstacle.top,
  );
  assert.ok(
    placement.left < label.right
    && placement.right > label.left
    && placement.top < label.bottom
    && placement.bottom > label.top,
  );
});

test('workflow office separates simultaneous closely positioned bubbles deterministically', () => {
  const anchors = [
    { x: 480, bottom: 240 },
    { x: 486, bottom: 245 },
    { x: 474, bottom: 238 },
  ];
  const placeTogether = () => {
    const placements = [];
    for (const anchor of anchors) {
      const placement = placeAgentChatBubble(anchor, 200, 46, [], placements);
      assert.ok(placement);
      for (const other of placements) {
        assert.ok(
          placement.left >= other.right
          || placement.right <= other.left
          || placement.top >= other.bottom
          || placement.bottom <= other.top,
        );
      }
      placements.push(placement);
    }
    return placements;
  };
  const placements = placeTogether();
  assert.deepEqual(placements, placeTogether());
  assert.equal(placements[0].bottom, 240);
  assert.ok(placements[1].bottom <= placements[0].top - 12
    || placements[1].top >= placements[0].bottom + 12);
});

test('workflow office keeps activity rows flat, wide, and readable', () => {
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['Reviewing implementation'], 1),
    { width: 340, height: 18 },
  );
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['A'.repeat(48), 'B'.repeat(48)], 1),
    { width: 340, height: 36 },
  );
  assert.equal(
    agentChatBubbleDimensionsFor(['Inspect', 'Search', 'Read', 'Run'], 1).height,
    72,
  );
  assert.ok(agentChatBubbleDimensionsFor(['A'.repeat(48)], 1).width >= 300);
});

test('workflow office draws masked action-log rows without bubble tails', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const bubbleDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgentChatBubble('),
    officeSource.indexOf('  #drawCharacterSpriteOcclusion('),
  );

  assert.doesNotMatch(bubbleDrawing, /context\.strokeStyle|tailX/);
  assert.match(bubbleDrawing, /rgba\(4, 13, 20, 0\.94\)/);
  assert.match(bubbleDrawing, /rect\([\s\S]*?16 \* renderScale/);
  assert.match(bubbleDrawing, /color: '#ffffff'/);
  assert.match(bubbleDrawing, /ACTION_LABEL_DURATION_MS/);
  assert.doesNotMatch(bubbleDrawing, /this\.reducedMotion,\s*true/);
  assert.match(bubbleDrawing, /bold: true/);
  assert.match(bubbleDrawing, /shadowBlur = 6 \* renderScale/);
  assert.match(bubbleDrawing, /record\.actionLog/);
  assert.match(bubbleDrawing, /overheadAgentActionEntries/);
  assert.match(bubbleDrawing, /drawActivityIcon/);
  assert.match(bubbleDrawing, /rows\.forEach/);
  assert.match(bubbleDrawing, /row\.text/);
  assert.match(bubbleDrawing, /fitCanvasText/);
  assert.match(bubbleDrawing, /if \(row\.completed\)/);
  assert.match(bubbleDrawing, /bubbleX \+ width \/ 2 - 12/);
  assert.doesNotMatch(bubbleDrawing, /actionNameForEntry/);
  assert.doesNotMatch(bubbleDrawing, /bold:\s*index\s*===/);
  assert.doesNotMatch(bubbleDrawing, /color:\s*index\s*===/);
});

test('workflow office keeps bubble tail attachment inside a narrow bubble', () => {
  const tailX = agentChatBubbleTailXFor(
    100,
    { left: 300, right: 312 },
    1,
    6,
  );
  assert.equal(tailX, 306);
  assert.ok(tailX - 6 >= 300);
  assert.ok(tailX + 6 <= 312);
});

test('timeline strip is removed and office uses supplied agent events', async () => {
  const [officeSource, app] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
  ]);
  assert.doesNotMatch(officeSource, /EVENT-DRIVEN|counts\.idle|'EVENT'/);
  assert.doesNotMatch(officeSource, /#drawTimeline|FAILED \$\{|CANCELLED \$\{/);
  assert.doesNotMatch(
    officeSource,
    /record\.status === 'completed'\)[\s\S]*?context\.arc/,
  );
  assert.match(officeSource, /office-background\.png/);
  assert.doesNotMatch(officeSource, /#drawStandPulse/);
  assert.match(officeSource, /stageChangedAt/);
  assert.match(app, /office\.update\(allAgents, snapshot\.flow\)/);
});

test('workflow office places newly observed characters immediately without loading bubbles', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    officeSource,
    /x:\s*this\.reducedMotion\s*\?\s*target\.x\s*:\s*92/,
  );
  assert.match(
    officeSource,
    /x:\s*target\.x[\s\S]*y:\s*target\.y[\s\S]*routeVia:\s*\[\]/,
  );
  assert.match(officeSource, /chatAt:\s*0[\s\S]*chatText:\s*''/);
});

test('workflow office maps statuses to sprite frames and crops transparent margins', () => {
  assert.equal(ROBOT_FRAME_COUNT, 12);
  assert.equal(ROBOT_ROW_COUNT, 3);
  assert.equal(robotFrameFor('idle', false, 0), 0);
  assert.equal(robotFrameFor('idle', false, 180), 0);
  assert.equal(robotFrameFor('idle', false, 360), 0);
  assert.equal(robotFrameFor('thinking', false, 999), 4);
  assert.equal(robotFrameFor('running', false, 0), 2);
  assert.equal(robotFrameFor('running', false, 599), 2);
  assert.equal(robotFrameFor('running', false, 600), 3);
  assert.equal(robotFrameFor('running', false, 1199), 3);
  assert.equal(robotFrameFor('running', false, 1200), 2);
  assert.equal(robotFrameFor('running', false, 1200, false, 'coordinator'), 0);
  assert.equal(robotFrameFor('completed', false, 999), 7);
  assert.equal(robotFrameFor('failed', false, 999), 4);
  assert.equal(robotFrameFor('cancelled', false, 0), 5);
  assert.equal(robotFrameFor('cancelled', false, 424), 5);
  assert.equal(robotFrameFor('cancelled', false, 425), 6);
  assert.equal(robotFrameFor('running', true, 424), 5);
  assert.equal(robotFrameFor('running', true, 425), 6);
  assert.equal(robotFrameFor('idle', false, 999, true), 0);
  assert.equal(robotFrameFor('running', false, 999, true), 2);
  assert.equal(robotFrameFor('failed', false, 999, true), 4);
  assert.equal(robotFrameFor('cancelled', false, 999, true), 5);
  assert.equal(robotFrameFor('running', false, 0, false, 'coordinator', 'search'), 8);
  assert.equal(robotFrameFor('running', false, 0, false, 'judge', 'read'), 9);
  assert.equal(robotFrameFor('running', false, 0, false, 'specialist', 'edit'), 10);
  assert.equal(robotFrameFor('running', false, 0, false, 'specialist', 'terminal'), 11);
  assert.equal(actionFrameForKind('search'), 8);
  assert.equal(actionFrameForKind('read'), 9);
  assert.equal(actionFrameForKind('edit'), 10);
  assert.equal(actionFrameForKind('terminal'), 11);
  assert.equal(actionFrameForKind('attention'), 4);
  assert.equal(robotFrameFor('idle', false, 0, false, 'specialist', 'terminal'), 0);
  assert.equal(robotFrameFor('completed', false, 0, false, 'specialist', 'search'), 7);
  assert.equal(robotFrameFor('failed', false, 0, false, 'specialist', 'edit'), 4);
  assert.equal(robotFrameFor('cancelled', false, 0, false, 'specialist', 'read'), 5);
  assert.equal(actionFrameForKind('unknown'), null);
  assert.equal(robotFrameFor('running', true, 0, false, 'specialist', 'terminal'), 5);

  const data = new Uint8ClampedArray(16 * 4 * 4);
  for (const [x, y] of [[2, 1], [3, 2], [10, 1], [12, 3]]) {
    data[(y * 16 + x) * 4 + 3] = 255;
  }
  assert.deepEqual(visibleSpriteBounds({ data, width: 16, height: 4 }, 2), [
    { x: 2, y: 1, width: 2, height: 2 },
    { x: 2, y: 1, width: 3, height: 3 },
  ]);
});

test('workflow office selects role rows and alpha-crops each sprite cell', () => {
  assert.equal(robotRoleRowFor('coordinator'), 0);
  assert.equal(robotRoleRowFor('judge'), 1);
  assert.equal(robotRoleRowFor('specialist'), 2);
  assert.equal(robotRoleRowFor('unknown'), 2);
  assert.equal(robotRoleScaleFor('unknown'), robotRoleScaleFor('specialist'));
  assert.equal(robotRoleScaleFor('coordinator'), robotRoleScaleFor('specialist'));

  const width = 17;
  const height = 8;
  const data = new Uint8ClampedArray(width * height * 4);
  const expected = [
    [0, 0],
    [9, 0],
    [0, 3],
    [9, 3],
    [0, 5],
    [9, 5],
  ];
  for (const [x, y] of expected) {
    data[(y * width + x) * 4 + 3] = 32;
  }
  data[(1 * width + 16) * 4 + 3] = 15;

  assert.deepEqual(visibleSpriteBounds({ data, width, height }, 2, 3), [
    { x: 0, y: 0, width: 1, height: 1 },
    { x: 1, y: 0, width: 1, height: 1 },
    { x: 0, y: 1, width: 1, height: 1 },
    { x: 1, y: 1, width: 1, height: 1 },
    { x: 0, y: 0, width: 1, height: 1 },
    { x: 1, y: 0, width: 1, height: 1 },
  ]);
});

test('workflow office keeps every role at one fixed character scale', () => {
  assert.equal(perspectiveScaleForY(-100, 'specialist'), 1);
  assert.equal(perspectiveScaleForY(100, 'specialist'), 1);
  assert.equal(perspectiveScaleForY(533, 'specialist'), 1);
  assert.equal(perspectiveScaleForY(853, 'specialist'), 1);
  assert.equal(perspectiveScaleForY(1100, 'specialist'), 1);
  assert.equal(perspectiveScaleForY(180, 'specialist'), perspectiveScaleForY(340, 'specialist'));
  assert.equal(perspectiveScaleForY(280, 'coordinator'), 1);
  assert.equal(perspectiveScaleForY(100, 'coordinator'), 1);
  assert.equal(perspectiveScaleForY(800, 'coordinator'), 1);
  assert.equal(robotRoleScaleFor('coordinator'), 1);
  assert.equal(
    perspectiveScaleForY(100, 'unknown'),
    perspectiveScaleForY(100, 'specialist'),
  );
  assert.ok(labelScaleForAgent('specialist', 100) >= 0.92);
  assert.ok(labelScaleForAgent('specialist', 448) <= 1.05);
});

test('workflow office mirrors movement deterministically and persists idle facing', () => {
  assert.equal(facingDirectionFor(200, 400, -1), 1);
  assert.equal(facingDirectionFor(400, 200, 1), -1);
  assert.equal(facingDirectionFor(300, 300.25, -1), -1);
  assert.equal(facingDirectionFor(300, 300, 1), 1);
});

test('workflow office uses identical uniform body scaling for Aro and specialists', () => {
  for (const source of [
    { x: 61, y: 43, width: 22, height: 51 },
    { x: 58, y: 37, width: 28, height: 64 },
  ]) {
    const frame = { x: 4, y: 3, width: 136, height: 244 };
    const destination = spriteBodyDestinationFor(
      frame,
      source,
      512,
      450,
    );
    assert.ok(
      Math.abs(
        destination.body.width / source.width
        - destination.body.height / source.height
      ) < 1e-12,
      'body x and y scale must remain uniform',
    );
    assert.equal(destination.body.left + destination.body.width / 2, 512);
    assert.equal(destination.body.top + destination.body.height, 450);
    assert.ok(Math.abs(destination.body.width / source.width - 92 / 220) < 1e-12);
    assert.ok(Math.abs(destination.body.height / source.height - 92 / 220) < 1e-12);
  }
  assert.equal(robotRoleScaleFor('coordinator'), robotRoleScaleFor('specialist'));
  assert.deepEqual(
    characterRenderAnchorFor('coordinator', 512, 450),
    characterRenderAnchorFor('specialist', 512, 450),
  );
});

test('workflow office depth-sorts agents and keeps hit areas tied to rendered scale', () => {
  const records = [
    { y: 390, agent: { agentId: 'front' } },
    { y: 110, agent: { agentId: 'rear' } },
    { y: 275, agent: { agentId: 'middle' } },
  ];
  assert.deepEqual(
    depthSortedAgents(records).map(({ agent }) => agent.agentId),
    ['rear', 'middle', 'front'],
  );
  assert.deepEqual(records.map(({ agent }) => agent.agentId), ['front', 'rear', 'middle']);

  const front = agentHitAreaFor(320, 400, 'specialist');
  const rear = agentHitAreaFor(320, 120, 'specialist');
  assert.equal(front.width, rear.width);
  assert.equal(front.height, rear.height);
  assert.equal(front.x, 320 - front.width / 2);
  assert.equal(front.y + front.height, 400 + 50 * labelScaleForAgent('specialist', 400));
});

test('workflow office keeps character labels and hit areas independent of depth bands', () => {
  assert.equal(depthBandForY(110), 'rear');
  assert.equal(depthBandForY(800), 'front');
  assert.equal(depthBandForY(500), 'middle');
  assert.equal(robotFrameFor('running', false, 0, true), 2);
  assert.equal(robotFrameFor('running', false, 5000, true), 2);

  assert.deepEqual(depthSortedAgents([
    { y: 300, agent: { agentId: 'first' } },
    { y: 300, agent: { agentId: 'second' } },
  ]).map(({ agent }) => agent.agentId), ['first', 'second']);
  const hit = agentHitAreaFor(320, 300, 'specialist');
  assert.equal(hit.left, undefined);
  assert.equal(hit.x + hit.width / 2, 320);
});

function pointInPolygon([x, y], polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const [x1, y1] = polygon[index];
    const [x2, y2] = polygon[previous];
    if (
      y1 > y !== y2 > y
      && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function orientation([ax, ay], [bx, by], [cx, cy]) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsCross(a, b, c, d) {
  const abC = orientation(a, b, c);
  const abD = orientation(a, b, d);
  const cdA = orientation(c, d, a);
  const cdB = orientation(c, d, b);
  return abC * abD < 0 && cdA * cdB < 0;
}

function routeCrossesRoom(route, room) {
  for (const point of route) {
    if (pointInPolygon(point, room)) return true;
  }
  for (let index = 1; index < route.length; index += 1) {
    for (let edge = 0; edge < room.length; edge += 1) {
      if (
        segmentsCross(
          route[index - 1],
          route[index],
          room[edge],
          room[(edge + 1) % room.length],
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

function segmentIntersectsRect([ax, ay], [bx, by], rect) {
  const rectPoints = [
    [rect.left, rect.top],
    [rect.right, rect.top],
    [rect.right, rect.bottom],
    [rect.left, rect.bottom],
  ];
  if (
    ax >= rect.left && ax <= rect.right && ay >= rect.top && ay <= rect.bottom
  ) {
    return true;
  }
  if (
    bx >= rect.left && bx <= rect.right && by >= rect.top && by <= rect.bottom
  ) {
    return true;
  }
  return rectPoints.some(
    (point, index) =>
      segmentsCross([ax, ay], [bx, by], point, rectPoints[(index + 1) % rectPoints.length]),
  );
}

test('workflow office validates the exact 1024x1024 1:1 generated background', async () => {
  const [officeSource, monitorSource, styles, index, background] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/monitor.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office-background.png', import.meta.url),
    ),
  ]);
  assert.match(officeSource, /context\.drawImage\(this\.backgroundImage, 0, 0, OFFICE_WIDTH, OFFICE_HEIGHT\)/);
  assert.match(officeSource, /\/office-background\.png/);
  assert.match(officeSource, /\/robot-sprites\.png/);
  assert.doesNotMatch(
    officeSource.slice(
      officeSource.indexOf('#drawScene(now)'),
      officeSource.indexOf('#drawActivityInteractions(now)'),
    ),
    /#drawHologramTable/,
  );
  assert.match(monitorSource, /\['office-background\.png', 'office-background\.png'\]/);
  assert.match(styles, /aspect-ratio:\s*1\s*\/\s*1/);
  assert.match(index, /width="1024"/);
  assert.match(index, /height="1024"/);
  assert.equal(background.readUInt32BE(16), 1024, 'background width');
  assert.equal(background.readUInt32BE(20), 1024, 'background height');
  assert.equal(background.readUInt32BE(16), background.readUInt32BE(20));
  assert.deepEqual([...background.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(OFFICE_WIDTH, 1024);
  assert.equal(OFFICE_HEIGHT, 1024);
  assert.equal(OFFICE_WIDTH / OFFICE_HEIGHT, 1);
  assert.equal(OFFICE_OBJECT_BOUNDS.length, 0, 'floor logos must not obstruct routes');
});

test('workflow office renders the integrated background without logo overlay requests', async () => {
  const background = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office-background.png', import.meta.url),
  );
  const source = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  assert.equal(
    createHash('sha256').update(background).digest('hex'),
    'b854fe3a480be7196e2fce3b1ec9fa6d3b61ae9cd35bf48f8ffdeB91a1eb125a'.toLowerCase(),
  );
  assert.doesNotMatch(source, /domainLogoImages|#drawDomainLogos|#loadDomainLogos|domain-logo/i);
  assert.doesNotMatch(source, /hologram-table|#drawGlassRoom|#drawRouting|office-occlusion/i);
  assert.match(source, /record\.facingDirection = facingDirectionFor/);
  assert.match(source, /context\.scale\(facing, 1\)/);
  const labelDrawing = source.slice(
    source.indexOf('  #drawAgentLabel('),
    source.indexOf('  #drawAgentChatBubbleFor('),
  );
  assert.doesNotMatch(labelDrawing, /context\.(?:scale|translate)\(/);
});

test('workflow office keeps every domain at an unobstructed marked or open spot', () => {
  for (const point of DOMAIN_WORK_SPOTS) {
    assert.equal(stationSafePosition(point), true, `${point.domain} work point must be safe`);
    assert.equal(
      agentPositionFor('specialist', 'running', 0, 'running', 'edit', point.domain).hasLogo,
      undefined,
    );
  }
  assert.equal(OFFICE_OBJECT_BOUNDS.length, 0);
  assert.equal(DOMAIN_WORK_SPOTS.filter(({ hasLogo }) => hasLogo).length, 6);
  assert.equal(DOMAIN_WORK_SPOTS.filter(({ hasLogo }) => !hasLogo).length, 4);
});

test('robot sprite sheet is a 12-frame RGBA grid with alpha in every role action', async () => {
  const image = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/robot-sprites.png', import.meta.url),
  );
  const { width, height, pixels } = readPngRgba(image);
  assert.equal(width, 1728);
  assert.equal(height, 768);
  assert.equal(width / ROBOT_FRAME_COUNT, 144);
  assert.equal(height / ROBOT_ROW_COUNT, 256);

  const actionCells = [];
  const roleRatios = Array.from({ length: ROBOT_ROW_COUNT }, () => []);
  const visibleFrames = visibleSpriteBounds(
    { data: pixels, width, height },
    ROBOT_FRAME_COUNT,
    ROBOT_ROW_COUNT,
  );
  for (let row = 0; row < ROBOT_ROW_COUNT; row += 1) {
    for (let frame = 0; frame < ROBOT_FRAME_COUNT; frame += 1) {
      let opaque = 0;
      let transparent = 0;
      const alpha = [];
      for (let y = row * 256; y < (row + 1) * 256; y += 1) {
        for (let x = frame * 144; x < (frame + 1) * 144; x += 1) {
          const value = pixels[(y * width + x) * 4 + 3];
          alpha.push(value);
          if (value > 8) opaque += 1;
          if (value < 8) transparent += 1;
        }
      }
      assert.ok(opaque > 0, `row ${row} frame ${frame} has no visible pixels`);
      assert.ok(transparent > 0, `row ${row} frame ${frame} has no alpha`);
      const source = visibleFrames[row * ROBOT_FRAME_COUNT + frame];
      assert.ok(source, `row ${row} frame ${frame} has no visible bounds`);
      assert.ok(source.x > 0, `row ${row} frame ${frame} touches the left cell edge`);
      assert.ok(source.y > 0, `row ${row} frame ${frame} touches the top cell edge`);
      assert.ok(
        source.x + source.width < 144,
        `row ${row} frame ${frame} touches the right cell edge`,
      );
      assert.ok(
        source.y + source.height < 256,
        `row ${row} frame ${frame} touches the bottom cell edge`,
      );
      roleRatios[row].push(source.width / source.height);
      const destination = spriteDestinationFor(source, 700, 1000, 92);
      assert.ok(destination);
      assert.ok(
        Math.abs(destination.width / destination.height - source.width / source.height) < 1e-10,
        `row ${row} frame ${frame} changes its visible aspect ratio`,
      );
      const fixedCellDestination = spriteDestinationFor(source, 700, 1000, 92, 144, 256);
      assert.ok(
        Math.abs(fixedCellDestination.width / source.width - 92 / 256) < 1e-10,
        `row ${row} frame ${frame} does not use the fixed character cell scale on width`,
      );
      assert.ok(
        Math.abs(fixedCellDestination.height / source.height - 92 / 256) < 1e-10,
        `row ${row} frame ${frame} does not use the fixed character cell scale on height`,
      );
      if (frame >= 8) actionCells.push(Buffer.from(alpha));
    }
  }
  const bodyFrames = robotBodySpriteBounds(
    { data: pixels, width, height },
    ROBOT_FRAME_COUNT,
    ROBOT_ROW_COUNT,
  );
  const bodyRatios = [];
  for (const [index, body] of bodyFrames.entries()) {
    assert.ok(body, `row ${Math.floor(index / ROBOT_FRAME_COUNT)} frame ${index % ROBOT_FRAME_COUNT} has no body`);
    const frame = visibleFrames[index];
    const destination = spriteBodyDestinationFor(frame, body, 700, 1000);
    assert.ok(destination);
    assert.ok(
      Math.abs(
        destination.body.width / destination.body.height
        - body.width / body.height
      ) < 1e-10,
      `frame ${index} changes the body aspect ratio`,
    );
    assert.ok(destination.body.width >= 31, `frame ${index} renders a pinched body`);
    assert.ok(destination.body.height >= 90, `frame ${index} body is unexpectedly short`);
    assert.equal(destination.body.top + destination.body.height, 1000, 'feet must stay anchored');
    assert.equal(destination.body.left + destination.body.width / 2, 700, 'body must stay centered');
    bodyRatios.push(destination.body.width / destination.body.height);
  }
  assert.ok(Math.max(...bodyRatios) - Math.min(...bodyRatios) <= 0.2);
  const detachedEffectFrames = bodyFrames.filter((body, index) => {
    if (index % ROBOT_FRAME_COUNT < 8) return false;
    const visible = visibleFrames[index];
    return visible.width > body.width || visible.height > body.height;
  });
  assert.ok(detachedEffectFrames.length >= 7, 'detached action effects must not define body bounds');
  for (let row = 0; row < ROBOT_ROW_COUNT; row += 1) {
    const offset = row * 4;
    for (let frame = 0; frame < 3; frame += 1) {
      assert.equal(actionCells[offset + frame].equals(actionCells[offset + frame + 1]), false);
    }
  }
  for (const frame of visibleFrames.slice(8, 12)) {
    assert.ok(frame.height > frame.width, 'action frame must preserve the upright robot silhouette');
  }
  for (const [row, ratios] of roleRatios.entries()) {
    assert.ok(
      Math.max(...ratios) - Math.min(...ratios) <= 0.14,
      `row ${row} frame ratios are not role-consistent: ${ratios.join(', ')}`,
    );
  }
});

test('workflow office secures floor-pad geometry and domain placement', () => {
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY.floor), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_PAD_GEOMETRY), true);
  assert.equal(Object.hasOwn(REVIEW_ROOM_GEOMETRY, 'table'), false);
  assert.deepEqual(REVIEW_ROOM_GEOMETRY.floor, [
    [92, 160],
    [360, 40],
    [664, 40],
    [932, 160],
    [932, 860],
    [780, 990],
    [244, 990],
    [92, 860],
  ]);
  assert.deepEqual(REVIEW_ROOM_GEOMETRY.entry, [900, 800, 840, 870]);
  assert.equal(REVIEW_ROOM_PAD_GEOMETRY.length, 6);
  for (const point of REVIEW_ROOM_PAD_GEOMETRY) {
    assert.equal(
      pointInPolygon(point, REVIEW_ROOM_GEOMETRY.floor),
      true,
      `work pad must remain on the chamber perimeter: ${JSON.stringify(point)}`,
    );
  }
  for (const [x, y] of REVIEW_ROOM_GEOMETRY.floor) {
    assert.ok(x >= 0 && x <= OFFICE_WIDTH && y >= 0 && y <= OFFICE_HEIGHT);
  }
  assert.ok(
    REVIEW_ROOM_GEOMETRY.floor[1][1] - REVIEW_ROOM_GEOMETRY.wallHeight >= 0,
    'the glass wall must remain within the square map',
  );
  assert.equal(OFFICE_STATION_GEOMETRY.length, 6);
  for (const point of OFFICE_STATION_GEOMETRY) {
    assert.equal(
      pointInPolygon(point, REVIEW_ROOM_GEOMETRY.floor),
      true,
      `station must remain inside the larger room: ${JSON.stringify(point)}`,
    );
  }
  for (const [x, y] of OFFICE_STATION_GEOMETRY) {
    for (const point of [[x - 49, y - 19], [x + 49, y + 40]]) {
      assert.equal(
        pointInPolygon(point, REVIEW_ROOM_GEOMETRY.floor),
        true,
        `station area must remain inside the chamber: ${JSON.stringify(point)}`,
      );
    }
  }
  assert.deepEqual(DOMAIN_PAD_CENTERS, [
    [324, 250],
    [700, 250],
    [868, 456],
    [156, 456],
    [322, 698],
    [702, 698],
  ]);
});

test('workflow office places specialists inside and judges outside their domain areas', () => {
  const roleTargets = [
    agentPositionFor('coordinator', 'route', 0),
    agentPositionFor('judge', 'review', 0),
    agentPositionFor('judge', 'running', 1),
  ];
  assert.equal(OFFICE_OBJECT_BOUNDS.length, 0);
  for (const target of roleTargets) assert.equal(stationSafePosition(target), true);
  assert.deepEqual(agentPositionFor('coordinator', 'route', 0), { x: 512, y: 450, slot: 0 });
  assert.deepEqual(agentPositionFor('coordinator', 'dispatch', 0), { x: 512, y: 450, slot: 0 });
  assert.deepEqual(agentPositionFor('coordinator', 'dispatch', 0, 'idle'), { x: 512, y: 450, slot: 0 });
  for (const domain of AGENT_DOMAINS) {
    const center = domainWorkPointFor(domain);
    const specialist = agentPositionFor('specialist', 'running', 4, 'running', 'edit', domain);
    const judge = agentPositionFor('judge', 'review', 4, 'running', 'read', domain);
    assert.equal(specialist.domain, domain);
    assert.equal(judge.domain, domain);
    assert.ok(
      Math.hypot(specialist.x - center.x, specialist.y - center.y) < DOMAIN_AREA_RADIUS,
      `specialist must be inside the ${domain} domain area`,
    );
    assert.ok(
      Math.hypot(judge.x - center.x, judge.y - center.y) > DOMAIN_AREA_RADIUS,
      `judge must be outside the ${domain} domain area`,
    );
    assert.deepEqual(
      agentPositionFor('judge', 'review', 4, 'running', 'read', domain),
      judge,
      `judge review point must be deterministic for ${domain}`,
    );
  }
  assert.deepEqual(
    agentPositionFor('coordinator', 'done', 0, 'completed'),
    { x: 512, y: 450, slot: 0 },
  );
  assert.equal(agentPositionFor('specialist', 'running', 1, 'failed').domain, 'General');
  for (const domain of AGENT_DOMAINS) {
    const target = agentPositionFor('specialist', 'running', 4, 'idle', 'read', domain);
    assert.equal(target.domain, domain);
    assert.ok(Math.hypot(
      target.x - domainWorkPointFor(domain).x,
      target.y - domainWorkPointFor(domain).y,
    ) < DOMAIN_AREA_RADIUS);
  }
});

test('dispatch movement visits Aro, waits briefly, and returns once to its domain', () => {
  const agent = { stage: 'route', status: 'running' };
  const home = { x: 700, y: 350 };
  const movement = createAgentMovementState(agent, home, home, 100);
  transitionAgentMovement(movement, { stage: 'dispatch', status: 'running' }, home, 100);

  assert.equal(movement.phase, 'dispatch-outbound');
  assert.deepEqual(
    { x: movement.target.x, y: movement.target.y },
    { x: DISPATCH_INTERACTION_POINT.x, y: DISPATCH_INTERACTION_POINT.y },
  );
  assert.deepEqual(
    movement.queue.map(({ phase }) => phase),
    ['dispatch-attention', 'dispatch-return', 'domain'],
  );

  advanceAgentMovement(movement, 10_000, 10_000);
  assert.equal(movement.phase, 'dispatch-attention');
  assert.equal(movement.x, DISPATCH_INTERACTION_POINT.x);
  assert.equal(movement.y, DISPATCH_INTERACTION_POINT.y);
  assert.equal(movementPoseFor(movement), 'attention');

  transitionAgentMovement(movement, { stage: 'dispatch', status: 'running' }, home, 10_001);
  assert.equal(movement.phase, 'dispatch-attention');
  assert.equal(movement.queue[0].phase, 'dispatch-return', 'same-stage reports must not retrigger');

  advanceAgentMovement(movement, 10_000 + DISPATCH_VISIT_DURATION_MS + 1, 0);
  assert.equal(movement.phase, 'dispatch-return');
  advanceAgentMovement(movement, 20_000, 10_000);
  assert.equal(movement.phase, 'domain');
  assert.deepEqual(
    { x: movement.x, y: movement.y },
    home,
  );
  assert.deepEqual(movement.queue, []);
});

test('failed movement uses the nearest peripheral diagnostic point and stays inspecting', () => {
  const origin = { x: 82, y: 810 };
  const home = { x: 324, y: 350 };
  const nearest = nearestDiagnosticPointFor(origin);
  assert.equal(nearest.id, 'south-west-server');
  assert.ok(PERIPHERAL_DIAGNOSTIC_POINTS.includes(nearest));

  const movement = createAgentMovementState(
    { stage: 'running', status: 'running' },
    home,
    origin,
    0,
  );
  transitionAgentMovement(movement, { stage: 'review', status: 'failed' }, home, 10);
  assert.equal(movement.phase, 'diagnostic-outbound');
  assert.equal(movement.target.x, nearest.x);
  assert.equal(movement.target.y, nearest.y);
  assert.equal(movementPoseFor(movement), 'read');

  advanceAgentMovement(movement, 10_000, 10_000);
  assert.equal(movement.phase, 'diagnostic');
  assert.equal(movement.x, nearest.x);
  assert.equal(movement.y, nearest.y);
  assert.equal(movementPoseFor(movement), 'read');
  assert.equal(actionFrameForKind(movementPoseFor(movement)), 9);

  transitionAgentMovement(movement, { stage: 'review', status: 'failed' }, home, 10_001);
  assert.equal(movement.phase, 'diagnostic');
  assert.deepEqual(movement.queue, []);
});

test('workflow office uses six open-zone anchors and activity-specific landing points', async () => {
  for (const area of Object.values(AGENT_WORK_AREAS)) {
    assert.equal(area.width, area.height, 'agent spaces must retain a 1:1 aspect ratio');
  }
  assert.equal(activityKindForAgent({
    activityHistory: [{ kind: 'read', text: 'Read office.js' }, { kind: 'search', text: 'Search' }],
  }), 'search');
  assert.equal(activityKindForAgent({
    task: 'Run the validation suite',
  }), 'terminal');

  assert.deepEqual(DOMAIN_PAD_NAMES, [
    'Code', 'Research', 'Architecture', 'Infrastructure', 'Security', 'Business',
  ]);
  assert.deepEqual(DOMAIN_OPEN_SPOT_NAMES, ['General', 'Data', 'AI', 'Content']);
  assert.equal(DOMAIN_PAD_LAYOUTS.length, 6);
  assert.equal(DOMAIN_OPEN_WORK_SPOTS.length, 4);
  assert.equal(DOMAIN_WORK_SPOTS.length, 10);
  assert.deepEqual(DOMAIN_WORK_SPOTS.map(({ domain }) => domain), AGENT_DOMAINS);
  assert.equal(DOMAIN_WORK_SPOTS.filter(({ hasLogo }) => hasLogo).length, 6);
  assert.equal(DOMAIN_WORK_SPOTS.filter(({ hasLogo }) => !hasLogo).length, 4);
  for (const [index, layout] of DOMAIN_PAD_LAYOUTS.entries()) {
    assert.deepEqual([layout.center.x, layout.center.y], DOMAIN_PAD_CENTERS[index]);
    assert.notEqual(domainWorkPointFor(layout.domain), null);
  }
  assert.equal(OFFICE_STATION_GEOMETRY.length, 6);
  assert.deepEqual(OFFICE_STATION_GEOMETRY, [
    [324, 250],
    [700, 250],
    [868, 456],
    [156, 456],
    [322, 698],
    [702, 698],
  ]);

  for (let slot = 0; slot < OFFICE_STATION_GEOMETRY.length; slot += 1) {
    for (const kind of ['search', 'read', 'edit', 'terminal']) {
      const point = agentPositionFor('specialist', 'running', slot, 'running', kind);
      assert.equal(
        stationSafePosition(point),
        true,
        `${kind} at station ${slot + 1} is unsafe`,
      );
    }
  }

  for (const target of DOMAIN_WORK_SPOTS) {
    const route = agentRouteFor(COORDINATOR_STAND_POSITION, target);
    assert.deepEqual(route, [], 'central staging must connect directly to every zone');
    assert.deepEqual(agentRoutePointFor(COORDINATOR_STAND_POSITION, target), {
      x: target.x,
      y: target.y,
      direct: true,
    });
    const directSegment = [
      [COORDINATOR_STAND_POSITION.x, COORDINATOR_STAND_POSITION.y],
      [target.x, target.y],
    ];
    for (const obstacle of OFFICE_OBJECT_BOUNDS) {
      assert.equal(segmentIntersectsRect(...directSegment, obstacle.bounds), false);
    }
  }

  const [officeSource, index] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
      'utf8',
    ),
  ]);
  assert.match(officeSource, /#drawActivityInteractions/);
  assert.match(officeSource, /office-background\.png/);
  assert.doesNotMatch(officeSource, /#drawStandingDesk|#drawChair/);
  assert.doesNotMatch(officeSource, /hologram-table|drawHologramTable|occlusionMask|domain-logo/i);
  assert.doesNotMatch(index, /office-agent-controls|office-agent-button/);
});

test('workflow office pins coordinator Aro to a visible open landing for every status and stage', () => {
  assert.equal(Object.isFrozen(COORDINATOR_STAND_POSITION), true);
  assert.deepEqual(COORDINATOR_STAND_POSITION, { x: 512, y: 450, slot: 0 });

  for (const stage of ['route', 'dispatch', 'running', 'review', 'done']) {
    for (const status of ['running', 'idle', 'completed', 'failed', 'cancelled']) {
      for (const slot of [0, 1, 7, 11]) {
        assert.deepEqual(agentPositionFor('coordinator', stage, slot, status), {
          x: 512,
          y: 450,
          slot,
        });
      }
    }
  }
});

test('workflow office renders no coordinator stand pulse or rotating ground particles', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const sceneDrawing = officeSource.slice(
    officeSource.indexOf('  #drawScene('),
    officeSource.indexOf('  #drawActivityInteractions('),
  );
  const coordinatorDrawing = officeSource.slice(
    officeSource.indexOf('  #drawCoordinatorHologram('),
    officeSource.indexOf('  #drawAgentChatBubble('),
  );

  assert.doesNotMatch(officeSource, /#drawStandPulse/);
  assert.doesNotMatch(sceneDrawing, /Math\.cos|Math\.sin|context\.ellipse/);
  assert.match(coordinatorDrawing, /this\.reducedMotion \? 0/);
  assert.doesNotMatch(coordinatorDrawing, /context\.ellipse|context\.arc|Math\.cos/);
  assert.doesNotMatch(
    officeSource,
    /#drawGlassRoom|#drawRouting|#drawWorkPad|#drawReviewConsole|#drawServerBank|hologram-table/i,
  );
});

test('workflow office draws Aro particles and scan line without a projection field', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const coordinatorDrawing = officeSource.slice(
    officeSource.indexOf('  #drawCoordinatorHologram('),
    officeSource.indexOf('  #drawAgentChatBubble('),
  );

  assert.doesNotMatch(coordinatorDrawing, /createRadialGradient/);
  assert.doesNotMatch(coordinatorDrawing, /createLinearGradient/);
  assert.doesNotMatch(coordinatorDrawing, /fillRect/);
  assert.doesNotMatch(coordinatorDrawing, /polygon\(/);
  assert.doesNotMatch(coordinatorDrawing, /context\.ellipse/);
  assert.doesNotMatch(coordinatorDrawing, /context\.arc/);
  assert.doesNotMatch(coordinatorDrawing, /Math\.cos/);
  assert.match(coordinatorDrawing, /for \(const \[index, \[offsetX, offsetY\]\]/);
  assert.match(coordinatorDrawing, /rect\(\s*context/);
  assert.match(coordinatorDrawing, /now \/ 5/);
  assert.match(coordinatorDrawing, /spriteBounds\.left \+ inset/);
  assert.match(coordinatorDrawing, /spriteBounds\.right - inset/);
  assert.match(
    officeSource.slice(
      officeSource.indexOf('  #drawRobotSprite('),
      officeSource.indexOf('  #loadBackground()'),
    ),
    /shadowColor = coordinator \? '#65fff0'/,
  );
});

test('workflow office suppresses coordinator ground effects but preserves specialist effects', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const agentDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgent('),
    officeSource.indexOf('  #drawCoordinatorHologram('),
  );

  assert.match(agentDrawing, /if \(selected && !coordinator\)/);
  assert.match(
    agentDrawing,
    /if \(selected && !coordinator\)[\s\S]*?context\.setLineDash\(\[4, 5\]\)/,
  );
  assert.match(
    agentDrawing,
    /if \(!coordinator && !this\.reducedMotion && record\.stageChangedAt\)/,
  );
  assert.doesNotMatch(
    agentDrawing.slice(agentDrawing.indexOf('if (selected'), agentDrawing.indexOf('if (!coordinator')),
    /Math\.cos|Math\.sin/,
  );
  assert.match(agentDrawing, /if \(coordinator && spriteBounds\)/);
});

test('workflow office uses scaled hit areas for click selection', () => {
  const originalWindow = globalThis.window;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  let clickHandler;
  let selected = '';
  const context = {
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    setTransform() {},
    fillRect() {},
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    roundRect() {},
    ellipse() {},
    arc() {},
    fill() {},
    stroke() {},
    fillText() {},
    setLineDash() {},
    translate() {},
    scale() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 1024 }),
    addEventListener(type, handler) {
      if (type === 'click') clickHandler = handler;
    },
  };

  globalThis.window = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  globalThis.ResizeObserver = class {
    observe() {}
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    const office = new WorkflowOffice(canvas, {
      onSelect(agentId) {
        selected = agentId;
      },
    });
    office.update([
      {
        agentId: 'worker-front',
        name: 'Worker Front',
        task: 'Render perspective',
        role: 'specialist',
        stage: 'running',
        status: 'running',
      },
    ]);
    const record = office.agents.get('worker-front');
    const expected = agentHitAreaFor(record.x, record.y, record.agent.role);
    assert.deepEqual(office.hitAreas, [{ id: 'worker-front', ...expected }]);

    clickHandler({
      clientX: expected.x + expected.width / 2,
      clientY: expected.y + expected.height / 2,
    });
    assert.equal(selected, 'worker-front');
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalResizeObserver === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = originalResizeObserver;
    if (originalRequestAnimationFrame === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    if (originalCancelAnimationFrame === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  }
});

test('workflow office renders one large room with agents inside', () => {
  const originalWindow = globalThis.window;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  const fills = [];
  const strokes = [];
  const labels = [];
  const images = [];
  let currentPath = [];
  let saveDepth = 0;

  const context = {
    fillStyle: '',
    strokeStyle: '',
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    setTransform() {},
    fillRect() {},
    save() {
      saveDepth += 1;
    },
    restore() {
      saveDepth -= 1;
    },
    beginPath() {
      currentPath = [];
    },
    moveTo(x, y) {
      currentPath.push([x, y]);
    },
    lineTo(x, y) {
      currentPath.push([x, y]);
    },
    closePath() {},
    roundRect() {},
    arc() {},
    fill() {
      fills.push({ points: [...currentPath], color: this.fillStyle });
    },
    stroke() {
      strokes.push({ points: [...currentPath], color: this.strokeStyle });
    },
    fillText(value) {
      labels.push(value);
    },
    drawImage(image, x, y, width, height) {
      images.push({ image, x, y, width, height });
    },
    setLineDash() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 1024 }),
    addEventListener() {},
  };

  globalThis.window = {
    devicePixelRatio: 2,
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  globalThis.ResizeObserver = class {
    observe() {}
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    const office = new WorkflowOffice(canvas);
    const generatedBackground = { asset: 'office-background.png' };
    office.backgroundImage = generatedBackground;
    fills.length = 0;
    strokes.length = 0;
    labels.length = 0;
    office.draw(0);

    const routes = strokes.filter(({ color }) => color === '#123f4a');

    assert.deepEqual(images, [{
      image: generatedBackground,
      x: 0,
      y: 0,
      width: 1024,
      height: 1024,
    }], 'the generated room asset must be the actual canvas background layer');
    assert.equal(fills.some(({ color }) => color === '#66727b'), false);
    assert.equal(labels.includes('DOCS'), false);
    assert.equal(labels.includes('CHECKS'), false);
    assert.equal(labels.includes('CODE'), false);
    for (const clutter of [
      'SECURE REVIEW',
      'SECURE COLLABORATION',
      'COORDINATION CHAMBER',
      'COORD',
      'OPS',
      'SYNC',
      'ENTRY',
    ]) {
      assert.equal(labels.includes(clutter), false, `unexpected room label: ${clutter}`);
    }
    assert.equal(saveDepth, 0);
    assert.equal(office.agents.size, 0, 'the room must not create fake agents');
    assert.equal(routes.length, 0, 'the room should not show separate perimeter routing squares');
    assert.equal(AGENT_WORK_AREAS.judge.width, AGENT_WORK_AREAS.judge.height);
    assert.equal(AGENT_WORK_AREAS.specialist.width, AGENT_WORK_AREAS.specialist.height);
    assert.ok(AGENT_WORK_AREAS.judge.left + AGENT_WORK_AREAS.judge.width < 512);
    assert.ok(AGENT_WORK_AREAS.specialist.left > 512);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalResizeObserver === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = originalResizeObserver;
    if (originalRequestAnimationFrame === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    if (originalCancelAnimationFrame === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  }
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
  const properties =
    declaration.canvases[0].actions.find(
      (action) => action.name === 'update_agent_status',
    ).inputSchema.properties;
  assert.deepEqual(properties.role.enum, ['coordinator', 'judge', 'specialist']);
  assert.deepEqual(properties.stage.enum, [
    'route',
    'dispatch',
    'running',
    'review',
    'done',
  ]);
  assert.deepEqual(properties.domain.enum, AGENT_DOMAINS);
});

test('visible report form and role-stage controls are absent', async () => {
  const index = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
    'utf8',
  );
  const app = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(index, /Report agent status|<form\b|<select name="(?:role|stage)">|name="(?:agentId|status)"|id="form-message"/);
  assert.doesNotMatch(app, /#status-form|#form-message|FormData|\/api\/status/);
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
    const sprite = await fetch(new URL('/robot-sprites.png', url));
    assert.equal(sprite.status, 200);
    assert.equal(sprite.headers.get('content-type'), 'image/png');
    const spriteBytes = new Uint8Array(await sprite.arrayBuffer());
    assert.deepEqual([...spriteBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(
      Number(sprite.headers.get('content-length')),
      (await readFile(new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/robot-sprites.png', import.meta.url))).length,
    );
    const background = await fetch(new URL('/office-background.png', url));
    assert.equal(background.status, 200);
    assert.equal(background.headers.get('content-type'), 'image/png');
    const backgroundBytes = new Uint8Array(await background.arrayBuffer());
    assert.deepEqual([...backgroundBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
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
      assert.equal((await fetch(new URL(`/${name}`, url))).status, 404);
    }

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

test('live preview injects reload client and broadcasts asset changes', async () => {
  const monitor = new AgentMonitor();
  monitor.seedCoordinator();
  const server = new MonitorServer(monitor, 0, { liveReload: true });
  const url = await server.start();
  const page = await fetch(url);
  const pageText = await page.text();
  const reloadClient = await fetch(new URL('/live-reload.js', url));
  const previewEvents = await fetch(new URL('/api/preview-events', url));
  const reader = previewEvents.body.getReader();
  const decoder = new TextDecoder();
  const stylesUrl = new URL(
    '../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css',
    import.meta.url,
  );
  const originalStyles = await readFile(stylesUrl, 'utf8');

  try {
    assert.equal(page.status, 200);
    assert.match(pageText, /\/__preview\/reload\.js/);
    assert.equal(reloadClient.status, 200);
    assert.match(await reloadClient.text(), /EventSource/);
    assert.equal(previewEvents.status, 200);
    assert.match(previewEvents.headers.get('content-type'), /^text\/event-stream/);

    await reader.read(); // connected event
    await writeFile(stylesUrl, `${originalStyles}\n/* preview reload test */\n`);
    const deadline = Date.now() + 3000;
    let reloadEvent = '';
    while (Date.now() < deadline && !reloadEvent.includes('event: reload')) {
      const chunk = await Promise.race([
        reader.read(),
        new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 500)),
      ]);
      if (chunk.timeout) continue;
      reloadEvent += decoder.decode(chunk.value);
    }
    assert.match(reloadEvent, /event: reload/);
    assert.match(reloadEvent, /styles\.css/);
  } finally {
    await writeFile(stylesUrl, originalStyles);
    await reader.cancel().catch(() => {});
    await server.close();
  }
});
