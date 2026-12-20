import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import test from 'node:test';
import {
  AgentMonitor,
  MonitorServer,
  ValidationError,
  activityTextFromEvent,
  actionSummaryFromEvent,
  sanitizeOperationalSafetyProjection,
  TERMINAL_RETENTION_MS,
  terminalAgentExpired,
  deriveAgentStage,
  inferAgentRole,
  normalizeAgentName,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import {
  bindCanvasDeclarations,
  createCanvasRuntime,
} from '../com.github.copilot/extensions/aro-agent-monitor/runtime.js';
import {
  OFFICE_DESK_GEOMETRY,
  COORDINATOR_STAND_POSITION,
  CHARACTER_ROLE_CONFIG,
  REVIEW_ROOM_GEOMETRY,
  REVIEW_ROOM_PAD_GEOMETRY,
  WorkflowOffice,
  agentHitAreaFor,
  agentSpriteObstacleFor,
  agentPositionFor,
  agentRoutePointFor,
  agentTargetsCollide,
  AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS,
  agentChatBubbleAnchorFor,
  agentChatBubbleAnchorOffsetFor,
  agentChatBubbleBottomFor,
  agentChatBubbleDimensionsFor,
  agentChatBubbleTailXFor,
  agentChatOpacity,
  agentChatText,
  characterRenderAnchorFor,
  wrapChatLines,
  assignDeskSlots,
  depthSortedAgents,
  depthBandForY,
  flowTimeline,
  hashAgentId,
  hologramPulse,
  judgeReviewTargetFor,
  labelScaleForAgent,
  fitCanvasText,
  occlusionObjectBounds,
  occlusionRelationForSprite,
  characterSpriteOcclusionFor,
  sampleOccludedSpritePixels,
  OFFICE_DEPTH_BANDS,
  OFFICE_OBJECT_BOUNDS,
  IDLE_CORNER_POSITIONS,
  TERMINAL_CORNER_POSITIONS,
  perspectiveScaleForY,
  placeAgentChatBubble,
  robotFrameFor,
  robotRoleRowFor,
  robotRoleScaleFor,
  normalizeOfficeAgentName,
  selectedAgentBubbleLines,
  separateAgentTargets,
  statusPresentation,
  visibleSpriteBounds,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';
import {
  advanceUpdateOrder,
  EMPTY_UPDATE_ORDER,
  filterAgentVisibility,
  focusScrollBehavior,
  idleFilterLabel,
  visibleSelection,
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
      role: 'judge',
      stage: 'running',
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
  assert.equal(TERMINAL_RETENTION_MS, 8000);
  const completedAt = 10000;
  assert.equal(terminalAgentExpired(
    { status: 'completed', completedAt: new Date(completedAt).toISOString() },
    completedAt + 7999,
  ), false);
  assert.equal(terminalAgentExpired(
    { status: 'completed', completedAt: new Date(completedAt).toISOString() },
    completedAt + 8000,
  ), true);
  assert.equal(terminalAgentExpired(
    { status: 'running', completedAt: new Date(completedAt).toISOString() },
    completedAt + 8000,
  ), false);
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

test('operational safety projection is sanitized, fixed read-only, and in-memory', () => {
  const input = {
    readOnly: false,
    controlAuthority: 'operator',
    scope: '  release safety  ',
    release: '  2026.12.20  ',
    killSwitch: {
      verified: true,
      active: false,
      revision: 'ks-42',
      fresh: true,
      observed: '2026-12-20T22:41:00.821Z',
      signature: 'do-not-project',
    },
    telemetry: { assessment: 'healthy', evidence: 'raw-evidence' },
    drift: { state: 'none' },
    revalidation: { state: 'not-needed', approval: 'raw-approval' },
    canary: { state: 'watching', reason: 'threshold stable' },
    baseline: { verified: true, ref: 'baseline-42', key: 'secret-key' },
    candidate: { payload: 'candidate-payload' },
    alternate: { payload: 'alternate-payload' },
    secret: 'secret-value',
  };

  assert.deepEqual(sanitizeOperationalSafetyProjection(input), {
    readOnly: true,
    controlAuthority: 'none',
    scope: 'release safety',
    release: '2026.12.20',
    killSwitch: {
      verified: true,
      active: false,
      revision: 'ks-42',
      fresh: true,
      observed: '2026-12-20T22:41:00.821Z',
    },
    telemetry: { assessment: 'healthy' },
    drift: { state: 'none' },
    revalidation: { state: 'not-needed' },
    canary: { state: 'watching', reason: 'threshold stable' },
    baseline: { verified: true, ref: 'baseline-42' },
  });

  const projected = new AgentMonitor(input).snapshot().operationalSafety;
  const serialized = JSON.stringify(projected);
  for (const forbidden of [
    'do-not-project',
    'raw-evidence',
    'raw-approval',
    'secret-key',
    'candidate-payload',
    'alternate-payload',
    'secret-value',
  ]) {
    assert.doesNotMatch(serialized, new RegExp(forbidden));
  }

  const monitor = new AgentMonitor(input);
  const first = monitor.snapshot();
  first.operationalSafety.killSwitch.active = true;
  assert.equal(monitor.snapshot().operationalSafety.killSwitch.active, false);
});

test('missing operational safety fields have stable null display state', () => {
  assert.deepEqual(new AgentMonitor().snapshot().operationalSafety, {
    readOnly: true,
    controlAuthority: 'none',
    scope: null,
    release: null,
    killSwitch: {
      verified: null,
      active: null,
      revision: null,
      fresh: null,
      observed: null,
    },
    telemetry: { assessment: null },
    drift: { state: null },
    revalidation: { state: null },
    canary: { state: null, reason: null },
    baseline: { verified: null, ref: null },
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
  }, 'tool-start'), 'Searching character placement');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'apply_patch',
      arguments: { path: 'C:/repo/com.github.copilot/extensions/aro-agent-monitor/assets/office.js' },
    },
  }, 'tool-start'), 'Editing aro-agent-monitor/assets/office.js');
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
  }, 'tool-start'), 'Inspecting session-events.json');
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
    fixedScale: 1.08,
    perspective: false,
    renderOffset: { x: 0, y: 10 },
    bubbleOffset: { x: 0, y: 30 },
  });
  assert.deepEqual(CHARACTER_ROLE_CONFIG.judge, {
    spriteRow: 1,
    fixedScale: 1,
    perspective: true,
    renderOffset: { x: 0, y: 0 },
    bubbleOffset: { x: 0, y: 10 },
  });
  assert.deepEqual(CHARACTER_ROLE_CONFIG.specialist, {
    spriteRow: 2,
    fixedScale: 1,
    perspective: true,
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
  const coordinatorAnchor = characterRenderAnchorFor('coordinator', 480, 275, 1.08);
  assert.deepEqual(coordinatorAnchor, { x: 480, y: 285.8 });
  assert.deepEqual(
    characterRenderAnchorFor('judge', 346, 142, 0.82),
    { x: 346, y: 142 },
  );
  assert.deepEqual(
    characterRenderAnchorFor('specialist', 280, 170, 0.82),
    { x: 280, y: 170 },
  );
  const spriteScale = Math.min(70 / 144, 92 / 256) * 1.08;
  const visibleFootBottom = coordinatorAnchor.y + (235 - 256) * spriteScale;
  const standCenterY = 275 + ((-9 + 14) / 2) * 1.08;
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

test('selected agent bubble shows current activity without repeated status or model text', () => {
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

test('agent labels preserve task status text and center a measured model capsule above them', () => {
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
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 576 }),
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
    assert.ok(labels.some(
      (label) => label.startsWith('Inspecting label') && label.endsWith('…'),
    ));
    assert.ok(labels.some(
      (label) => label.startsWith('Reviewing') && label.endsWith('…'),
    ));
    assert.ok(!labels.includes('thinking'));
    assert.ok(measuredModels.includes('Claude Sonnet 4.5'));
    assert.equal(capsules.length, 1);
    const record = office.agents.get('worker-model');
    const scale = record.renderFrame.labelScale;
    const modelWidth = Math.round(('Claude Sonnet 4.5'.length * 4.25) + 12 * scale);
    assert.equal(capsules[0].width, modelWidth);
    assert.ok(capsules[0].width < 114 * scale);
    assert.equal(
      Math.round(capsules[0].x + capsules[0].width / 2),
      Math.round(record.renderFrame.x),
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

test('idle filtering defaults to showing all agents without discarding snapshot data', () => {
  const agents = [
    { agentId: 'worker-running', status: 'running' },
    { agentId: 'worker-idle', status: 'idle' },
    { agentId: 'worker-completed', status: 'completed' },
    { agentId: 'worker-idle-2', status: 'idle' },
  ];

  const visible = filterAgentVisibility(agents);
  assert.equal(visible.idleCount, 2);
  assert.equal(visible.visibleAgents, agents);

  const hidden = filterAgentVisibility(agents, false);
  assert.equal(hidden.idleCount, 2);
  assert.deepEqual(
    hidden.visibleAgents.map((agent) => agent.agentId),
    ['worker-running', 'worker-completed'],
  );
  assert.equal(agents.length, 4);
  assert.equal(agents.filter((agent) => agent.status === 'idle').length, 2);
  assert.equal(filterAgentVisibility(agents, true).visibleAgents, agents);
  assert.equal(idleFilterLabel(false, hidden.idleCount), 'Show idle (2)');
  assert.equal(idleFilterLabel(true, hidden.idleCount), 'Hide idle (2)');
  assert.equal(visibleSelection('worker-idle', hidden.visibleAgents), '');
  assert.equal(visibleSelection('worker-running', hidden.visibleAgents), 'worker-running');
});

test('monitor UI exposes a compact idle filter and no workflow-map eyebrow', async () => {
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
  assert.match(index, /id="show-idle"[\s\S]*type="checkbox"/);
  assert.match(
    index,
    /aria-controls="office-canvas office-agent-controls agent-list"/,
  );
  assert.match(index, /id="idle-filter-label">Hide idle \(0\)/);
  assert.match(app, /let showIdle = true/);
  assert.match(app, /office\.update\(visibleAgents, snapshot\.flow\)/);
  assert.match(app, /latestSnapshot = snapshot/);
  assert.match(app, /showIdleInput\.addEventListener\('change'/);
  assert.match(app, /compactCardActivity/);
  assert.match(app, /detail !== task/);
  assert.doesNotMatch(styles, /\.agent-card\.is-selected/);
  assert.match(styles, /\.agent-focus:focus[\s\S]*outline:\s*none/);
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
  assert.deepEqual(
    judgeReviewTargetFor([
      { x: 530, y: 370, status: 'running', stage: 'running' },
      { x: 350, y: 150, status: 'idle', stage: 'review' },
    ]),
    { x: 496, y: 348 },
  );
  assert.deepEqual(agentRoutePointFor({ x: 210, y: 300 }, { x: 750, y: 300 }), {
    x: 480,
    y: 380,
    direct: false,
  });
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

test('workflow office keeps active chat bubbles compact and readable', () => {
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['Reviewing implementation'], 1),
    { width: 198, height: 34 },
  );
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['A'.repeat(48), 'B'.repeat(48)], 1),
    { width: 326.4, height: 46 },
  );
  assert.ok(
    agentChatBubbleDimensionsFor(['A'.repeat(48)], 1).width < 360,
  );
});

test('workflow office styles every active chat line as one message', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const bubbleDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgentChatBubble('),
    officeSource.indexOf('  #drawSelectionBubble('),
  );

  assert.match(bubbleDrawing, /context\.strokeStyle = `\$\{presentation\.color\}cc`/);
  assert.match(bubbleDrawing, /bold: true/);
  assert.match(bubbleDrawing, /color: '#f0fbff'/);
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
  assert.match(app, /office\.update\(visibleAgents, snapshot\.flow\)/);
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
    /x:\s*target\.x[\s\S]*y:\s*target\.y[\s\S]*routeVia:\s*null/,
  );
  assert.match(officeSource, /chatAt:\s*0[\s\S]*chatText:\s*''/);
});

test('workflow office maps statuses to sprite frames and crops transparent margins', () => {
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
  assert.ok(robotRoleScaleFor('coordinator') > robotRoleScaleFor('specialist'));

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

test('workflow office derives clamped perspective and preserves coordinator scale', () => {
  assert.equal(perspectiveScaleForY(-100, 'specialist'), 0.82);
  assert.equal(perspectiveScaleForY(100, 'specialist'), 0.82);
  assert.equal(perspectiveScaleForY(280, 'specialist'), 1);
  assert.equal(perspectiveScaleForY(448, 'specialist'), 1.16);
  assert.equal(perspectiveScaleForY(800, 'specialist'), 1.16);
  assert.ok(perspectiveScaleForY(180, 'specialist') < perspectiveScaleForY(340, 'specialist'));
  assert.equal(perspectiveScaleForY(280, 'coordinator'), 1.08);
  assert.equal(perspectiveScaleForY(100, 'coordinator'), 1.08);
  assert.equal(perspectiveScaleForY(800, 'coordinator'), 1.08);
  assert.equal(robotRoleScaleFor('coordinator'), 1.08);
  assert.equal(
    perspectiveScaleForY(100, 'unknown'),
    perspectiveScaleForY(100, 'specialist'),
  );
  assert.ok(labelScaleForAgent('specialist', 100) >= 0.92);
  assert.ok(labelScaleForAgent('specialist', 448) <= 1.05);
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
  assert.ok(front.width > rear.width);
  assert.ok(front.height > rear.height);
  assert.equal(front.x, 320 - front.width / 2);
  assert.equal(front.y + front.height, 400 + 50 * labelScaleForAgent('specialist', 400));
});

test('workflow office separates character occlusion from labels and hit areas', () => {
  const server = OFFICE_OBJECT_BOUNDS.find(({ id }) => id === 'server-rack');
  const consoleObject = OFFICE_OBJECT_BOUNDS.find(({ id }) => id === 'review-console');
  assert.equal(occlusionObjectBounds(server).left, 402);
  assert.equal(depthBandForY(110), 'rear');
  assert.equal(depthBandForY(300), 'middle');
  assert.equal(depthBandForY(500), 'front');

  const rearSprite = { left: 420, top: 110, right: 470, bottom: 170 };
  const frontSprite = { left: 320, top: 230, right: 380, bottom: 290 };
  assert.equal(occlusionRelationForSprite(rearSprite, server, 110), 'rear');
  assert.equal(occlusionRelationForSprite(frontSprite, consoleObject, 500), 'front');
  assert.equal(occlusionRelationForSprite({ left: 0, top: 0, right: 10, bottom: 10 }, server, 110), 'none');
  assert.equal(characterSpriteOcclusionFor(rearSprite, server, 110, {
    foregroundAvailable: false,
    maskAvailable: true,
  }), false);
  assert.equal(robotFrameFor('running', false, 0, true), 2);
  assert.equal(robotFrameFor('running', false, 5000, true), 2);
  assert.equal(hologramPulse(0, true), 0);
  assert.equal(hologramPulse(5000, true), 0);

  assert.deepEqual(depthSortedAgents([
    { y: 300, agent: { agentId: 'first' } },
    { y: 300, agent: { agentId: 'second' } },
  ]).map(({ agent }) => agent.agentId), ['first', 'second']);
  const hit = agentHitAreaFor(320, 300, 'specialist');
  assert.equal(hit.left, undefined);
  assert.equal(hit.x + hit.width / 2, 320);
});

test('workflow office samples sprite and mask alpha before occluding pixels', () => {
  const sprite = {
    width: 2,
    height: 2,
    data: new Uint8ClampedArray([
      255, 255, 255, 255,  255, 255, 255, 255,
      255, 255, 255, 255,  255, 255, 255, 0,
    ]),
  };
  const mask = {
    width: 12,
    height: 22,
    data: new Uint8ClampedArray(12 * 22 * 4),
  };
  for (const [x, y] of [[10, 20], [10, 21], [11, 21]]) {
    const offset = (y * mask.width + x) * 4;
    mask.data[offset] = 255;
    mask.data[offset + 1] = 255;
    mask.data[offset + 2] = 255;
    mask.data[offset + 3] = 255;
  }

  const source = { left: 0, top: 0, width: 2, height: 2 };
  const destination = { left: 10, top: 20, width: 2, height: 2 };
  const overlap = { left: 10, top: 20, right: 12, bottom: 22 };
  assert.deepEqual(
    sampleOccludedSpritePixels(sprite, source, destination, mask, overlap).map(({ x, y }) => [x, y]),
    [[10, 20], [10, 21]],
  );

  const server = OFFICE_OBJECT_BOUNDS.find(({ id }) => id === 'server-rack');
  const rearSprite = { left: 420, top: 110, right: 470, bottom: 170 };
  const occlusionMask = {
    width: 960,
    height: 576,
    data: new Uint8ClampedArray(960 * 576 * 4),
  };
  for (const [x, y] of [[420, 110], [421, 110], [420, 111]]) {
    const offset = (y * occlusionMask.width + x) * 4;
    occlusionMask.data[offset + 3] = 255;
  }
  const characterDestination = { left: 420, top: 110, width: 50, height: 60 };
  assert.equal(characterSpriteOcclusionFor(rearSprite, server, 110, {
    spriteImageData: sprite,
    spriteSource: source,
    spriteDestination: characterDestination,
    maskImageData: occlusionMask,
  }), true);

  const transparentMask = {
    width: 960,
    height: 576,
    data: new Uint8ClampedArray(960 * 576 * 4),
  };
  assert.equal(
    sampleOccludedSpritePixels(
      sprite,
      source,
      destination,
      transparentMask,
      overlap,
    ).length,
    0,
  );
  assert.equal(characterSpriteOcclusionFor(rearSprite, server, 110, {
    spriteImageData: sprite,
    spriteSource: source,
    spriteDestination: characterDestination,
    maskImageData: transparentMask,
  }), false);

  const labelBefore = labelScaleForAgent('specialist', 300);
  const hitBefore = agentHitAreaFor(320, 300, 'specialist');
  sampleOccludedSpritePixels(sprite, source, destination, mask, overlap);
  assert.equal(labelScaleForAgent('specialist', 300), labelBefore);
  assert.deepEqual(agentHitAreaFor(320, 300, 'specialist'), hitBefore);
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

test('workflow office validates foreground assets and keep fallback assets separate', async () => {
  for (const name of ['office-background.png', 'office-foreground.png', 'office-occlusion-mask.png']) {
    const image = await readFile(new URL(`../com.github.copilot/extensions/aro-agent-monitor/assets/${name}`, import.meta.url));
    assert.equal(image.readUInt32BE(16), 960, `${name} width`);
    assert.equal(image.readUInt32BE(20), 576, `${name} height`);
  }

  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const monitorSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/monitor.js', import.meta.url),
    'utf8',
  );
  assert.match(officeSource, /office-foreground\.png/);
  assert.match(officeSource, /office-occlusion-mask\.png/);
  assert.match(officeSource, /naturalWidth === 960 && image\.naturalHeight === 576/);
  assert.doesNotMatch(
    officeSource.slice(
      officeSource.indexOf('#drawScene(now)'),
      officeSource.indexOf('#drawRouting(now)'),
    ),
    /context\.drawImage\(this\.foregroundImage/,
  );
  assert.match(officeSource, /#drawCharacterSpriteOcclusion/);
  assert.match(officeSource, /\/office-background\.png/);
  assert.match(officeSource, /\/robot-sprites\.png/);
  assert.match(monitorSource, /\['office-foreground\.png', 'office-foreground\.png'\]/);
  assert.match(monitorSource, /\['office-occlusion-mask\.png', 'office-occlusion-mask\.png'\]/);
});

test('workflow office secures hologram geometry and reduced-motion behavior', () => {
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY.floor), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY.table), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_PAD_GEOMETRY), true);
  assert.deepEqual(REVIEW_ROOM_GEOMETRY.floor, [
    [120, 145],
    [300, 85],
    [660, 85],
    [840, 145],
    [840, 420],
    [660, 500],
    [300, 500],
    [120, 420],
  ]);
  assert.deepEqual(REVIEW_ROOM_GEOMETRY.entry, [820, 360, 780, 420]);
  assert.equal(REVIEW_ROOM_GEOMETRY.table.length, 8);
  assert.ok(REVIEW_ROOM_GEOMETRY.floor[2][0] > 600);
  assert.ok(REVIEW_ROOM_GEOMETRY.floor[4][0] > 800);
  assert.equal(REVIEW_ROOM_PAD_GEOMETRY.length, 12);
  for (const point of REVIEW_ROOM_PAD_GEOMETRY) {
    assert.equal(
      pointInPolygon(point, REVIEW_ROOM_GEOMETRY.floor),
      true,
      `work pad must remain on the chamber perimeter: ${JSON.stringify(point)}`,
    );
  }
  for (const [x, y] of REVIEW_ROOM_GEOMETRY.floor) {
    assert.ok(x >= 0 && x <= 960 && y >= 0 && y <= 576);
  }
  assert.ok(
    REVIEW_ROOM_GEOMETRY.floor[1][1] - REVIEW_ROOM_GEOMETRY.wallHeight >= 0,
    'the glass wall must remain within the 960x576 map',
  );
  assert.equal(OFFICE_DESK_GEOMETRY.length, 8);
  for (const point of OFFICE_DESK_GEOMETRY) {
    assert.equal(
      pointInPolygon(point, REVIEW_ROOM_GEOMETRY.floor),
      true,
      `desk must remain inside the larger room: ${JSON.stringify(point)}`,
    );
  }
  for (const [x, y] of OFFICE_DESK_GEOMETRY) {
    for (const point of [[x - 49, y - 19], [x + 49, y + 40]]) {
      assert.equal(
        pointInPolygon(point, REVIEW_ROOM_GEOMETRY.floor),
        true,
        `desk footprint must remain inside the chamber: ${JSON.stringify(point)}`,
      );
    }
  }
  assert.equal(hologramPulse(0), 0.5);
  assert.notEqual(hologramPulse(1_000), hologramPulse(0));
  assert.equal(hologramPulse(1_000, true), 0);
});

test('workflow office anchors roles without covering the chamber table', () => {
  const tableBounds = {
    left: Math.min(...REVIEW_ROOM_GEOMETRY.table.map(([x]) => x)),
    right: Math.max(...REVIEW_ROOM_GEOMETRY.table.map(([x]) => x)),
    top: Math.min(...REVIEW_ROOM_GEOMETRY.table.map(([, y]) => y)),
    bottom: Math.max(...REVIEW_ROOM_GEOMETRY.table.map(([, y]) => y)),
  };
  const roleTargets = [
    agentPositionFor('coordinator', 'route', 0),
    agentPositionFor('judge', 'review', 0),
    agentPositionFor('judge', 'running', 1),
  ];
  for (const target of roleTargets) {
    const label = {
      left: target.x - 57,
      right: target.x + 57,
      top: target.y + 20,
      bottom: target.y + 50,
    };
    const overlapsTable =
      label.left < tableBounds.right
      && label.right > tableBounds.left
      && label.top < tableBounds.bottom
      && label.bottom > tableBounds.top;
    assert.equal(overlapsTable, false, `role label covers the table: ${JSON.stringify(target)}`);
  }
  assert.deepEqual(agentPositionFor('coordinator', 'route', 0), { x: 480, y: 275, slot: 0 });
  assert.deepEqual(agentPositionFor('coordinator', 'dispatch', 0), { x: 480, y: 275, slot: 0 });
  assert.deepEqual(agentPositionFor('coordinator', 'dispatch', 0, 'idle'), { x: 480, y: 275, slot: 0 });
  assert.deepEqual(agentPositionFor('judge', 'dispatch', 0, 'idle'), IDLE_CORNER_POSITIONS[0]);
  assert.deepEqual(agentPositionFor('specialist', 'dispatch', 1, 'idle'), IDLE_CORNER_POSITIONS[1]);
  assert.deepEqual(agentPositionFor('specialist', 'route', 1), { x: 530, y: 340, slot: 1 });
  assert.deepEqual(
    agentPositionFor('specialist', 'done', 1, 'completed'),
    IDLE_CORNER_POSITIONS[1],
  );
  assert.deepEqual(
    agentPositionFor('judge', 'done', 0, 'completed'),
    IDLE_CORNER_POSITIONS[0],
  );
  assert.deepEqual(
    agentPositionFor('coordinator', 'done', 0, 'completed'),
    { x: 480, y: 275, slot: 0 },
  );
  assert.deepEqual(agentPositionFor('specialist', 'running', 1, 'failed'), { x: 92, y: 414, slot: 1 });
  assert.ok(agentPositionFor('judge', 'review', 0).y < 150);
  assert.deepEqual(agentPositionFor('specialist', 'running', 1), {
    x: OFFICE_DESK_GEOMETRY[1][0] - 18,
    y: OFFICE_DESK_GEOMETRY[1][1],
    slot: 1,
  });
});

test('workflow office pins coordinator Aro to the center stand for every status and stage', () => {
  assert.equal(Object.isFrozen(COORDINATOR_STAND_POSITION), true);
  assert.deepEqual(COORDINATOR_STAND_POSITION, { x: 480, y: 275, slot: 0 });

  for (const stage of ['route', 'dispatch', 'running', 'review', 'done']) {
    for (const status of ['running', 'idle', 'completed', 'failed', 'cancelled']) {
      for (const slot of [0, 1, 7, 11]) {
        assert.deepEqual(agentPositionFor('coordinator', stage, slot, status), {
          x: 480,
          y: 275,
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
    officeSource.indexOf('  #drawRouting('),
  );
  const coordinatorDrawing = officeSource.slice(
    officeSource.indexOf('  #drawCoordinatorHologram('),
    officeSource.indexOf('  #drawAgentChatBubble('),
  );

  assert.doesNotMatch(officeSource, /#drawStandPulse/);
  assert.doesNotMatch(sceneDrawing, /Math\.cos|Math\.sin|context\.ellipse/);
  assert.match(coordinatorDrawing, /this\.reducedMotion \? 0/);
  assert.doesNotMatch(coordinatorDrawing, /context\.ellipse|context\.arc|Math\.cos/);
  assert.equal(hologramPulse(0, true), 0);
  assert.equal(hologramPulse(10_000, true), 0);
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
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 576 }),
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
    setLineDash() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 576 }),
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
    fills.length = 0;
    strokes.length = 0;
    labels.length = 0;
    office.draw(0);

    const floor = fills.find(({ color }) => color === '#19343ee8');
    const table = fills.find(({ color }) => color === '#244b56');
    const glassWalls = fills.filter(({ color }) =>
      ['#245b654f', '#1f4e5c66', '#1d4b5d66', '#1b45545f', '#214c595f'].includes(color),
    );
    const workPads = fills.filter(({ color }) => color === '#15323d');
    const routes = strokes.filter(({ color }) => color === '#123f4a');

    assert.deepEqual(floor.points, REVIEW_ROOM_GEOMETRY.floor);
    assert.deepEqual(table.points, REVIEW_ROOM_GEOMETRY.table);
    assert.equal(glassWalls.length, 5, 'the chamber needs a full rear and side wrap');
    assert.equal(workPads.length, REVIEW_ROOM_PAD_GEOMETRY.length);
    assert.equal(table.points.length, 8, 'the platform must be octagonal');
    assert.ok(labels.includes('REVIEW CHAMBER'));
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
    for (const [x, y] of OFFICE_DESK_GEOMETRY) {
      assert.equal(
        pointInPolygon([x, y], REVIEW_ROOM_GEOMETRY.floor),
        true,
        `agent position must be inside the room: ${JSON.stringify({ x, y })}`,
      );
    }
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
    operationalSafetyProjection: {
      scope: 'unit-test',
      killSwitch: { verified: true },
    },
  });
  await runtime.openInstance({ instanceId: 'actions', session: {} });

  const updated = runtime.actionHandlers.update_agent_status({
    instanceId: 'actions',
    input: { agentId: 'worker-1', name: 'Worker', status: 'running' },
  });
  assert.equal(updated.runningCount, 1);
  assert.equal(updated.operationalSafety.scope, 'unit-test');
  assert.equal(updated.operationalSafety.controlAuthority, 'none');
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

test('monitor UI presents operational safety without projection controls', async () => {
  const [index, app, styles] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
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

  assert.match(index, /Read-only safety projection/);
  assert.match(index, /Control authority: none/);
  assert.match(index, /cannot change operational state/);
  assert.match(app, /renderOperationalSafety\(snapshot\.operationalSafety\)/);
  assert.match(app, /Not provided/);
  for (const control of [
    'activate',
    'rollback',
    'recover',
    'approve',
    'revalidate',
  ]) {
    assert.doesNotMatch(app, new RegExp(`\\b${control}\\b`, 'i'));
  }
  assert.match(styles, /\.safety-grid/);
  assert.match(styles, /repeat\(auto-fit, minmax/);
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

    const invalid = await fetch(new URL('/api/status', url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: 'bad id', name: 'Agent', status: 'running' }),
    });
    assert.equal(invalid.status, 400);

    const safetyAsStatus = await fetch(new URL('/api/status', url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: 'worker-1',
        name: 'Worker',
        status: 'running',
        operationalSafety: { controlAuthority: 'operator' },
      }),
    });
    assert.equal(safetyAsStatus.status, 400);
    assert.equal(monitor.snapshot().operationalSafety.controlAuthority, 'none');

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
