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
  aroManagementOperationFromEvent,
  TERMINAL_RETENTION_MS,
  terminalAgentExpired,
  deriveAgentStage,
  inferAgentRole,
  inferAgentDomain,
  normalizeSessionState,
  normalizeAgentName,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import {
  bindCanvasDeclarations,
  createCanvasRuntime,
} from '../com.github.copilot/extensions/aro-agent-monitor/runtime.js';
import {
  IDLE_RETENTION_MS,
  OFFICE_WIDTH,
  OFFICE_HEIGHT,
  OFFICE_WORKING_AREA_MIN_DISPLAY_WIDTH,
  OFFICE_WORKING_AREA_SCALE,
  OFFICE_WORKING_AREA_CROP,
  officeViewportFor,
  officeSourceToViewport,
  officeViewportToSource,
  OFFICE_STATION_GEOMETRY,
  DOMAIN_PAD_CENTERS,
  DOMAIN_PAD_AGENT_RADIUS,
  DOMAIN_AREA_RADIUS,
  DOMAIN_PAD_NAMES,
  DOMAIN_OPEN_SPOT_NAMES,
  DOMAIN_PAD_LAYOUTS,
  DOMAIN_OPEN_WORK_SPOTS,
  DOMAIN_WORK_SPOTS,
  domainWorkPointFor,
  domainPadCenterFor,
  domainCenterFor,
  AGENT_DOMAIN_PAD_CENTERS,
  clampDomainAgentPosition,
  STATION_APPROACH_BOUNDS,
  ROBOT_FRAME_COUNT,
  ROBOT_ROW_COUNT,
  ROBOT_ACTION_FRAMES,
  ROBOT_ACTION_FRAME_SEQUENCES,
  ROBOT_ACTION_FRAME_STEP_MS,
  ROBOT_CELL_WIDTH,
  ROBOT_CELL_HEIGHT,
  ROBOT_SHEET_WIDTH,
  ROBOT_SHEET_HEIGHT,
  ROBOT_SPRITE_ASSETS,
  ROBOT_FRAME_DESCRIPTORS,
  ROBOT_BODY_DESTINATION_HEIGHT,
  CHARACTER_RENDER_MODE,
  CHARACTER_RENDER_SCALE,
  AGENT_PRESENCE_DURATION_MS,
  AGENT_PRESENCE_OFFSET_PX,
  AGENT_PRESENCE_MIN_SCALE,
  AGENT_WORK_AREAS,
  COORDINATOR_STAND_POSITION,
  COORDINATOR_INTERACTION_RADIUS,
  COORDINATOR_INTERACTION_SLOTS,
  DISPATCH_INTERACTION_POINT,
  PERIPHERAL_DIAGNOSTIC_POINTS,
  DISPATCH_VISIT_DURATION_MS,
  CHARACTER_ROLE_CONFIG,
  REVIEW_ROOM_GEOMETRY,
  REVIEW_ROOM_PAD_GEOMETRY,
  WorkflowOffice,
  agentPresenceAt,
  agentConnectorOpacity,
  parentChildAgentConnections,
  activeToolActivityFor,
  sharedCollaborationWaypoint,
  toolStationTargetFor,
  TOOL_MOVEMENT_COOLDOWN_MS,
  advanceAgentMovement,
  agentHitAreaFor,
  activityKindForAgent,
  characterRenderModeFor,
  characterRoleForAgent,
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
  actionFrameSequenceForKind,
  agentChatOpacity,
  agentChatText,
  agentCardSummary,
  COORDINATOR_CARD_ACTIVITY_LIMIT,
  agentLabelSecondaryText,
  characterFeetAnchorFor,
  wrapChatLines,
  assignStationSlots,
  allocateCoordinatorInteractionSlots,
  coordinatorInteractionSlotFor,
  depthSortedAgents,
  depthBandForY,
  flowTimeline,
  hashAgentId,
  judgeReviewTargetFor,
  labelScaleForAgent,
  fitCanvasText,
  truncatePathFromLeft,
  nearestDiagnosticPointFor,
  movementPoseFor,
  OFFICE_DEPTH_BANDS,
  OFFICE_OBJECT_BOUNDS,
  IDLE_CORNER_POSITIONS,
  TERMINAL_CORNER_POSITIONS,
  perspectiveScaleForY,
  placeAgentChatBubble,
  robotFrameFor,
  robotLifecycleFrameBakedAlphaFor,
  robotLifecycleFrameFor,
  robotSpriteFrameFor,
  robotBodySpriteBounds,
  robotCellGeometryFor,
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
  transitionAgentPresence,
  transitionAgentMovement,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js';
import {
  advanceUpdateOrder,
  agentElapsed,
  agentHierarchy,
  EMPTY_UPDATE_ORDER,
  explicitAgentModel,
  focusScrollBehavior,
  formatElapsed,
  visibleSelection,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/ui-state.js';

function readPngRgba(image) {
  let offset = 8;
  let width;
  let height;
  let bitDepth;
  let colorType;
  let interlaceMethod;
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
      interlaceMethod = image[dataStart + 12];
    } else if (type === 'IDAT') {
      compressed.push(image.subarray(dataStart, dataStart + length));
    }
    offset += length + 12;
  }
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 6);
  assert.equal(interlaceMethod, 0);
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
  return { width, height, pixels, bitDepth, colorType, interlaceMethod };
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
  assert.equal(
    validateStatusInput({
      agentId: 'child:42',
      parentAgentId: 'aro',
      name: 'Implementation Specialist',
      status: 'running',
    }).parentAgentId,
    'aro',
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'child:42',
      parentAgentId: 'child:42',
      name: 'Implementation Specialist',
      status: 'running',
    }),
    /must identify a different agent/,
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

test('canonical clean-activity implementation matches workspace mirrors', async () => {
  const [
    canonicalMonitor,
    mirrorMonitor,
    canonicalOffice,
    mirrorOffice,
    canonicalApp,
    mirrorApp,
    canonicalStyles,
    mirrorStyles,
    canonicalIndex,
    mirrorIndex,
    canonicalUiState,
    mirrorUiState,
    canonicalExtension,
    mirrorExtension,
  ] =
    await Promise.all([
      readFile(
        new URL('../com.github.copilot/extensions/aro-agent-monitor/monitor.js', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL('../.github/extensions/aro-agent-monitor/monitor.js', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL(
          '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js',
          import.meta.url,
        ),
        'utf8',
      ),
      readFile(
        new URL('../.github/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL(
          '../com.github.copilot/extensions/aro-agent-monitor/assets/app.js',
          import.meta.url,
        ),
        'utf8',
      ),
      readFile(
        new URL('../.github/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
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
        new URL('../.github/extensions/aro-agent-monitor/assets/styles.css', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL(
          '../com.github.copilot/extensions/aro-agent-monitor/assets/index.html',
          import.meta.url,
        ),
        'utf8',
      ),
      readFile(
        new URL('../.github/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL(
          '../com.github.copilot/extensions/aro-agent-monitor/assets/ui-state.js',
          import.meta.url,
        ),
        'utf8',
      ),
      readFile(
        new URL('../.github/extensions/aro-agent-monitor/assets/ui-state.js', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL('../com.github.copilot/extensions/aro-agent-monitor/extension.json', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL('../.github/extensions/aro-agent-monitor/extension.json', import.meta.url),
        'utf8',
      ),
    ]);

  assert.equal(mirrorMonitor, canonicalMonitor);
  assert.equal(mirrorOffice, canonicalOffice);
  assert.equal(mirrorApp, canonicalApp);
  assert.equal(mirrorStyles, canonicalStyles);
  assert.equal(mirrorIndex, canonicalIndex);
  assert.equal(mirrorUiState, canonicalUiState);
  assert.equal(mirrorExtension, canonicalExtension);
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

test('domain specialists stand inside their matching floor-pad logo with stable slots', () => {
  assert.deepEqual(AGENT_DOMAIN_PAD_CENTERS, {
    Code: [602, 300],
    Research: [934, 300],
    Architecture: [1096, 482],
    Infrastructure: [438, 482],
    Security: [592, 686],
    Business: [938, 686],
  });

  for (const [domain, [x, y]] of Object.entries({
    Code: [602, 300],
    Research: [934, 300],
    Architecture: [1096, 482],
    Infrastructure: [438, 482],
    Security: [592, 686],
    Business: [938, 686],
  })) {
    const center = domainPadCenterFor(domain);
    assert.deepEqual([center.x, center.y], [x, y]);
    assert.deepEqual(domainCenterFor(domain), center);
    for (const slot of [0, 1, 4, 17, 100]) {
      const position = agentPositionFor(
        'specialist',
        'running',
        slot,
        'running',
        'edit',
        domain,
      );
      assert.equal(position.domain, domain);
      assert.equal(stationSafePosition(position), true);
      assert.ok(
        Math.hypot(position.x - center.x, position.y - center.y) <= DOMAIN_PAD_AGENT_RADIUS,
        `${domain} specialist slot ${slot} must remain inside the pad radius`,
      );
      assert.deepEqual(
        agentPositionFor('specialist', 'running', slot, 'running', 'edit', domain),
        position,
        `${domain} specialist slot ${slot} must be stable`,
      );
    }
  }

  const stableSlots = assignStationSlots(['code-a', 'code-b', 'code-c'], 12);
  const multiplePositions = ['code-a', 'code-b', 'code-c'].map((agentId) =>
    agentPositionFor(
      'specialist',
      'running',
      stableSlots.get(agentId),
      'running',
      'edit',
      'Code',
    ));
  assert.equal(new Set(multiplePositions.map(({ x, y }) => `${x}:${y}`)).size, 3);
  for (const position of multiplePositions) {
    const center = domainPadCenterFor('Code');
    assert.ok(Math.hypot(position.x - center.x, position.y - center.y) <= DOMAIN_PAD_AGENT_RADIUS);
  }
});

test('unknown domains use the bounded General fallback without moving coordinators', () => {
  const fallbackCenter = domainWorkPointFor('General');
  for (const domain of [undefined, '', 'Unknown', 'Ops']) {
    const position = agentPositionFor(
      'specialist',
      'running',
      7,
      'running',
      'edit',
      domain,
    );
    assert.equal(position.domain, 'General');
    assert.equal(stationSafePosition(position), true);
    assert.ok(
      Math.hypot(position.x - fallbackCenter.x, position.y - fallbackCenter.y)
        <= DOMAIN_PAD_AGENT_RADIUS,
    );
  }
  const clamped = clampDomainAgentPosition({ x: 1000, y: 1000, slot: 3 }, 'Code');
  assert.equal(clamped.slot, 3);
  assert.ok(
    Math.hypot(clamped.x - 602, clamped.y - 300) <= DOMAIN_PAD_AGENT_RADIUS,
  );
  for (const stage of ['route', 'dispatch', 'running', 'review', 'done']) {
    for (const status of ['running', 'idle', 'completed', 'failed', 'cancelled']) {
      assert.deepEqual(agentPositionFor('coordinator', stage, 3, status), {
        x: 768,
        y: 475,
        slot: 3,
      });
    }
  }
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

test('parent context keeps an Aro-labeled child out of the coordinator role and sprite row', () => {
  assert.equal(
    inferAgentRole({
      agentId: 'nested-aro',
      name: 'Aro',
      parentAgentId: 'aro',
    }),
    'specialist',
  );

  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      parentAgentId: 'aro',
      subagentId: 'nested-aro',
      agentDisplayName: 'Aro',
      agentDescription: 'Inspecting nested work',
    },
  });

  const agents = monitor.snapshot().agents;
  const coordinator = agents.find(({ agentId }) => agentId === 'aro');
  const child = agents.find(({ agentId }) => agentId === 'nested-aro');
  assert.equal(coordinator.role, 'coordinator');
  assert.equal(coordinator.detail, 'Local coordinator');
  assert.equal(child.name, 'Aro');
  assert.equal(child.parentAgentId, 'aro');
  assert.equal(child.role, 'specialist');
  assert.equal(characterRoleForAgent(child), 'specialist');
  assert.equal(robotRoleRowFor(characterRoleForAgent(child)), 2);
  assert.equal(
    characterRoleForAgent({
      ...coordinator,
      parentAgentId: 'parent-coordinator',
    }),
    'specialist',
  );
  monitor.close();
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
  assert.equal(terminalAgentExpired(
    {
      agentId: 'aro',
      role: 'coordinator',
      status: 'completed',
      completedAt: new Date(completedAt).toISOString(),
    },
    completedAt + 30_000,
  ), false);
});

test('Aro remains visible and persistent through terminal coordinator states', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const monitor = new AgentMonitor();

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'completed' });
  assert.equal(monitor.terminalTimers.size, 0);
  t.mock.timers.tick(TERMINAL_RETENTION_MS);
  assert.equal(monitor.snapshot().agents.some((agent) => agent.agentId === 'aro'), true);
  assert.equal(monitor.terminalTimers.size, 0);

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'running' });
  assert.equal(monitor.terminalTimers.size, 0);

  monitor.report({ agentId: 'aro', name: 'Aro', status: 'completed' });
  assert.equal(monitor.terminalTimers.size, 0);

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
  assert.equal(
    normalizeOfficeAgentName('Aro · Project Assessment Expert'),
    'Project Assessment Expert',
  );
  assert.equal(normalizeOfficeAgentName(undefined), 'Unknown');
  assert.equal(new Set(TERMINAL_CORNER_POSITIONS.map(({ x, y }) => `${x}:${y}`)).size, 12);
});

test('agent names display prefix exactly across card, canvas, bubble, and summary UI', async (t) => {
  const cases = [
    ['Aro · Quality Judge', 'Quality Judge'],
    ['Aro · Research', 'Research'],
    ['Research', 'Research'],
    ['aro · Research', 'aro · Research'],
    ['Aro· Research', 'Aro· Research'],
    ['Aro - Research', 'Aro - Research'],
    ['Review Aro · Research', 'Review Aro · Research'],
    ['Aro · Aro · Research', 'Aro · Research'],
  ];
  for (const [raw, expected] of cases) {
    assert.equal(normalizeOfficeAgentName(raw), expected);
  }

  const agent = {
    agentId: 'aro',
    name: 'Aro · Quality Judge',
    status: 'running',
    role: 'coordinator',
    stage: 'running',
    task: 'Aro · Assess change',
    detail: 'Aro · Inspect implementation',
    activityHistory: [
      { kind: 'read', text: 'Aro · Read requirements', completed: true },
    ],
  };
  const rawAgent = structuredClone(agent);

  assert.deepEqual(agentCardSummary(agent), {
    task: 'Assess change',
    detail: 'Inspect implementation',
    entries: [
      { text: 'Read requirements', icon: 'read', completed: true },
    ],
  });
  assert.deepEqual(selectedAgentBubbleEntries(agent), [
    { text: 'Read requirements', icon: 'read', completed: true },
    { text: 'Inspect implementation', icon: 'activity' },
  ]);
  assert.equal(agentChatText(agent), 'Inspect implementation');
  assert.equal(agentLabelSecondaryText(agent), 'Assess change');

  const office = createLifecycleOffice(t, true);
  const canvasLabels = [];
  office.context.fillText = (value) => canvasLabels.push(String(value));
  office.update([agent], {}, 'running');
  office.draw(0);
  const record = office.agents.get(agent.agentId);
  assert.equal(record.agentLabel, 'Quality Judge');
  assert.equal(record.agent.name, rawAgent.name);
  assert.equal(record.agent.agentId, rawAgent.agentId);
  assert.equal(record.chatText, 'Inspect implementation');
  assert.deepEqual(record.chatLines, ['Read requirements', 'Inspect implementation']);
  assert.ok(canvasLabels.includes('Quality Judge'));
  assert.ok(!canvasLabels.includes(rawAgent.name));
  assert.deepEqual(agent, rawAgent);

  const app = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
    'utf8',
  );
  assert.match(app, /heading\.textContent = agentIdentityLabel\(agent\)/);
  assert.match(app, /return normalizeOfficeAgentName\(agent\?\.name\)/);
  assert.doesNotMatch(app, /heading\.textContent = agent\.name/);
});

test('production event identity uses only explicit handler data fields', () => {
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
    eventType: 'tool.execution_start',
    agentId: 'aro',
    data: {
      toolCallId: 'local-coordinator-tool',
      toolName: 'view',
      detail: 'Read current local coordinator state',
    },
  });
  const localCoordinator = monitor.snapshot().agents.find(({ agentId }) => agentId === 'aro');
  assert.equal(localCoordinator.name, 'Aro');
  assert.equal(localCoordinator.source, 'local-coordinator');
  assert.equal(localCoordinator.model, undefined);

  const exactDisplayName = 'Aro · Session Specialist';
  const exactModel = 'Provider / Model Version';
  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'aro',
    data: {
      subagentId: 'explicit-child',
      toolCallId: 'explicit-child-call',
      agentDisplayName: exactDisplayName,
      model: exactModel,
      agentDescription: 'Implementing explicit identity handling',
    },
  });

  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'aro',
    data: {
      subagentId: 'renamed-child',
      agentName: 'Research Specialist Exact',
      agentDescription: 'Researching explicit fields',
    },
  });

  const explicit = monitor.snapshot().agents.find(
    ({ agentId }) => agentId === 'explicit-child',
  );
  const renamed = monitor.snapshot().agents.find(
    ({ agentId }) => agentId === 'renamed-child',
  );
  assert.equal(explicit.name, exactDisplayName);
  assert.equal(explicit.model, exactModel);
  assert.equal(renamed.name, 'Research Specialist Exact');
  assert.equal(renamed.model, undefined);

  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'aro',
    data: {
      subagentId: 'Aro-model-from-tool-metadata',
      toolCallId: 'Aro-custom-agent-call',
      name: 'Preview Only Name',
      agent_type: 'custom-agent-from-tool',
      agentDescription: 'Aro custom agent using GPT-99',
      detail: 'The task text mentions Claude and a custom agent',
      arguments: {
        agent_type: 'implementation-specialist',
        model: 'not-an-event-model',
      },
    },
  });

  const unknown = monitor.snapshot().agents.find(
    ({ agentId }) => agentId === 'Aro-model-from-tool-metadata',
  );
  assert.equal(unknown.name, undefined);
  assert.equal(unknown.model, undefined);
  assert.equal(unknown.customAgentName, undefined);
  assert.doesNotMatch(unknown.task, /Preview Only Name|GPT-99|Claude/);
  assert.match(monitor.snapshot().limitation, /root-session custom-agent identity/i);
  monitor.close();
});

test('new root sessions clear stale model metadata without erasing subagent models', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.report({
    agentId: 'aro',
    name: 'Aro',
    status: 'running',
    model: 'Stale Root Model',
  });
  monitor.report({
    agentId: 'worker',
    name: 'Implementation Specialist',
    status: 'running',
    model: 'Known Subagent Model',
  });
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('session.started')({
    eventType: 'session.started',
    data: {},
  });
  let root = monitor.snapshot().agents.find(({ agentId }) => agentId === 'aro');
  let worker = monitor.snapshot().agents.find(({ agentId }) => agentId === 'worker');
  assert.equal(root.model, undefined);
  assert.equal(worker.model, 'Known Subagent Model');

  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'aro',
    data: {
      subagentId: 'worker',
      agentDisplayName: 'Implementation Specialist',
      agentDescription: 'Continue implementation',
    },
  });
  worker = monitor.snapshot().agents.find(({ agentId }) => agentId === 'worker');
  assert.equal(worker.model, 'Known Subagent Model');

  handlers.get('session.started')({
    eventType: 'session.started',
    data: { model: 'Known Root Model' },
  });
  handlers.get('session.running')({
    eventType: 'session.running',
    data: {},
  });
  handlers.get('tool.execution_start')({
    eventType: 'tool.execution_start',
    agentId: 'aro',
    data: {
      toolName: 'view',
      detail: 'Read current root state',
    },
  });
  root = monitor.snapshot().agents.find(({ agentId }) => agentId === 'aro');
  worker = monitor.snapshot().agents.find(({ agentId }) => agentId === 'worker');
  assert.equal(root.model, 'Known Root Model');
  assert.equal(worker.model, 'Known Subagent Model');
  monitor.close();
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
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'open_file',
      arguments: { path: 'C:/repo/com.github.copilot/extensions/aro-agent-monitor/assets/office.js' },
    },
  }, 'tool-start'), 'Open aro-agent-monitor/assets/office.js');
  assert.equal(activityKindFromEvent({
    data: { toolName: 'open_file' },
  }), 'open');
  assert.equal(activityKindFromEvent({
    data: { toolName: 'custom_workspace_probe' },
  }), 'activity');
  assert.equal(actionSummaryFromEvent({
    data: {
      toolName: 'powershell',
      command: 'gh auth token=super-secret-value',
    },
  }, 'tool-start'), 'Running command');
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

test('real session events flow from idle monitor state through API dispatch movement', async (t) => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    state: 'idle',
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  const server = new MonitorServer(monitor);
  const url = await server.start();
  t.after(async () => {
    await server.close();
    monitor.close();
  });

  const timestamp = '2026-12-22T17:46:00.000Z';
  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'aro',
    timestamp,
    data: {
      subagentId: 'real-implementation-child',
      toolCallId: 'real-child-call',
      agentDisplayName: 'Aro · Implementation Specialist',
      agentDescription: 'Implementing movement normalization',
    },
  });
  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'parentless-research-child',
    timestamp,
    data: {
      agentDisplayName: 'Research Specialist',
      agentDescription: 'Reviewing event prior art',
    },
  });

  let snapshot = monitor.snapshot();
  const linked = snapshot.agents.find(
    ({ agentId }) => agentId === 'real-implementation-child',
  );
  const parentless = snapshot.agents.find(
    ({ agentId }) => agentId === 'parentless-research-child',
  );
  assert.equal(snapshot.sessionState, 'running');
  assert.equal(linked.status, 'running');
  assert.equal(linked.stage, 'dispatch');
  assert.equal(linked.parentAgentId, 'aro');
  assert.equal(linked.role, 'specialist');
  assert.equal(linked.task, 'Dispatching Aro · Implementation Specialist');
  assert.equal(parentless.status, 'running');
  assert.equal(parentless.stage, 'dispatch');
  assert.equal(parentless.parentAgentId, 'aro');

  const office = createLifecycleOffice(t);
  const applyBrowserState = async () => {
    const response = await fetch(new URL('/api/state', url));
    assert.equal(response.status, 200);
    const serialized = JSON.parse(await response.text());
    office.update(serialized.agents, serialized.flow, serialized.sessionState);
    return serialized;
  };
  snapshot = await applyBrowserState();
  assert.equal(snapshot.sessionState, 'running');
  const linkedRecord = office.agents.get('real-implementation-child');
  const parentlessRecord = office.agents.get('parentless-research-child');
  assert.equal(linkedRecord.movement.phase, 'dispatch-outbound');
  assert.equal(parentlessRecord.movement.phase, 'dispatch-outbound');
  assert.ok(
    COORDINATOR_INTERACTION_SLOTS.some((slot) =>
      slot.x === linkedRecord.movement.target.x
      && slot.y === linkedRecord.movement.target.y),
  );
  assert.equal(
    agentTargetsCollide(linkedRecord.movement.target, parentlessRecord.movement.target),
    false,
  );
  const dispatchPosition = { x: linkedRecord.x, y: linkedRecord.y };
  office.draw(linkedRecord.movement.lastAdvancedAt + 40);
  assert.ok(
    Math.hypot(
      linkedRecord.x - dispatchPosition.x,
      linkedRecord.y - dispatchPosition.y,
    ) > 0,
  );

  handlers.get('tool.execution_start')({
    eventType: 'tool.execution_start',
    agentId: 'aro',
    timestamp: '2026-12-22T17:46:01.000Z',
    data: {
      toolCallId: 'real-child-call',
      toolName: 'view',
      detail: 'Read monitor normalization flow',
    },
  });
  snapshot = await applyBrowserState();
  const active = snapshot.agents.find(
    ({ agentId }) => agentId === 'real-implementation-child',
  );
  assert.equal(active.status, 'running');
  assert.equal(active.stage, 'running');
  assert.equal(active.parentAgentId, 'aro');
  assert.equal(active.task, 'Read monitor normalization flow');
  assert.equal(linkedRecord.actionKind, 'read');
  assert.equal(linkedRecord.movement.phase, 'parent-follow');
  const toolPosition = { x: linkedRecord.x, y: linkedRecord.y };
  office.draw(linkedRecord.movement.lastAdvancedAt + 40);
  assert.ok(
    Math.hypot(
      linkedRecord.x - toolPosition.x,
      linkedRecord.y - toolPosition.y,
    ) > 0,
  );

  handlers.get('tool.execution_start')({
    eventType: 'tool.execution_start',
    agentId: 'parentless-research-child',
    timestamp: '2026-12-22T17:46:01.500Z',
    data: {
      toolName: 'rg',
      detail: 'Search parentless event handling',
    },
  });
  snapshot = await applyBrowserState();
  const parentlessActive = snapshot.agents.find(
    ({ agentId }) => agentId === 'parentless-research-child',
  );
  assert.equal(parentlessActive.stage, 'running');
  assert.equal(parentlessActive.parentAgentId, 'aro');
  assert.equal(parentlessRecord.actionKind, 'search');
  assert.equal(parentlessRecord.movement.phase, 'parent-follow');

  handlers.get('session.completed')({
    eventType: 'session.completed',
    timestamp: '2026-12-22T17:46:02.000Z',
  });
  handlers.get('session.started')({
    eventType: 'session.started',
    timestamp: '2026-12-22T17:46:03.000Z',
  });
  handlers.get('subagent.started')({
    eventType: 'subagent.started',
    agentId: 'aro',
    timestamp: '2026-12-22T17:46:04.000Z',
    data: {
      subagentId: 'real-implementation-child',
      toolCallId: 'real-child-call',
      agentDisplayName: 'Implementation Specialist',
    },
  });
  handlers.get('tool.execution_start')({
    eventType: 'tool.execution_start',
    agentId: 'aro',
    timestamp: '2026-12-22T17:46:05.000Z',
    data: {
      toolCallId: 'real-child-call',
      toolName: 'apply_patch',
      detail: 'Late edit after completion',
    },
  });
  snapshot = await applyBrowserState();
  assert.equal(snapshot.sessionState, 'completed');
  assert.equal(snapshot.runningCount, 0);
  assert.ok(snapshot.agents.every(({ status }) => status === 'completed'));
  assert.equal(office.agents.get('real-implementation-child').status, 'completed');
});

test('session lifecycle cancellation states stop stale running agents and reject later running activity', () => {
  for (const terminalState of ['stopped', 'cancelled', 'canceled']) {
    const monitor = new AgentMonitor();
    const handlers = new Map();
    monitor.seedCoordinator();
    monitor.attachSession({
      status: 'running',
      on(type, handler) {
        handlers.set(type, handler);
        return () => {};
      },
    });
    handlers.get('subagent.started')({
      agentId: 'worker',
      data: {
        agentDisplayName: 'Implementation Specialist',
        agentDescription: 'Implementing the requested change',
      },
    });

    handlers.get(`session.${terminalState}`)({});

    let snapshot = monitor.snapshot();
    assert.equal(normalizeSessionState(terminalState), 'cancelled');
    assert.equal(snapshot.sessionState, 'cancelled');
    assert.equal(snapshot.runningCount, 0);
    assert.deepEqual(
      snapshot.agents.map(({ agentId, status }) => [agentId, status]).sort(),
      [['aro', 'cancelled'], ['worker', 'cancelled']],
    );

    handlers.get('session.started')({});
    handlers.get('subagent.started')({
      agentId: 'worker',
      data: {
        agentDisplayName: 'Implementation Specialist',
        agentDescription: 'A stale agent restart',
      },
    });
    handlers.get('tool.execution_start')({
      agentId: 'worker',
      data: { toolName: 'apply_patch', detail: 'A stale tool start' },
    });
    snapshot = monitor.snapshot();
    assert.equal(snapshot.sessionState, 'cancelled');
    assert.equal(
      snapshot.agents.find(({ agentId }) => agentId === 'worker').status,
      'cancelled',
      `events arriving after session.${terminalState} must not revive agent animation`,
    );
    assert.equal(snapshot.runningCount, 0);
    monitor.close();
  }
});

test('session idle and completion states settle active agents progressively', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  monitor.report({ agentId: 'worker', name: 'Worker', status: 'running' });

  handlers.get('session.idle')({});
  assert.equal(monitor.snapshot().sessionState, 'idle');
  assert.equal(monitor.snapshot().agents[0].status, 'idle');

  handlers.get('session.running')({});
  monitor.report({ agentId: 'worker', name: 'Worker', status: 'running' });
  handlers.get('session.completed')({});
  assert.equal(monitor.snapshot().sessionState, 'completed');
  assert.equal(monitor.snapshot().agents[0].status, 'completed');
  assert.equal(monitor.snapshot().agents[0].stage, 'done');
  monitor.close();
});

test('Aro recognizes accessible management operation fields with concise labels', () => {
  for (const [event, type, label, kind] of [
    [
      { data: { toolName: 'copilot.read_model_policy' } },
      'model-policy',
      'Read model policy',
      'read',
    ],
    [
      { data: { operation: 'agent.catalog.read' } },
      'agent-catalog',
      'Read agent catalog',
      'read',
    ],
    [
      { eventType: 'agent.routing', data: { title: 'Select a specialist' } },
      'routing',
      'Route request',
      'agent',
    ],
    [
      { data: { arguments: { action: 'dispatch_specialist' } } },
      'dispatch',
      'Dispatch specialist',
      'agent',
    ],
    [
      {
        data: {
          toolName: 'task',
          arguments: { agent_type: 'implementation-specialist' },
        },
      },
      'dispatch',
      'Dispatch specialist',
      'agent',
    ],
    [
      {
        data: {
          toolName: 'view',
          arguments: { path: 'com.github.copilot/agents/' },
        },
      },
      'agent-catalog',
      'Read agent catalog',
      'read',
    ],
  ]) {
    assert.deepEqual(aroManagementOperationFromEvent(event), {
      type,
      kind,
      label,
    });
    assert.equal(actionSummaryFromEvent(event, 'tool-start'), label);
    assert.equal(activityKindFromEvent(event, 'tool-start'), kind);
  }
});

test('Aro receives management activity while explicit subagent events retain child identity', () => {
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
    agentId: 'host-session',
    data: {
      toolCallId: 'policy-call',
      toolName: 'read_model_policy',
      detail: 'Inspecting internal model selection rules',
    },
  });
  handlers.get('tool.execution_complete')({
    agentId: 'host-session',
    data: {
      toolCallId: 'policy-call',
      toolName: 'read_model_policy',
      success: true,
    },
  });
  handlers.get('tool.execution_start')({
    data: { operation: 'agent.catalog.read' },
  });
  handlers.get('tool.execution_start')({
    eventType: 'agent.routing',
    agentId: 'aro',
  });
  handlers.get('tool.execution_start')({
    data: {
      action: 'dispatch_specialist',
      detail: 'Dispatch implementation specialist',
    },
  });

  let agents = monitor.snapshot().agents;
  let aro = agents.find(({ agentId }) => agentId === 'aro');
  assert.equal(agents.length, 1);
  assert.equal(aro.role, 'coordinator');
  assert.equal(aro.status, 'running');
  assert.deepEqual(
    aro.activityHistory.map(({ kind, text, completed }) => ({
      kind,
      text,
      completed,
    })),
    [
      { kind: 'read', text: 'Read model policy', completed: true },
      { kind: 'read', text: 'Read agent catalog', completed: undefined },
      { kind: 'agent', text: 'Route request', completed: undefined },
      { kind: 'agent', text: 'Dispatch specialist', completed: undefined },
    ],
  );

  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      subagentId: 'management-child',
      toolCallId: 'child-management-call',
      agentDisplayName: 'Aro · Implementation Specialist',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'host-session',
    data: {
      subagent_id: 'management-child',
      operation: 'dispatch_specialist',
      detail: 'Dispatch nested specialist',
    },
  });

  agents = monitor.snapshot().agents;
  aro = agents.find(({ agentId }) => agentId === 'aro');
  const child = agents.find(({ agentId }) => agentId === 'management-child');
  assert.equal(child.parentAgentId, 'aro');
  assert.equal(child.task, 'Dispatch specialist');
  assert.equal(child.activityHistory.at(-1).kind, 'agent');
  assert.equal(
    aro.activityHistory.some(({ text }) => text === 'Dispatch nested specialist'),
    false,
  );
  assert.equal(aro.activityHistory.at(-1).text, 'Dispatch specialist');

  handlers.get('tool.execution_start')({
    agentId: 'unregistered-child',
    data: {
      operation: 'route_request',
      role: 'specialist',
      detail: 'Route child work',
    },
  });
  agents = monitor.snapshot().agents;
  assert.equal(
    agents.some(({ agentId }) => agentId === 'unregistered-child'),
    false,
  );
  assert.equal(
    agents.find(({ agentId }) => agentId === 'aro').activityHistory.at(-1).text,
    'Dispatch specialist',
  );
  monitor.close();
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
    {
      toolCallId: 'read-evolution',
      toolName: 'view',
      detail: 'Read | # evolutionApprovalTrust.js',
    },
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
      toolCallId: 'read-evolution',
      toolName: 'view',
      detail: 'Read | # evolutionApprovalTrust.js',
    },
  });

  const agent = monitor.snapshot().agents[0];
  assert.deepEqual(agent.activityHistory, [
    { kind: 'agent', text: 'Inspecting 93 uncommitted changes' },
    { kind: 'search', text: 'Search for validateRecoveryException' },
    { kind: 'search', text: 'Search for recovery approval flow' },
    { kind: 'read', text: 'Read | # package.json | lines 1 to 160' },
    { kind: 'read', text: 'Read | # evolutionApprovalTrust.js', completed: true },
    {
      kind: 'terminal',
      text: 'Running command — gh auth login --hostname github.com',
    },
  ]);
  assert.deepEqual(
    selectedAgentBubbleLines(agent),
    agent.activityHistory.map(({ text }) => text),
  );
  assert.ok(agent.activityHistory.every(
    (row) => !/\b(?:token|secret|password)=\S+/i.test(row.text),
  ));
});

test('tool execution completion is deduplicated and correlated out of order', () => {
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
    data: { agentDisplayName: 'Implementation Specialist' },
  });
  const starts = [
    {
      toolCallId: 'read-a',
      toolName: 'view',
      detail: 'Read package.json',
    },
    {
      toolCallId: 'read-b',
      toolName: 'view',
      detail: 'Read office.js',
    },
  ];
  for (const data of starts) {
    handlers.get('tool.execution_start')({
      agentId: 'implementation-specialist',
      data,
    });
  }
  handlers.get('tool.execution_start')({
    agentId: 'implementation-specialist',
    data: starts[0],
  });
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: {
      ...starts[0],
      success: true,
      detail: 'Finished: Read package.json',
      durationMs: 8,
    },
  });
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: {
      ...starts[0],
      success: true,
      detail: 'Read package.json',
    },
  });

  assert.deepEqual(
    monitor.snapshot().agents[0].activityHistory,
    [
      { kind: 'agent', text: 'Dispatching Implementation Specialist' },
      { kind: 'read', text: 'Read package.json', completed: true },
      { kind: 'read', text: 'Read office.js' },
    ],
  );
});

test('tool completion fallback matches exact kind and text without overriding tool call ids', () => {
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
    data: { agentDisplayName: 'Implementation Specialist' },
  });

  for (const detail of [
    'Search for early match',
    'Search for later match',
  ]) {
    handlers.get('tool.execution_start')({
      agentId: 'implementation-specialist',
      data: { toolName: 'rg', detail },
    });
  }
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: {
      toolName: 'rg',
      detail: 'Search for early match',
      success: true,
    },
  });

  handlers.get('tool.execution_start')({
    agentId: 'implementation-specialist',
    data: {
      toolCallId: 'edit-a',
      toolName: 'apply_patch',
      detail: 'Edit office.js',
    },
  });
  const mismatchedCompletion = {
    toolCallId: 'edit-b',
    toolName: 'apply_patch',
    detail: 'Edit office.js',
    success: true,
  };
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: mismatchedCompletion,
  });
  handlers.get('tool.execution_complete')({
    agentId: 'implementation-specialist',
    data: mismatchedCompletion,
  });

  assert.deepEqual(
    monitor.snapshot().agents[0].activityHistory,
    [
      { kind: 'agent', text: 'Dispatching Implementation Specialist' },
      { kind: 'search', text: 'Search for early match', completed: true },
      { kind: 'search', text: 'Search for later match' },
      { kind: 'edit', text: 'Edit office.js' },
      { kind: 'edit', text: 'Edit office.js', completed: true },
    ],
  );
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
  monitor.close();
});

test('parent-called subagents keep their parent record and parallel aliases separate', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  const originalParent = monitor.snapshot().agents.find(({ agentId }) => agentId === 'aro');

  handlers.get('subagent.started')({
    agentId: 'aro',
    subagentId: 'event-priority-lower',
    data: {
      subagentId: 'priority-child',
      agentId: 'data-priority-lower',
      toolCallId: 'call-priority',
      agentDisplayName: 'Implementation Specialist',
      agentDescription: 'Implementing parent-requested work',
    },
  });
  handlers.get('subagent.started')({
    agentId: 'aro',
    subagentId: 'event-agent-lower',
    data: {
      agentId: 'data-agent-child',
      toolCallId: 'call-data-agent',
      agentDisplayName: 'Quality Judge',
    },
  });
  handlers.get('subagent.started')({
    agentId: 'aro',
    subagentId: 'event-child',
    data: {
      toolCallId: 'call-event',
      agentDisplayName: 'Research Specialist',
    },
  });
  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      toolCallId: 'tool-child',
      agentDisplayName: 'Security Specialist',
    },
  });
  handlers.get('subagent.started')({
    agentId: 'direct-child',
    data: { agentDisplayName: 'Content Specialist' },
  });

  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      toolCallId: 'call-priority',
      toolName: 'rg',
      detail: 'Search priority implementation',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      toolCallId: 'call-data-agent',
      toolName: 'view',
      detail: 'Read judge inputs',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      toolCallId: 'unmapped-call',
      toolName: 'apply_patch',
      detail: 'Uncertain child edit',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      subagentId: 'event-child',
      toolCallId: 'call-priority',
      toolName: 'apply_patch',
      detail: 'Ambiguous child edit',
    },
  });

  let agents = monitor.snapshot().agents;
  const aroWithActivity = agents.find(({ agentId }) => agentId === 'aro');
  assert.notDeepEqual(aroWithActivity, originalParent);
  assert.equal(aroWithActivity.task, 'Uncertain child edit');
  assert.match(aroWithActivity.activityHistory.at(-1).text, /Uncertain child edit/);
  const priority = agents.find(({ agentId }) => agentId === 'priority-child');
  const dataAgent = agents.find(({ agentId }) => agentId === 'data-agent-child');
  assert.equal(priority.task, 'Search priority implementation');
  assert.equal(priority.parentAgentId, 'aro');
  assert.equal(priority.role, 'specialist');
  assert.equal(dataAgent.task, 'Read judge inputs');
  assert.equal(dataAgent.role, 'judge');
  assert.equal(dataAgent.parentAgentId, 'aro');
  assert.equal(
    agents.find(({ agentId }) => agentId === 'event-child').parentAgentId,
    'aro',
  );
  assert.equal(
    agents.find(({ agentId }) => agentId === 'tool-child').parentAgentId,
    'aro',
  );
  assert.equal(
    agents.find(({ agentId }) => agentId === 'direct-child').parentAgentId,
    'aro',
  );
  assert.ok(!Object.hasOwn(monitor, 'activeSubagentId'));
  assert.equal(
    agents.some(({ task }) => task === 'Ambiguous child edit'),
    false,
    'conflicting child aliases must not be routed',
  );

  handlers.get('subagent.completed')({
    agentId: 'aro',
    data: { toolCallId: 'call-priority', durationMs: 12 },
  });
  handlers.get('subagent.failed')({
    agentId: 'aro',
    data: {
      subagentId: 'stable-secondary',
      toolCallId: 'call-data-agent',
      error: 'Review failed',
    },
  });
  handlers.get('subagent.completed')({
    agentId: 'aro',
    data: { subagentId: 'event-child', cancelled: true },
  });
  handlers.get('subagent.cancelled')({
    agentId: 'aro',
    data: { toolCallId: 'tool-child' },
  });

  agents = monitor.snapshot().agents;
  assert.equal(agents.find(({ agentId }) => agentId === 'priority-child').status, 'completed');
  assert.equal(agents.find(({ agentId }) => agentId === 'data-agent-child').status, 'failed');
  assert.equal(agents.find(({ agentId }) => agentId === 'event-child').status, 'cancelled');
  assert.equal(agents.find(({ agentId }) => agentId === 'tool-child').status, 'cancelled');
  assert.deepEqual(
    agents.find(({ agentId }) => agentId === 'aro'),
    aroWithActivity,
  );
  monitor.close();
});

test('running children survive parent terminal expiry and remain alias-correlated', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      subagentId: 'surviving-child',
      toolCallId: 'surviving-call',
      agentDisplayName: 'Implementation Specialist',
    },
  });
  monitor.report({
    agentId: 'aro',
    name: 'Aro',
    status: 'completed',
    role: 'coordinator',
  });
  t.mock.timers.tick(TERMINAL_RETENTION_MS);

  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      toolCallId: 'surviving-call',
      toolName: 'view',
      detail: 'Read child state after parent removal',
    },
  });
  const agents = monitor.snapshot().agents;
  assert.equal(agents.some(({ agentId }) => agentId === 'aro'), true);
  assert.equal(agents.length, 2);
  const child = agents.find(({ agentId }) => agentId === 'surviving-child');
  assert.equal(child.task, 'Read child state after parent removal');
  assert.equal(child.parentAgentId, 'aro');
  monitor.close();
});

test('Aro session lifecycle and own tool events remain visible while children run', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      agentDisplayName: 'Aro',
      agentDescription: 'Coordinating the visible workflow',
    },
  });
  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      subagentId: 'parallel-specialist',
      toolCallId: 'parallel-call',
      agentDisplayName: 'Implementation Specialist',
    },
  });
  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      toolCallId: 'aro-edit',
      toolName: 'apply_patch',
      detail: 'Edit office activity routing',
    },
  });
  handlers.get('tool.execution_start')({
    data: {
      toolName: 'rg',
      detail: 'Search for Aro activity exclusions',
    },
  });

  const aro = monitor.snapshot().agents.find(({ agentId }) => agentId === 'aro');
  const child = monitor.snapshot().agents.find(
    ({ agentId }) => agentId === 'parallel-specialist',
  );
  assert.equal(aro.status, 'running');
  assert.equal(aro.role, 'coordinator');
  assert.equal(aro.task, 'Search for Aro activity exclusions');
  assert.equal(aro.detail, 'Search for Aro activity exclusions');
  assert.deepEqual(
    aro.activityHistory.map(({ kind, text }) => ({ kind, text })),
    [
      { kind: 'agent', text: 'Coordinating the visible workflow' },
      { kind: 'edit', text: 'Edit office activity routing' },
      { kind: 'search', text: 'Search for Aro activity exclusions' },
    ],
  );
  assert.equal(child.task, 'Dispatching Implementation Specialist');
  monitor.close();
});

test('Aro-prefixed lifecycle events retain exact explicit identity', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });

  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      agentDescription: 'Coordinating implementation work',
    },
  });
  handlers.get('subagent.completed')({
    agentId: 'aro',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      durationMs: 12,
    },
  });

  let agents = monitor.snapshot().agents;
  assert.equal(agents.length, 1);
  assert.equal(agents[0].agentId, 'aro');
  assert.equal(agents[0].name, 'Aro · Implementation Specialist');
  assert.equal(agents[0].role, 'coordinator');

  handlers.get('subagent.started')({
    agentId: 'aro',
    data: {
      subagentId: 'explicit-lifecycle-child',
      agentDisplayName: 'Aro · Implementation Specialist',
      agentDescription: 'Implementing explicit child work',
    },
  });
  handlers.get('subagent.completed')({
    agentId: 'aro',
    data: {
      subagentId: 'explicit-lifecycle-child',
      agentDisplayName: 'Aro · Implementation Specialist',
    },
  });

  agents = monitor.snapshot().agents;
  const aro = agents.find(({ agentId }) => agentId === 'aro');
  const child = agents.find(({ agentId }) => agentId === 'explicit-lifecycle-child');
  assert.equal(aro.name, 'Aro · Implementation Specialist');
  assert.equal(child.name, 'Aro · Implementation Specialist');
  assert.equal(child.role, 'specialist');
  assert.equal(child.parentAgentId, 'aro');
  assert.equal(child.status, 'completed');
  monitor.close();
});

test('Aro-prefixed tool events retain exact explicit child identity', () => {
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
    agentId: 'aro',
    data: {
      agentDisplayName: 'Aro · Implementation Specialist',
      toolName: 'rg',
      detail: 'Search for coordinator-owned changes',
    },
  });

  let aro = monitor.snapshot().agents.find(({ agentId }) => agentId === 'aro');
  assert.equal(aro.name, 'Aro · Implementation Specialist');
  assert.equal(aro.role, 'coordinator');
  assert.equal(aro.task, 'Search for coordinator-owned changes');

  handlers.get('tool.execution_start')({
    agentId: 'aro',
    data: {
      subagentId: 'explicit-tool-child',
      toolCallId: 'explicit-tool-call',
      agentDisplayName: 'Aro · Implementation Specialist',
      toolName: 'view',
      detail: 'Read explicit child work',
    },
  });
  handlers.get('tool.execution_complete')({
    agentId: 'aro',
    data: {
      subagentId: 'explicit-tool-child',
      toolCallId: 'explicit-tool-call',
      agentDisplayName: 'Aro · Implementation Specialist',
      toolName: 'view',
      detail: 'Read explicit child work',
      success: true,
    },
  });

  const agents = monitor.snapshot().agents;
  aro = agents.find(({ agentId }) => agentId === 'aro');
  const child = agents.find(({ agentId }) => agentId === 'explicit-tool-child');
  assert.equal(aro.name, 'Aro · Implementation Specialist');
  assert.equal(child.name, 'Aro · Implementation Specialist');
  assert.equal(child.role, 'specialist');
  assert.equal(child.parentAgentId, 'aro');
  assert.equal(child.task, 'Read explicit child work');
  assert.equal(child.activityHistory.at(-1).completed, true);
  monitor.close();
});

test('overhead keeps one latest active row while card activity preserves full history', () => {
  const history = Array.from({ length: 16 }, (_, index) => ({
    kind: ['search', 'read', 'edit', 'terminal'][index % 4],
    text: `Action ${index + 1}: ${'long detail '.repeat(8)}`,
  }));
  const agent = { status: 'running', activityHistory: history };
  const expected = selectedAgentBubbleEntries(agent);
  const log = appendAgentActionLog([], [], expected, 1_000);
  const overhead = overheadAgentActionEntries(agent, log, 20_000);

  assert.equal(overhead.length, 1);
  assert.deepEqual(
    overhead.map(({ icon, text }) => ({ icon, text })),
    [{ icon: 'terminal', text: 'Running command' }],
  );
  assert.equal(overhead[0].observedAt, 1_000 + history.length - 1);
  assert.equal(
    selectedAgentBubbleEntries(agent).at(-1).text,
    history.at(-1).text.trim().slice(0, 500),
  );
  assert.equal(selectedAgentBubbleEntries(agent).length, history.length);
});

test('overhead aggregates completed categories without exposing command payloads', () => {
  const history = [
    { kind: 'terminal', text: 'Run gh auth token=secret', completed: true },
    { kind: 'terminal', text: 'Run npm test', completed: true },
    { kind: 'read', text: 'Read package.json', completed: true },
    { kind: 'read', text: 'Read office.js', completed: true },
    { kind: 'search', text: 'Search for activity', completed: true },
    { kind: 'edit', text: 'Edit office.js', completed: true },
    { kind: 'edit', text: 'Edit monitor.js', completed: true },
    { kind: 'open', text: 'Open office.js', completed: true },
    { kind: 'agent', text: 'Dispatch specialist', completed: true },
    { kind: 'custom-tool', text: 'Probe workspace', completed: true },
    { kind: 'terminal', text: 'Run npm run validate' },
  ];
  const agent = { status: 'running', activityHistory: history };
  const entries = selectedAgentBubbleEntries(agent);
  const log = appendAgentActionLog([], [], entries, 1_000);
  const overhead = overheadAgentActionEntries(agent, log, 1_000);

  assert.deepEqual(
    overhead.map(({ text }) => text),
    [
      'Ran 2 commands · Read 2 files · Searched 1 phrase · Edited 2 files · Opened 1 file · Other steps 2',
      'Running command',
    ],
  );
  assert.doesNotMatch(JSON.stringify(overhead), /gh auth|npm (?:run )?test|validate/);
  assert.deepEqual(
    selectedAgentBubbleEntries(agent).map(({ text }) => text),
    history.map(({ text }) => text),
  );
});

test('running agent keeps a fallback overhead entry after completed history expires', () => {
  const completed = {
    kind: 'read',
    text: 'Read the judge criteria',
    completed: true,
  };
  const agent = {
    status: 'running',
    task: 'Evaluate the implementation',
    detail: 'Reviewing the final implementation',
    activityHistory: [completed],
  };
  const entries = selectedAgentBubbleEntries(agent);
  const log = appendAgentActionLog([], [], entries, 1_000);
  const overhead = overheadAgentActionEntries(agent, log, 20_000);

  assert.deepEqual(entries, [
    { text: completed.text, icon: 'read', completed: true },
    { text: agent.detail, icon: 'activity' },
  ]);
  assert.deepEqual(
    overhead.map(({ text, completed: isCompleted }) => ({ text, completed: isCompleted })),
    [{ text: agent.detail, completed: undefined }],
  );
});

test('running agent with active history does not add a fallback duplicate', () => {
  const active = {
    kind: 'terminal',
    text: 'Run the judge checks',
  };
  const agent = {
    status: 'running',
    task: 'Evaluate the implementation',
    detail: active.text,
    activityHistory: [active],
  };
  const entries = selectedAgentBubbleEntries(agent);
  const log = appendAgentActionLog([], [], entries, 1_000);
  const overhead = overheadAgentActionEntries(agent, log, 20_000);

  assert.deepEqual(entries, [{ text: active.text, icon: 'terminal' }]);
  assert.deepEqual(overhead.map(({ text }) => text), ['Running command']);
});

test('Aro running task, detail, and active history produce a clean overhead stack', () => {
  const aroWithoutHistory = {
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    status: 'running',
    task: 'Coordinate agent workflow',
    detail: 'Inspecting current implementation',
  };
  const fallbackEntries = selectedAgentBubbleEntries(aroWithoutHistory);
  assert.deepEqual(fallbackEntries, [{
    text: aroWithoutHistory.detail,
    icon: 'activity',
  }]);
  assert.deepEqual(
    overheadAgentActionEntries(
      aroWithoutHistory,
      appendAgentActionLog([], [], fallbackEntries, 1_000),
      1_000,
    ).map(({ text }) => text),
    [aroWithoutHistory.detail],
  );

  const history = [
    {
      kind: 'read',
      text: 'Read monitor.js',
      completed: true,
    },
    {
      kind: 'edit',
      text: 'Edit office activity routing',
    },
  ];
  const aroWithHistory = {
    ...aroWithoutHistory,
    detail: history.at(-1).text,
    activityHistory: history,
  };
  const entries = selectedAgentBubbleEntries(aroWithHistory);
  assert.deepEqual(entries.map(({ text }) => text), history.map(({ text }) => text));
  const overhead = overheadAgentActionEntries(
    aroWithHistory,
    appendAgentActionLog([], [], entries, 2_000),
    2_000,
  );
  assert.deepEqual(
    overhead.map(({ text }) => text),
    ['Read 1 file', 'Edit office activity routing'],
  );
  assert.equal(
    overhead.filter(({ text }) => text === aroWithHistory.detail).length,
    1,
    'active history must suppress the task/detail fallback',
  );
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
  assert.equal(agent.task, 'Running command');
  assert.equal(agent.detail, 'Running command');
  assert.match(
    agent.activityHistory.at(-1).text,
    /^Running command — gh auth token=\[redacted\]/i,
  );
  const entries = selectedAgentBubbleEntries(agent);
  assert.match(entries.at(-1).text, /token=\[redacted\]/i);
  const overhead = overheadAgentActionEntries(
    agent,
    appendAgentActionLog([], [], entries, 1_000),
    1_000,
  );
  assert.deepEqual(overhead.map(({ text }) => text), ['Running command']);
  assert.doesNotMatch(JSON.stringify(agent), /super-secret-value/);
});

test('failed terminal activity keeps redacted card detail and visible failure count', () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  handlers.get('subagent.started')({
    agentId: 'validator',
    data: { agentDisplayName: 'Validator' },
  });
  handlers.get('tool.execution_start')({
    agentId: 'validator',
    data: {
      toolCallId: 'validate',
      toolName: 'powershell',
      command: 'gh auth --token super-secret-value',
    },
  });
  handlers.get('tool.execution_complete')({
    agentId: 'validator',
    data: {
      toolCallId: 'validate',
      toolName: 'powershell',
      command: 'gh auth --token super-secret-value',
      success: false,
    },
  });

  const agent = monitor.snapshot().agents[0];
  assert.equal(agent.task, 'Command failed');
  assert.deepEqual(
    agent.activityHistory.map(({ kind, text }) => ({ kind, text })),
    [
      { kind: 'agent', text: 'Dispatching Validator' },
      {
        kind: 'error',
        text: 'Failed: Running command — gh auth --token [redacted]',
      },
    ],
  );
  const entries = selectedAgentBubbleEntries(agent);
  const log = appendAgentActionLog([], [], entries, 1_000);
  assert.deepEqual(
    overheadAgentActionEntries(agent, log, 1_000).map(({ text }) => text),
    ['1 failed · Ran 1 command'],
  );
  assert.deepEqual(
    overheadAgentActionEntries(agent, log, 6_000).map(({ text }) => text),
    ['1 failed · Ran 1 command'],
  );
  assert.deepEqual(overheadAgentActionEntries(agent, log, 6_001), []);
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
  assert.equal(agent.stage, 'dispatch');
  assert.deepEqual(monitor.snapshot().flow, {
    route: 0,
    dispatch: 1,
    running: 0,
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

test('action log preserves staggered A-then-B completion timestamps', () => {
  const running = [
    { text: 'Complete task A', icon: 'edit' },
    { text: 'Complete task B', icon: 'terminal' },
  ];
  const initialLog = appendAgentActionLog([], [], running, 1_000);
  const aCompleted = [
    { ...running[0], completed: true },
    running[1],
  ];
  const afterA = appendAgentActionLog(initialLog, running, aCompleted, 2_000);
  const bCompleted = [
    aCompleted[0],
    { ...running[1], completed: true },
  ];
  const finalLog = appendAgentActionLog(afterA, aCompleted, bCompleted, 4_000);

  assert.deepEqual(
    finalLog.map(({ text, completed, observedAt }) => ({ text, completed, observedAt })),
    [
      { text: 'Complete task A', completed: true, observedAt: 2_000 },
      { text: 'Complete task B', completed: true, observedAt: 4_000 },
    ],
  );
  assert.deepEqual(
    overheadAgentActionEntries(
      { status: 'running', activityHistory: aCompleted },
      afterA,
      7_000,
    ).map(({ text, completed }) => ({ text, completed })),
    [{ text: 'Running command', completed: undefined }],
  );
  assert.deepEqual(
    overheadAgentActionEntries(
      { status: 'running', activityHistory: bCompleted },
      finalLog,
      7_000,
    ).map(({ text }) => text),
    ['Ran 1 command', 'Working'],
  );
  assert.deepEqual(
    overheadAgentActionEntries(
      { status: 'running', activityHistory: bCompleted },
      finalLog,
      9_000,
    ).map(({ text }) => text),
    ['Working'],
  );
  assert.deepEqual(selectedAgentBubbleEntries({ activityHistory: bCompleted }), bCompleted);
});

test('overhead completed entries fade and expire independently while running entries remain', () => {
  assert.equal(ACTION_LABEL_DURATION_MS, 5_000);
  const entries = [
    { text: 'Read a source file', icon: 'read', completed: true },
    { text: 'Run validation', icon: 'terminal', completed: true },
    { text: 'Edit final styles', icon: 'edit' },
  ];
  const log = appendAgentActionLog([], [], entries, 1_000);
  const agent = { status: 'running', activityHistory: entries };
  const beforeExpiry = overheadAgentActionEntries(agent, log, 5_999);

  assert.deepEqual(
    beforeExpiry.map(({ text }) => text),
    ['Ran 1 command · Read 1 file', entries[2].text],
  );
  assert.equal(beforeExpiry[0].completed, true);
  assert.equal(beforeExpiry[0].observedAt, 1_001);
  assert.equal(beforeExpiry[0].expiresAt, 6_000);
  assert.deepEqual(
    overheadAgentActionEntries(agent, log, 6_000).map(({ text }) => text),
    ['Ran 1 command', entries[2].text],
  );
  assert.deepEqual(
    overheadAgentActionEntries(agent, log, 6_001).map(({ text }) => text),
    [entries[2].text],
  );
  assert.equal(
    agentChatOpacity(
      20_000,
      log[2].observedAt,
      ACTION_LABEL_DURATION_MS,
      false,
      true,
    ),
    1,
  );
  assert.equal(selectedAgentBubbleEntries(agent).length, entries.length);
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
  const coordinatorAnchor = characterFeetAnchorFor('coordinator', 480, 275, 1);
  assert.deepEqual(coordinatorAnchor, { x: 480, y: 275 });
  assert.deepEqual(
    characterFeetAnchorFor('judge', 346, 142, 0.82),
    { x: 346, y: 142 },
  );
  assert.deepEqual(
    characterFeetAnchorFor('specialist', 280, 170, 0.82),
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
  }), ['Running']);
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

test('canvas activity paths truncate from the left while normal text stays right ellipsized', () => {
  const measure = (value) => Array.from(value).length * 4;
  const windowsPath = 'C:\\Users\\Steeve\\Sources\\github.com\\Repo\\test\\monitor.test.mjs';
  const posixPath = '/workspace/repo/src/monitor.test.mjs';

  assert.equal(
    truncatePathFromLeft(windowsPath, 72, measure),
    '…\\monitor.test.mjs',
  );
  assert.equal(
    truncatePathFromLeft(windowsPath, 92, measure),
    '…\\test\\monitor.test.mjs',
  );
  assert.equal(
    fitCanvasText(windowsPath, 72, measure),
    '…\\monitor.test.mjs',
  );
  assert.equal(
    fitCanvasText(windowsPath, 92, measure),
    '…\\test\\monitor.test.mjs',
  );
  assert.equal(
    fitCanvasText('Read C:\\Users\\Steeve\\Repo\\monitor.test.mjs', 100, measure),
    'Read …\\monitor.test.mjs',
  );
  assert.equal(
    truncatePathFromLeft(posixPath, 72, measure),
    '…/monitor.test.mjs',
  );
  assert.equal(
    truncatePathFromLeft(posixPath, 92, measure),
    '…/src/monitor.test.mjs',
  );
  assert.equal(
    fitCanvasText(posixPath, 72, measure),
    '…/monitor.test.mjs',
  );
  assert.equal(
    fitCanvasText(posixPath, 92, measure),
    '…/src/monitor.test.mjs',
  );
  assert.equal(
    truncatePathFromLeft('abcdefgh', 9, measure),
    'a…',
  );
  assert.equal(
    fitCanvasText('abcdefgh', 9, measure),
    'a…',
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
    drawImage() {},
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
    office.backgroundImage = {};
    office.robotSprite = { bounds: [], bodyBounds: [] };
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

test('real-shaped monitor data keeps the coordinator compact and exposes child hierarchy', async () => {
  const monitor = new AgentMonitor();
  const handlers = new Map();
  monitor.seedCoordinator();
  monitor.attachSession({
    on(type, handler) {
      handlers.set(type, handler);
      return () => {};
    },
  });
  try {
    handlers.get('subagent.started')({
      eventType: 'subagent.started',
      agentId: 'implementation-specialist',
      data: {
        agentDisplayName: 'Aro · Implementation Specialist',
        agentDescription: 'Implement the monitor hierarchy fix',
        model: 'GPT-5.2-Codex',
      },
    });

    const completeTool = (agentId, toolCallId, toolName, detail) => {
      handlers.get('tool.execution_start')({
        eventType: 'tool.execution_start',
        agentId,
        data: { toolCallId, toolName, detail },
      });
      handlers.get('tool.execution_complete')({
        eventType: 'tool.execution_complete',
        agentId,
        data: {
          toolCallId,
          toolName,
          detail,
          success: true,
        },
      });
    };
    for (const [toolCallId, toolName, detail] of [
      ['child-read-events', 'view', 'Read event model'],
      ['child-search-parent', 'rg', 'Search parent propagation'],
      ['child-read-css', 'view', 'Inspect hierarchy styles'],
      ['child-edit-monitor', 'apply_patch', 'Update monitor and card rendering'],
      ['child-lint', 'powershell', 'npm run lint'],
    ]) {
      completeTool('implementation-specialist', toolCallId, toolName, detail);
    }
    for (const [toolCallId, toolName, detail] of [
      ['aro-search', 'rg', 'Search hierarchy precedent'],
      ['aro-edit', 'apply_patch', 'Edit monitor hierarchy'],
      ['aro-read-styles', 'view', 'Read coordinator styles'],
      ['aro-read-policy-1', 'view', 'Read coordinator policy'],
      ['aro-read-policy-2', 'view', 'Read coordinator policy'],
      ['aro-lint', 'powershell', 'npm run lint'],
    ]) {
      completeTool('aro', toolCallId, toolName, detail);
    }

    const agents = monitor.snapshot().agents;
    const coordinator = agents.find(({ agentId }) => agentId === 'aro');
    const specialist = agents.find(
      ({ agentId }) => agentId === 'implementation-specialist',
    );
    assert.equal(specialist.parentAgentId, coordinator.agentId);
    const hierarchy = agentHierarchy(agents);
    assert.deepEqual(hierarchy.roots.map(({ agent }) => agent.agentId), ['aro']);
    assert.deepEqual(
      hierarchy.roots[0].children.map(({ agent, level }) => [agent.agentId, level]),
      [['implementation-specialist', 1]],
    );
    assert.equal(hierarchy.roots[0].children[0].parent, hierarchy.roots[0]);

    const coordinatorSummary = agentCardSummary(coordinator);
    assert.equal(coordinator.activityHistory.length, 6);
    assert.equal(coordinatorSummary.entries.length, COORDINATOR_CARD_ACTIVITY_LIMIT);
    assert.deepEqual(
      coordinatorSummary.entries.map(({ text }) => text),
      [
        'Read coordinator styles',
        'Read coordinator policy',
        'Running command — npm run lint',
      ],
    );
    const specialistSummary = agentCardSummary(specialist);
    assert.equal(specialist.activityHistory.length, 6);
    assert.equal(specialistSummary.entries.length, specialist.activityHistory.length);

    const [app, styles] = await Promise.all([
      readFile(
        new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
        'utf8',
      ),
      readFile(
        new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css', import.meta.url),
        'utf8',
      ),
    ]);
    assert.match(app, /node\.level > 0 \? 'child' : 'root'/);
    assert.match(
      app,
      /item\.dataset\.parentAgentId = node\.parent\.agent\.agentId/,
    );
    assert.match(styles, /\.agent-children > \.agent-tree-child::before/);
    assert.match(styles, /Highlight 64%, GrayText/);
  } finally {
    monitor.close();
  }
});

test('agent hierarchy recursively nests root, child, and grandchild by parentAgentId', async () => {
  const [app, styles] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css',
        import.meta.url,
      ),
      'utf8',
    ),
  ]);
  const hierarchy = agentHierarchy([
    { agentId: 'grandchild', name: 'Aro Review', parentAgentId: 'child' },
    { agentId: 'independent', name: 'Independent', role: 'specialist' },
    { agentId: 'child', name: 'Builder', parentAgentId: 'aro' },
    { agentId: 'aro', name: 'Aro', role: 'coordinator' },
  ]);

  assert.deepEqual(hierarchy.roots.map(({ agent }) => agent.agentId), ['independent', 'aro']);
  assert.deepEqual(hierarchy.roots.map(({ level }) => level), [0, 0]);
  const aro = hierarchy.roots[1];
  const child = aro.children[0];
  const grandchild = child.children[0];
  assert.equal(aro.agent.role, 'coordinator');
  assert.equal(child.agent.agentId, 'child');
  assert.equal(child.level, 1);
  assert.equal(grandchild.agent.agentId, 'grandchild');
  assert.equal(grandchild.level, 2);
  assert.equal(grandchild.parent, child);
  assert.deepEqual(hierarchy.unlinked, []);
  assert.match(app, /for \(const child of node\.children\) appendAgentNode\(children, child\)/);
  assert.match(styles, /\.agent-children::before/);
  assert.match(styles, /\.agent-children > \.agent-tree-child::before/);
});

test('agent hierarchy keeps missing-parent agents under an Unlinked agents root', async () => {
  const [app, styles] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css',
        import.meta.url,
      ),
      'utf8',
    ),
  ]);
  const hierarchy = agentHierarchy([
    { agentId: 'orphan', name: 'Orphan', parentAgentId: 'missing-parent' },
    { agentId: 'orphan-child', name: 'Orphan Child', parentAgentId: 'orphan' },
    { agentId: 'root', name: 'Root' },
  ]);

  assert.deepEqual(hierarchy.roots.map(({ agent }) => agent.agentId), ['root']);
  assert.equal(hierarchy.unlinked.length, 1);
  assert.equal(hierarchy.unlinked[0].agent.agentId, 'orphan');
  assert.equal(hierarchy.unlinked[0].orphan, true);
  assert.equal(hierarchy.unlinked[0].level, 1);
  assert.equal(hierarchy.unlinked[0].children[0].agent.agentId, 'orphan-child');
  assert.equal(hierarchy.unlinked[0].children[0].level, 2);
  assert.match(app, /heading\.textContent = 'Unlinked agents'/);
  assert.match(app, /children\.setAttribute\('aria-labelledby', heading\.id\)/);
  assert.doesNotMatch(app, /unlinkedItem\.(?:addEventListener|tabIndex|role)/);
  assert.match(styles, /\.agent-tree-root-label/);
});

test('agent hierarchy keeps parentless agents as flat ordered level-zero roots', async () => {
  const agents = [
    { agentId: 'running', status: 'running' },
    { agentId: 'idle', status: 'idle' },
    { agentId: 'completed', status: 'completed' },
  ];
  const hierarchy = agentHierarchy(agents);
  const [canonicalApp, mirrorApp, canonicalStyles, mirrorStyles] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../.github/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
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
      new URL('../.github/extensions/aro-agent-monitor/assets/styles.css', import.meta.url),
      'utf8',
    ),
  ]);

  assert.deepEqual(
    hierarchy.roots.map(({ agent, children, level }) => [agent.agentId, children.length, level]),
    [
      ['running', 0, 0],
      ['idle', 0, 0],
      ['completed', 0, 0],
    ],
  );
  assert.deepEqual(hierarchy.unlinked, []);
  assert.match(canonicalApp, /card\.addEventListener\('click', \(\) => selectAgent\(agent\.agentId\)\)/);
  assert.match(
    canonicalApp,
    /event\.key !== 'Enter' && event\.key !== ' '/,
  );
  assert.equal(mirrorApp, canonicalApp);
  assert.equal(mirrorStyles, canonicalStyles);
});

test('Aro Agent Monitor canvas begins below an accessible label without a visible office header', async () => {
  const [canonicalIndex, mirrorIndex] = await Promise.all([
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/index.html',
        import.meta.url,
      ),
      'utf8',
    ),
    readFile(
      new URL('../.github/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
      'utf8',
    ),
  ]);

  assert.equal(mirrorIndex, canonicalIndex);
  assert.doesNotMatch(canonicalIndex, /Agent workflow office|office-heading|office-heading-actions|office-summary["']\s+[^"']*agents/i);
  assert.match(canonicalIndex, /<section class="office-panel" aria-label="Aro Agent Monitor">/);
  assert.match(
    canonicalIndex,
    /<div id="office-summary" class="visually-hidden" aria-live="polite"><\/div>\s*<div class="canvas-wrap"/,
  );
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
  assert.match(app, /office\.update\(allAgents, snapshot\.flow, snapshot\.sessionState\)/);
  assert.match(app, /compactCardActivity/);
  assert.match(app, /agentCardSummary\(agent\)/);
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

test('agent card summary drops repeated task, detail, and synthetic activity text', () => {
  // Live tool event: the detail only adds a duration to the task text.
  const live = {
    status: 'running',
    task: 'Running command',
    detail: 'Running command · 12 ms',
    activityHistory: [{ kind: 'terminal', text: 'Running command — npm test' }],
  };
  assert.deepEqual(agentCardSummary(live).detail, '');
  assert.deepEqual(agentCardSummary(live).entries, [
    { text: 'Running command — npm test', icon: 'terminal' },
  ]);

  // An unfinished row that only restates the task is dropped; a completed one
  // stays because its checkmark carries progress.
  const restated = {
    status: 'running',
    task: 'Read office.js',
    activityHistory: [
      { kind: 'read', text: 'Read office.js', completed: true },
      { kind: 'read', text: 'Read office.js' },
    ],
  };
  assert.deepEqual(agentCardSummary(restated).entries, [
    { text: 'Read office.js', icon: 'read', completed: true },
  ]);

  // Identical or subsumed task/detail, generic placeholders, and a detail
  // already shown as an activity row are not repeated.
  assert.equal(agentCardSummary({ task: 'Read plan', detail: 'read plan.' }).detail, '');
  assert.equal(agentCardSummary({ task: 'Read plan', detail: '' }).detail, '');
  assert.equal(
    agentCardSummary({ task: 'Coordinate agent workflow', detail: 'Local coordinator' }).detail,
    '',
  );
  assert.equal(
    agentCardSummary({
      task: 'Stopped Validator',
      detail: 'Command exited with code 1',
      activityHistory: [{ kind: 'error', text: 'Failed: Command exited with code 1' }],
    }).detail,
    '',
  );

  // Distinct, useful detail is preserved.
  assert.equal(
    agentCardSummary({ task: 'Dispatching Validator', detail: 'Check the release notes' }).detail,
    'Check the release notes',
  );

  // The card never fabricates activity rows: running agents with only completed
  // history, and agents without history, keep exactly their real entries.
  const completed = { kind: 'read', text: 'Read the judge criteria', completed: true };
  const running = {
    status: 'running',
    task: 'Evaluate the implementation',
    detail: 'Reviewing the final implementation',
    activityHistory: [completed],
  };
  assert.deepEqual(agentCardSummary(running).entries, [
    { text: completed.text, icon: 'read', completed: true },
  ]);
  assert.equal(selectedAgentBubbleEntries(running).length, 2, 'overhead keeps its fallback');
  assert.equal(agentCardSummary(running).detail, 'Reviewing the final implementation');
  for (const status of ['running', 'completed', 'idle']) {
    assert.deepEqual(
      agentCardSummary({ status, task: 'Finish review', detail: 'Approved the change' }).entries,
      [],
    );
  }
  assert.deepEqual(agentCardSummary(undefined), { task: '', detail: '', entries: [] });
});

test('agent elapsed time is live for running agents and fixed for finished agents', () => {
  const startedAt = '2026-01-01T00:00:00.000Z';
  const now = Date.parse('2026-01-01T00:01:05.000Z');

  assert.deepEqual(agentElapsed({ status: 'running', startedAt }, now), {
    live: true,
    since: Date.parse(startedAt),
    milliseconds: 65_000,
  });
  assert.deepEqual(
    agentElapsed({
      status: 'completed',
      startedAt,
      completedAt: '2026-01-01T00:00:42.000Z',
      updatedAt: '2026-01-01T00:09:00.000Z',
    }, now),
    { live: false, since: Date.parse(startedAt), milliseconds: 42_000 },
  );
  assert.equal(
    agentElapsed({ status: 'failed', startedAt, updatedAt: '2026-01-01T00:00:10.000Z' }, now)
      .milliseconds,
    10_000,
  );
  assert.equal(agentElapsed({ status: 'idle', startedAt }, now), null);
  assert.equal(agentElapsed({ status: 'running' }, now), null);
  assert.equal(agentElapsed({ status: 'running', startedAt: 'invalid' }, now), null);
  assert.equal(agentElapsed({ status: 'running', startedAt }, now - 120_000).milliseconds, 0);

  assert.equal(formatElapsed(0), '0s');
  assert.equal(formatElapsed(-5), '0s');
  assert.equal(formatElapsed(59_999), '59s');
  assert.equal(formatElapsed(65_000), '1m 05s');
  assert.equal(formatElapsed(3_725_000), '1h 02m');
});

test('UI model metadata is omitted unless an explicit nonblank model exists', async () => {
  const app = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
    'utf8',
  );
  const metadata = app.slice(
    app.indexOf("const meta = document.createElement('p')"),
    app.indexOf("const details = document.createElement('details')"),
  );

  assert.equal(explicitAgentModel({}), '');
  assert.equal(explicitAgentModel({ model: '   ' }), '');
  assert.equal(explicitAgentModel({ model: ' Provider / Model Version ' }),
    'Provider / Model Version');
  assert.match(metadata, /explicitAgentModel\(agent\)/);
  assert.match(metadata, /if \(model\) appendText\(meta, 'span', `Model: \$\{model\}`\)/);
  assert.doesNotMatch(metadata, /Model:.*Unknown/);
});

test('monitor UI keeps primary card facts visible and moves diagnostics under Details', async () => {
  const [app, styles] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL(
        '../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css',
        import.meta.url,
      ),
      'utf8',
    ),
  ]);
  const diagnosticsStart = app.indexOf("document.createElement('details')");
  const primary = app.slice(0, diagnosticsStart);
  const diagnostics = app.slice(diagnosticsStart);

  assert.ok(diagnosticsStart > 0);
  assert.doesNotMatch(app, /selectedAgentBubbleEntries/);
  assert.match(primary, /`Model: \$\{model\}`/);
  assert.match(primary, /`Elapsed \$\{formatElapsed\(/);
  assert.match(primary, /`Updated \$\{lastUpdate\}`/);
  for (const field of ['Domain', 'Role', 'Stage', 'Source', 'ID']) {
    assert.doesNotMatch(primary, new RegExp(`\\['${field}'|${field}: `));
    assert.match(diagnostics, new RegExp(`\\['${field}',`));
  }
  assert.match(diagnostics, /appendText\(details, 'summary', 'Details'\)/);
  assert.match(app, /openDetails\.has\(agent\.agentId\)/);
  assert.match(app, /event\.target !== card/);
  assert.match(app, /setInterval\(refreshElapsed, 1000\)/);
  assert.match(styles, /\.agent-details/);
  assert.match(styles, /\.agent-diagnostics/);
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

test('coordinator interaction circle ranks nearest edge slots and avoids collisions', () => {
  assert.equal(Object.isFrozen(COORDINATOR_INTERACTION_SLOTS), true);
  assert.equal(COORDINATOR_INTERACTION_SLOTS.length, 8);
  assert.deepEqual(
    {
      x: COORDINATOR_INTERACTION_SLOTS[0].x,
      y: COORDINATOR_INTERACTION_SLOTS[0].y,
    },
    DISPATCH_INTERACTION_POINT,
  );
  for (const slot of COORDINATOR_INTERACTION_SLOTS) {
    assert.equal(Object.isFrozen(slot), true);
    assert.ok(
      Math.abs(
        Math.hypot(
          slot.x - COORDINATOR_STAND_POSITION.x,
          slot.y - COORDINATOR_STAND_POSITION.y,
        ) - COORDINATOR_INTERACTION_RADIUS,
      ) < 0.001,
    );
  }

  const occupied = [coordinatorInteractionSlotFor({ x: 700, y: 475 })];
  const nearest = occupied[0];
  const fallback = coordinatorInteractionSlotFor({ x: 700, y: 475 }, occupied);
  assert.equal(nearest.slot, 2);
  assert.notEqual(fallback.slot, nearest.slot);
  assert.equal(agentTargetsCollide(fallback, nearest), false);
  assert.deepEqual(
    coordinatorInteractionSlotFor({ x: 700, y: 475 }, occupied),
    fallback,
    'blocked-slot ranking must have a stable tie break',
  );
});

test('coordinator interaction reservations saturate safely and exclude coordinators', () => {
  const active = COORDINATOR_INTERACTION_SLOTS.map((slot, index) => ({
    agentId: `active-${index}`,
    role: index % 2 ? 'judge' : 'specialist',
    stage: 'dispatch',
    status: 'running',
    x: slot.x,
    y: slot.y,
    movement: {
      phase: 'dispatch-attention',
      lastStage: 'dispatch',
      x: slot.x,
      y: slot.y,
      dispatchReservation: slot,
    },
  }));
  const records = [
    ...active,
    {
      agentId: 'aro',
      role: 'coordinator',
      stage: 'dispatch',
      status: 'running',
      ...COORDINATOR_STAND_POSITION,
    },
    {
      agentId: 'waiting-judge',
      role: 'judge',
      stage: 'dispatch',
      status: 'running',
      x: 630,
      y: 475,
    },
  ];
  const allocations = allocateCoordinatorInteractionSlots(records.reverse());
  assert.equal(allocations.has('aro'), false);
  assert.equal(allocations.get('waiting-judge'), null);
  for (const record of active) {
    assert.deepEqual(allocations.get(record.agentId), record.movement.dispatchReservation);
  }

  const home = { x: 630, y: 475 };
  const movement = createAgentMovementState(
    { stage: 'route', status: 'running', role: 'judge' },
    home,
    home,
    100,
  );
  transitionAgentMovement(
    movement,
    { stage: 'dispatch', status: 'running', role: 'judge' },
    home,
    100,
    { dispatchTarget: null },
  );
  assert.equal(movement.phase, 'dispatch-deferred');
  assert.deepEqual({ x: movement.x, y: movement.y }, home);
  assert.deepEqual({ x: movement.target.x, y: movement.target.y }, home);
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

test('workflow office uses near-head overhead activity anchors without sprite overlap', {
  timeout: 2_000,
}, () => {
  const y = 300;
  for (const role of ['coordinator', 'judge', 'specialist', 'unknown-role']) {
    const roleOffset = agentChatBubbleAnchorOffsetFor(role);
    const nearHeadAnchor = y + (-72 - roleOffset.y);
    const bubbleAnchor = agentChatBubbleAnchorFor(role, 345, y, 1).y;
    assert.equal(bubbleAnchor, nearHeadAnchor);
  }

  const spriteObstacle = {
    left: 300,
    top: 180,
    right: 390,
    bottom: 240,
  };
  const anchor = agentChatBubbleAnchorFor('specialist', 345, y, 1);
  const placement = placeAgentChatBubble(
    { x: anchor.x, bottom: anchor.y },
    255,
    36,
    [spriteObstacle],
  );
  assert.equal(placement.right - placement.left, 255);
  assert.ok(
    placement.left >= spriteObstacle.right
    || placement.right <= spriteObstacle.left
    || placement.top >= spriteObstacle.bottom
    || placement.bottom <= spriteObstacle.top,
  );
});

test('workflow office live bubbles exclude their own rendered sprite obstacle', {
  timeout: 2_000,
}, (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const office = createLifecycleOffice(t, true);
  const visible = Object.freeze({
    x: 0,
    y: -500,
    width: 900,
    height: 2_000,
  });
  const body = Object.freeze({
    x: 0,
    y: 0,
    width: 880,
    height: 880,
  });
  populateRobotSpriteAssets(office, visible, body);
  office.update([{
    agentId: 'worker-own-sprite-obstacle',
    name: 'Own Sprite Worker',
    role: 'specialist',
    stage: 'implementation',
    status: 'running',
    activityHistory: [{
      kind: 'edit',
      text: 'Edit office activity stack',
    }],
  }]);

  const record = office.agents.get('worker-own-sprite-obstacle');
  const obstacle = record.renderFrame.spriteObstacle;
  const [bubble] = office.bubbleAreas;
  assert.ok(obstacle);
  assert.ok(bubble);
  assert.ok(
    Math.abs(bubble.right - bubble.left - 255) < 1e-12,
  );
  assert.ok(
    bubble.left >= obstacle.right
    || bubble.right <= obstacle.left
    || bubble.top >= obstacle.bottom
    || bubble.bottom <= obstacle.top,
    'the live placement path must validate the current agent renderFrame.spriteObstacle',
  );
});

test('workflow office clamps outer-pad bubbles to narrow and wide render crops', {
  timeout: 2_000,
}, (t) => {
  const office = createLifecycleOffice(t, true);
  const placements = [
    {
      label: 'narrow west pad',
      bounds: { width: 1200, height: 1200 },
      x: DOMAIN_PAD_CENTERS[3][0] - DOMAIN_PAD_AGENT_RADIUS,
      y: DOMAIN_PAD_CENTERS[3][1],
    },
    {
      label: 'narrow east pad',
      bounds: { width: 1200, height: 1200 },
      x: DOMAIN_PAD_CENTERS[2][0] + DOMAIN_PAD_AGENT_RADIUS,
      y: DOMAIN_PAD_CENTERS[2][1],
    },
    {
      label: 'wide northern pad',
      bounds: { width: 2400, height: 1200 },
      x: DOMAIN_PAD_CENTERS[0][0] - DOMAIN_PAD_AGENT_RADIUS,
      y: DOMAIN_PAD_CENTERS[0][1] - DOMAIN_PAD_AGENT_RADIUS,
    },
  ];

  for (const placement of placements) {
    office.canvas.getBoundingClientRect = () => placement.bounds;
    office.resize();
    office.update([{
      agentId: `outer-pad-${placement.label}`,
      name: `Outer Pad ${placement.label}`,
      role: 'specialist',
      stage: 'implementation',
      status: 'running',
      activityHistory: [{
        kind: 'edit',
        text: 'Review the outer-pad crop boundary',
      }],
    }]);
    const record = [...office.agents.values()].at(-1);
    record.x = placement.x;
    record.y = placement.y;
    record.target = { x: placement.x, y: placement.y };
    record.movement = null;
    record.routeVia = [];
    office.draw(0);

    const [bubble] = office.bubbleAreas;
    const { crop } = office.renderViewport;
    assert.ok(bubble, placement.label);
    assert.ok(bubble.left >= crop.left, `${placement.label} left edge`);
    assert.ok(bubble.top >= crop.top, `${placement.label} top edge`);
    assert.ok(bubble.right <= crop.right, `${placement.label} right edge`);
    assert.ok(bubble.bottom <= crop.bottom, `${placement.label} bottom edge`);
  }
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
    { width: 255, height: 18 },
  );
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['A'.repeat(48), 'B'.repeat(48)], 1),
    { width: 255, height: 36 },
  );
  assert.equal(
    agentChatBubbleDimensionsFor(['Inspect', 'Search', 'Read', 'Run'], 1).height,
    72,
  );
  assert.equal(agentChatBubbleDimensionsFor(['A'.repeat(48)], 1).width, 255);
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['Reviewing implementation', 'Running focused tests'], 1),
    { width: 255, height: 36 },
  );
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
  assert.equal(ROBOT_FRAME_COUNT, 114);
  assert.equal(ROBOT_ROW_COUNT, 3);
  assert.equal(robotFrameFor('idle', false, 0), 0);
  assert.equal(robotFrameFor('thinking', false, 999), 70);
  assert.equal(robotFrameFor('running', false, 0), 4);
  assert.equal(robotFrameFor('running', false, 599), 4);
  assert.equal(robotFrameFor('running', false, 600), 5);
  assert.equal(robotFrameFor('running', false, 1200), 6);
  assert.equal(robotFrameFor('running', false, 1200, false, 'coordinator'), 6);
  assert.equal(robotFrameFor('completed', false, 999), 74);
  assert.equal(robotFrameFor('failed', false, 999), 80);
  assert.equal(robotFrameFor('cancelled', false, 0), 86);
  assert.equal(robotFrameFor('cancelled', false, 424), 86);
  assert.equal(robotFrameFor('cancelled', false, 425), 86);
  assert.equal(robotFrameFor('running', true, 424), 8);
  assert.equal(robotFrameFor('running', true, 425), 9);
  assert.equal(robotFrameFor('idle', false, 999, true), 0);
  assert.equal(robotFrameFor('running', false, 999, true), 4);
  assert.equal(robotFrameFor('failed', false, 999, true), 80);
  assert.equal(robotFrameFor('cancelled', false, 999, true), 89);
  assert.equal(robotFrameFor('running', false, 0, false, 'coordinator', 'search'), 40);
  assert.equal(robotFrameFor('running', false, 0, false, 'judge', 'read'), 46);
  assert.equal(robotFrameFor('running', false, 0, false, 'specialist', 'edit'), 52);
  assert.equal(robotFrameFor('running', false, 0, false, 'specialist', 'terminal'), 58);
  assert.equal(robotFrameFor('running', false, 0, false, 'judge', 'review'), 64);
  assert.equal(actionFrameForKind('search'), 40);
  assert.equal(actionFrameForKind('read'), 46);
  assert.equal(actionFrameForKind('edit'), 52);
  assert.equal(actionFrameForKind('terminal'), 58);
  assert.equal(actionFrameForKind('review'), 64);
  assert.equal(actionFrameForKind('attention'), 70);
  assert.equal(robotFrameFor('idle', false, 0, false, 'specialist', 'terminal'), 0);
  assert.equal(robotFrameFor('completed', false, 0, false, 'specialist', 'search'), 74);
  assert.equal(robotFrameFor('failed', false, 0, false, 'specialist', 'edit'), 80);
  assert.equal(robotFrameFor('cancelled', false, 0, false, 'specialist', 'read'), 86);
  assert.equal(actionFrameForKind('unknown'), null);
  assert.equal(robotFrameFor('running', true, 0, false, 'specialist', 'terminal'), 8);
  assert.equal(
    characterRenderModeFor('running', true, 'terminal'),
    CHARACTER_RENDER_MODE.CHARACTER_WALKING,
  );
  assert.equal(
    characterRenderModeFor('running', false, 'terminal'),
    CHARACTER_RENDER_MODE.TASK_EXECUTING,
  );
  assert.equal(characterRenderModeFor('idle', false, 'terminal'), '');
  assert.equal(
    robotFrameFor('running', true, 425, false, 'specialist', 'search'),
    9,
    'walking must never mix task-execution frames into movement',
  );

  const data = new Uint8ClampedArray(16 * 4 * 4);
  for (const [x, y] of [[2, 1], [3, 2], [10, 1], [12, 3]]) {
    data[(y * 16 + x) * 4 + 3] = 255;
  }
  assert.deepEqual(visibleSpriteBounds({ data, width: 16, height: 4 }, 2), [
    { x: 2, y: 1, width: 2, height: 2 },
    { x: 2, y: 1, width: 3, height: 3 },
  ]);
});

test('subagent lifecycle selection resumes running, idle, and completion sprites', {
  timeout: 2_000,
}, () => {
  const presence = transitionAgentPresence(null, 'entering', 0);
  const common = {
    presence,
    now: AGENT_PRESENCE_DURATION_MS,
    reducedMotion: false,
    agentId: 'animation-subagent',
    role: 'specialist',
    actionStartedAt: 0,
  };

  assert.equal(
    robotSpriteFrameFor({
      ...common,
      now: 0,
      status: 'running',
      actionKind: 'search',
    }),
    90,
  );
  assert.equal(
    robotSpriteFrameFor({
      ...common,
      status: 'running',
      actionKind: 'search',
    }),
    ROBOT_ACTION_FRAME_SEQUENCES.search[1],
  );
  assert.equal(
    robotSpriteFrameFor({
      ...common,
      status: 'idle',
      actionKind: '',
    }),
    0,
  );
  assert.equal(
    robotSpriteFrameFor({
      ...common,
      status: 'completed',
      actionKind: '',
    }),
    74,
  );

  const childRole = { agentId: common.agentId, role: 'coordinator' };
  assert.equal(characterRoleForAgent(childRole), 'specialist');
  assert.equal(
    robotSpriteFrameFor({
      ...common,
      role: childRole.role,
      status: 'running',
      actionKind: '',
    }),
    4,
  );
  assert.equal(
    robotSpriteFrameFor({
      ...common,
      agentId: 'aro-coordinator',
      role: 'coordinator',
      status: 'running',
      actionKind: '',
    }),
    4,
    'Aro uses the running asset without a coordinator-specific fallback',
  );
});

test('explicit subagent identity preserves movement despite a coordinator role value', {
  timeout: 2_000,
}, (t) => {
  const office = createLifecycleOffice(t);
  office.update([{
    agentId: 'moving-subagent',
    name: 'Moving Subagent',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'running',
    domain: 'Code',
  }]);

  const record = office.agents.get('moving-subagent');
  assert.equal(characterRoleForAgent(record.agent), 'specialist');
  assert.ok(record.movement);
  assert.equal(record.movement.phase, 'dispatch-outbound');
  const frame = robotSpriteFrameFor({
    presence: record.presence,
    status: record.status,
    moving: true,
    now: record.presence.startedAt + AGENT_PRESENCE_DURATION_MS,
    reducedMotion: false,
    agentId: record.agent.agentId,
    role: record.agent.role,
    actionKind: record.actionKind,
    actionStartedAt: record.actionStartedAt,
    movement: record.movement,
  });
  assert.ok(frame >= 8 && frame <= 39);
});

test('Aro dispatch activity uses the task-executing sprite and canonical frame', {
  timeout: 2_000,
}, (t) => {
  const office = createLifecycleOffice(t, true);
  office.update([{
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'running',
    task: 'Dispatch specialist',
    activityHistory: [{ kind: 'agent', text: 'Dispatch specialist' }],
  }]);

  const record = office.agents.get('aro');
  assert.equal(record.actionKind, 'task-executing');
  assert.equal(actionFrameForKind(record.actionKind), 4);
  const frame = robotSpriteFrameFor({
    presence: record.presence,
    status: record.status,
    moving: false,
    now: record.actionStartedAt,
    reducedMotion: true,
    agentId: record.agent.agentId,
    role: record.agent.role,
    actionKind: record.actionKind,
    actionStartedAt: record.actionStartedAt,
  });
  assert.equal(frame, 4);
  assert.equal(
    robotCellGeometryFor(record.agent.role, frame).asset,
    'robot-task-executing-sprites.png',
  );
  assert.notEqual(frame, actionFrameForKind('edit'));
});

test('workflow office sequences action frames and restarts on action changes', () => {
  for (const [kind, sequence] of Object.entries(ROBOT_ACTION_FRAME_SEQUENCES)) {
    assert.deepEqual(actionFrameSequenceForKind(kind), sequence);
    for (const [index, frame] of sequence.entries()) {
      const startedAt = 1_000;
      assert.equal(
        robotFrameFor(
          'running',
          false,
          startedAt + index * ROBOT_ACTION_FRAME_STEP_MS,
          false,
          'specialist',
          kind,
          startedAt,
        ),
        frame,
      );
    }
    assert.equal(
      robotFrameFor(
        'running',
        false,
        50_000,
        true,
        'specialist',
        kind,
        1_000,
      ),
      sequence[0],
      `${kind} reduced-motion action must remain on its canonical frame`,
    );
  }

  const firstAction = robotFrameFor(
    'running',
    false,
    2_000 + ROBOT_ACTION_FRAME_STEP_MS * 2,
    false,
    'specialist',
    'search',
    2_000,
  );
  const restartedAction = robotFrameFor(
    'running',
    false,
    2_000 + ROBOT_ACTION_FRAME_STEP_MS * 2,
    false,
    'specialist',
    'read',
    2_000 + ROBOT_ACTION_FRAME_STEP_MS * 2,
  );
  assert.equal(firstAction, ROBOT_ACTION_FRAME_SEQUENCES.search[2]);
  assert.equal(restartedAction, ROBOT_ACTION_FRAME_SEQUENCES.read[0]);
  assert.equal(restartedAction, actionFrameForKind('read'));
  assert.equal(
    robotFrameFor(
      'running',
      true,
      2_360,
      false,
      'specialist',
      'terminal',
      2_000,
    ),
      13,
    'movement must continue to override action sequencing',
  );
});

test('workflow office uses integrated action sprites as the only task-state representation', async () => {
  for (const relativePath of [
    '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js',
    '../.github/extensions/aro-agent-monitor/assets/office.js',
  ]) {
    const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /#drawStateGlyph\s*\(/);
    assert.doesNotMatch(source, /this\.#drawStateGlyph\s*\(/);
    assert.match(source, /TASK_EXECUTING/);
    assert.match(source, /CHARACTER_WALKING/);
    assert.match(source, /actionKind:\s*activityKindForAgent/);
    assert.match(source, /robotFrameFor\(/);
    assert.doesNotMatch(source, /robot-(?:sprites|action-sprites|status-sprites)\.png/);
    assert.doesNotMatch(source, /sprite\.columns\s*\|\|\s*ROBOT_FRAME_COUNT/);
    assert.doesNotMatch(source, /#drawProceduralRobot/);
    for (const kind of ['search', 'read', 'edit', 'terminal', 'review', 'attention']) {
      assert.match(source, new RegExp(`\\b${kind}:`));
    }
  }
});

test('workflow office hologram scan transitions reverse cleanly during interrupted recovery', () => {
  const entered = transitionAgentPresence(null, 'entering', 1_000);
  const entering = agentPresenceAt(entered, 1_160);
  assert.equal(entering.scanDirection, 'in');
  assert.ok(entering.scanProgress > 0 && entering.scanProgress < 1);

  const exited = transitionAgentPresence(entered, 'exiting', 1_160);
  const exiting = agentPresenceAt(exited, 1_200);
  assert.equal(exiting.scanDirection, 'out');
  assert.ok(exiting.scanProgress > 0 && exiting.scanProgress < entering.scanProgress);

  const recovered = transitionAgentPresence(exited, 'entering', 1_200);
  assert.equal(recovered.phase, 'entering');
  assert.equal(agentPresenceAt(recovered, 1_200).scanProgress, exiting.scanProgress);
  assert.equal(agentPresenceAt(recovered, 1_520).scanProgress, 1);
  assert.equal(agentPresenceAt(recovered, 1_520).complete, true);

  const reducedEnter = transitionAgentPresence(null, 'entering', 2_000, true);
  assert.deepEqual(agentPresenceAt(reducedEnter, 2_000, true), {
    phase: 'present',
    progress: 1,
    opacity: 1,
    scanProgress: 1,
    scanDirection: 'in',
    offsetY: 0,
    scale: 1,
    complete: true,
  });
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

test('workflow office reserves the 1.18 enlargement for sprites only', () => {
  assert.equal(CHARACTER_RENDER_SCALE, 1.18);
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
  assert.deepEqual(agentChatBubbleDimensionsFor(['Unchanged UI'], 1), {
    width: 255,
    height: 18,
  });
});

test('character scale derives sprite, feet, anchor, obstacle, and hit geometry', () => {
  const visible = { x: 0, y: 0, width: ROBOT_CELL_WIDTH, height: ROBOT_CELL_HEIGHT };
  const body = { x: 64, y: 16, width: 632, height: 992 };
  const x = 700;
  const y = 1000;
  const base = spriteBodyDestinationFor(
    visible,
    body,
    x,
    y,
    ROBOT_BODY_DESTINATION_HEIGHT,
    body.height,
  );
  const enlarged = spriteBodyDestinationFor(
    visible,
    body,
    x,
    y,
    ROBOT_BODY_DESTINATION_HEIGHT,
    body.height,
    CHARACTER_RENDER_SCALE,
  );
  const approximatelyEqual = (actual, expected) =>
    assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} !== ${expected}`);

  approximatelyEqual(enlarged.scale, base.scale * CHARACTER_RENDER_SCALE);
  approximatelyEqual(enlarged.width, base.width * CHARACTER_RENDER_SCALE);
  approximatelyEqual(enlarged.height, base.height * CHARACTER_RENDER_SCALE);
  approximatelyEqual(enlarged.body.width, base.body.width * CHARACTER_RENDER_SCALE);
  approximatelyEqual(enlarged.body.height, base.body.height * CHARACTER_RENDER_SCALE);
  assert.equal(enlarged.body.left + enlarged.body.width / 2, x);
  assert.equal(enlarged.body.top + enlarged.body.height, y);
  for (const role of ['coordinator', 'judge', 'specialist']) {
    assert.deepEqual(
      characterFeetAnchorFor(role, x, y, 1),
      { x, y },
    );
    const unscaledBubble = agentChatBubbleAnchorFor(role, x, y);
    assert.deepEqual(agentChatBubbleAnchorFor(role, x, y, 1), unscaledBubble);
  }

  const obstacle = agentSpriteObstacleFor({
    left: enlarged.left,
    top: enlarged.top,
    right: enlarged.left + enlarged.width,
    bottom: enlarged.top + enlarged.height,
  });
  assert.deepEqual(obstacle, {
    left: enlarged.left,
    top: enlarged.top,
    right: enlarged.left + enlarged.width,
    bottom: enlarged.top + enlarged.height,
  });

  const hit = agentHitAreaFor(x, y, 'specialist');
  assert.equal(hit.x + hit.width / 2, x);
  approximatelyEqual(hit.width, 120);
  approximatelyEqual(hit.y, y - 95);
  approximatelyEqual(
    hit.y + hit.height,
    y + 50 * labelScaleForAgent('specialist', y),
  );
});

test('enlarged character geometry stays inside the narrow domain-pad crop', () => {
  assert.equal(ROBOT_BODY_DESTINATION_HEIGHT, 92);
  assert.equal(DOMAIN_AREA_RADIUS, 75);
  assert.equal(DOMAIN_PAD_AGENT_RADIUS, 64);
  const visible = { x: 0, y: 0, width: ROBOT_CELL_WIDTH, height: ROBOT_CELL_HEIGHT };
  const body = { x: 64, y: 16, width: 632, height: 992 };

  for (const [centerX, centerY] of DOMAIN_PAD_CENTERS) {
    for (const xOffset of [-DOMAIN_PAD_AGENT_RADIUS, DOMAIN_PAD_AGENT_RADIUS]) {
      for (const yOffset of [-DOMAIN_PAD_AGENT_RADIUS, DOMAIN_PAD_AGENT_RADIUS]) {
        const anchor = { x: centerX + xOffset, y: centerY + yOffset };
        const destination = spriteBodyDestinationFor(
          visible,
          body,
          anchor.x,
          anchor.y,
          ROBOT_BODY_DESTINATION_HEIGHT,
          body.height,
          CHARACTER_RENDER_SCALE,
        );
        const hit = agentHitAreaFor(anchor.x, anchor.y, 'specialist');
        assert.ok(destination.left >= OFFICE_WORKING_AREA_CROP.left);
        assert.ok(destination.left + destination.width <= OFFICE_WORKING_AREA_CROP.right);
        assert.ok(destination.top >= OFFICE_WORKING_AREA_CROP.top);
        assert.ok(
          destination.top + destination.height <= OFFICE_WORKING_AREA_CROP.bottom,
        );
        assert.ok(hit.x >= OFFICE_WORKING_AREA_CROP.left);
        assert.ok(hit.x + hit.width <= OFFICE_WORKING_AREA_CROP.right);
        assert.ok(hit.y >= OFFICE_WORKING_AREA_CROP.top);
        assert.ok(hit.y + hit.height <= OFFICE_WORKING_AREA_CROP.bottom);
      }
    }
  }
});

test('workflow office uses exact sprite cells and preserves role action effect geometry', () => {
  assert.equal(ROBOT_CELL_WIDTH, 768);
  assert.equal(ROBOT_CELL_HEIGHT, 1024);
  assert.equal(ROBOT_SHEET_WIDTH, 3072);
  assert.equal(ROBOT_SHEET_HEIGHT, 3072);
  for (const [role, row] of [['coordinator', 0], ['judge', 1], ['specialist', 2]]) {
    for (let frame = 0; frame < ROBOT_FRAME_COUNT; frame += 1) {
      const descriptor = ROBOT_FRAME_DESCRIPTORS[frame];
      assert.deepEqual(robotCellGeometryFor(role, frame), {
        asset: descriptor.asset,
        column: descriptor.column,
        left: descriptor.column * 768,
        top: row * 1024,
        width: 768,
        height: 1024,
      });
    }
  }
  assert.equal(robotCellGeometryFor('unknown', 2).top, 2048);
  assert.deepEqual(
    Object.values(ROBOT_ACTION_FRAMES),
    [4, 70, 40, 46, 46, 52, 52, 58, 58, 64, 64],
  );
  const visible = { x: 12, y: 24, width: 119, height: 220 };
  const body = { x: 20, y: 24, width: 96, height: 220 };
  const destination = spriteBodyDestinationFor(visible, body, 700, 1000);
  assert.equal(destination.scale, 92 / body.height);
  assert.equal(destination.body.left + destination.body.width / 2, 700);
  assert.equal(destination.body.top + destination.body.height, 1000);
  assert.equal(
    destination.width - destination.body.width,
    (visible.width - body.width) * (92 / body.height),
  );
});

function createLifecycleOffice(t, reducedMotion = false, assetsReady = true) {
  const originalWindow = globalThis.window;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  const alphaStack = [];
  const context = new Proxy(
    {
      globalAlpha: 1,
      spriteRobotAlphas: [],
      spriteRobotDestinations: [],
      connectorAlphas: [],
      parentChildConnectorAlphas: [],
      fillRects: [],
      createLinearGradient: () => ({ addColorStop() {} }),
      measureText: (value) => ({ width: String(value).length * 6 }),
      fillRect(x, y, width, height) {
        this.fillRects.push({
          x,
          y,
          width,
          height,
          color: this.fillStyle,
          alpha: this.globalAlpha,
        });
      },
      save() {
        alphaStack.push(this.globalAlpha);
      },
      restore() {
        this.globalAlpha = alphaStack.pop() ?? 1;
      },
      drawImage(...args) {
        if (args.length === 9) {
          this.spriteRobotAlphas.push(this.globalAlpha);
          this.spriteRobotDestinations.push({
            width: args[7],
            height: args[8],
          });
        }
      },
      stroke() {
        if (this.strokeStyle === '#ef8db0' || this.strokeStyle === '#8de8df') {
          this.connectorAlphas.push(this.globalAlpha);
        }
        if (this.strokeStyle === '#7fdcff') {
          this.parentChildConnectorAlphas.push(this.globalAlpha);
        }
      },
    },
    { get: (target, property) => target[property] ?? (() => {}) },
  );
  const canvas = {
    width: 0,
    height: 0,
    attributes: new Map(),
    getContext: () => context,
    getBoundingClientRect: () => ({ width: 1024, height: 1024 }),
    addEventListener() {},
    setAttribute(name, value) {
      this.attributes.set(name, value);
    },
  };
  globalThis.window = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: reducedMotion, addEventListener() {} }),
  };
  globalThis.ResizeObserver = class {
    observe() {}
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalResizeObserver === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = originalResizeObserver;
    if (originalRequestAnimationFrame === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    if (originalCancelAnimationFrame === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });
  const office = new WorkflowOffice(canvas);
  if (assetsReady) {
    office.backgroundImage = {};
    populateRobotSpriteAssets(office);
  }
  return office;
}

function populateRobotSpriteAssets(
  office,
  visible = Object.freeze({ x: 0, y: 0, width: 20, height: 40 }),
  body = Object.freeze({ x: 2, y: 0, width: 16, height: 40 }),
) {
  office.robotSpriteAssets.clear();
  for (const specification of ROBOT_SPRITE_ASSETS) {
    const frameCount = specification.columns * ROBOT_ROW_COUNT;
    office.robotSpriteAssets.set(specification.asset, {
      image: {},
      columns: specification.columns,
      bounds: Array(frameCount).fill(visible),
      bodyBounds: Array(frameCount).fill(body),
    });
  }
  office.robotSprite = { assets: office.robotSpriteAssets };
}

test('workflow office applies the 1.18 scale to sprite dimensions only', (t) => {
  const office = createLifecycleOffice(t);
  office.update([{
    agentId: 'sprite-only-scale',
    name: 'Sprite Scale Worker',
    role: 'specialist',
    stage: 'implementation',
    status: 'running',
  }]);
  const record = office.agents.get('sprite-only-scale');
  office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS);

  assert.equal(record.renderFrame.renderScale, 1);
  assert.equal(record.renderFrame.spriteRenderScale, CHARACTER_RENDER_SCALE);
  assert.deepEqual(
    agentChatBubbleDimensionsFor(['Sprite-only scale'], record.renderFrame.renderScale),
    { width: 255, height: 18 },
  );
  const destination = office.context.spriteRobotDestinations.at(-1);
  assert.ok(destination);
  assert.ok(Math.abs(
    destination.height
    - ROBOT_BODY_DESTINATION_HEIGHT * CHARACTER_RENDER_SCALE
  ) < 1e-12);
  assert.ok(Math.abs(
    destination.width / destination.height - 20 / 40
  ) < 1e-12);
});

test('workflow office treats stopped and both cancelled spellings as authoritative over stale running agents', (t) => {
  for (const terminalState of ['stopped', 'cancelled', 'canceled']) {
    const office = createLifecycleOffice(t);
    const agent = {
      agentId: `stale-worker-${terminalState}`,
      name: 'Stale Worker',
      role: 'specialist',
      stage: 'running',
      status: 'running',
      task: 'Editing the current file',
      detail: 'Edit office.js',
      domain: 'Code',
    };
    office.update([agent], undefined, 'running');
    const record = office.agents.get(agent.agentId);
    office.draw(1_000);
    const movingPosition = { x: record.x, y: record.y };

    office.update([agent], undefined, terminalState);
    office.draw(2_000);

    assert.equal(office.sessionState, 'cancelled');
    assert.equal(record.status, 'cancelled');
    assert.equal(record.agent.status, 'cancelled');
    assert.equal(characterRenderModeFor(record.agent.status, false, record.actionKind), '');
    assert.equal(record.x, movingPosition.x);
    assert.equal(record.y, movingPosition.y);
  }
});

test('workflow office renders Aro running history as a scaled overhead stack', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const office = createLifecycleOffice(t, true);
  office.update([{
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'running',
    status: 'running',
    task: 'Coordinate agent workflow',
    detail: 'Route request',
    activityHistory: [
      {
        kind: 'read',
        text: 'Read model policy',
        completed: true,
      },
      {
        kind: 'agent',
        text: 'Route request',
      },
    ],
  }]);

  const record = office.agents.get('aro');
  assert.ok(record);
  assert.equal(office.bubbleAreas.length, 1);
  assert.ok(
    Math.abs(
      office.bubbleAreas[0].right - office.bubbleAreas[0].left
      - 255
    ) < 1e-12,
  );
  assert.ok(
    Math.abs(
      office.bubbleAreas[0].bottom - office.bubbleAreas[0].top
      - 36
    ) < 1e-12,
  );
  assert.deepEqual(
    overheadAgentActionEntries(
      record.agent,
      record.actionLog,
      performance.now(),
    ).map(({ text }) => text),
    ['Read 1 file', 'Route request'],
  );
});

test('workflow office retains the idle coordinator and expires worker roles once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const office = createLifecycleOffice(t, true);
  const coordinator = {
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'idle',
  };
  const workers = ['judge', 'specialist'].map((role) => ({
    agentId: `idle-${role}`,
    name: `Idle ${role}`,
    role,
    stage: 'dispatch',
    status: 'idle',
  }));
  const agents = [coordinator, ...workers];

  office.update(agents);
  const episodes = new Map(workers.map(({ agentId }) => {
    const record = office.agents.get(agentId);
    assert.equal(record.idleDeadline - record.idleStartedAt, IDLE_RETENTION_MS);
    return [agentId, {
      idleStartedAt: record.idleStartedAt,
      idleDeadline: record.idleDeadline,
      idleTimer: record.idleTimer,
    }];
  }));
  const coordinatorRecord = office.agents.get(coordinator.agentId);
  assert.equal(coordinatorRecord.idleStartedAt, null);
  assert.equal(coordinatorRecord.idleDeadline, null);
  assert.equal(coordinatorRecord.idleTimer, null);

  t.mock.timers.tick(IDLE_RETENTION_MS - 1);
  office.update(agents.map((agent) => ({ ...agent })));
  for (const [agentId, episode] of episodes) {
    const record = office.agents.get(agentId);
    assert.equal(record.idleStartedAt, episode.idleStartedAt);
    assert.equal(record.idleDeadline, episode.idleDeadline);
    assert.equal(record.idleTimer, episode.idleTimer);
  }

  t.mock.timers.tick(1);
  assert.equal(office.agents.size, 1);
  assert.equal(office.agents.has(coordinator.agentId), true);
  assert.equal(office.expiredIdleAgentIds.size, workers.length);
  office.update(agents.map((agent) => ({ ...agent })));
  assert.equal(
    office.agents.size,
    1,
    'an expired worker idle snapshot must stay suppressed while Aro remains visible',
  );
  assert.equal(office.agents.has(coordinator.agentId), true);
});

test('workflow office progressively fades idle workers after 30 seconds and restores them', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = 1_000;
  t.mock.method(performance, 'now', () => clock);
  const office = createLifecycleOffice(t);
  const coordinator = {
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'idle',
  };
  const worker = {
    agentId: 'idle-worker-progressive',
    name: 'Progressive Idle Worker',
    role: 'specialist',
    stage: 'dispatch',
    status: 'idle',
  };

  office.update([coordinator, worker]);
  const firstRecord = office.agents.get(worker.agentId);
  office.draw(firstRecord.presence.startedAt + AGENT_PRESENCE_DURATION_MS);

  clock += IDLE_RETENTION_MS - 1;
  t.mock.timers.tick(IDLE_RETENTION_MS - 1);
  assert.equal(office.agents.has(worker.agentId), true);
  assert.equal(firstRecord.presence.phase, 'entering');

  clock += 1;
  t.mock.timers.tick(1);
  const exit = firstRecord.presence;
  assert.equal(exit.phase, 'exiting');
  assert.equal(exit.durationMs, AGENT_PRESENCE_DURATION_MS);
  assert.equal(office.agents.has(worker.agentId), true);
  assert.equal(office.agents.has(coordinator.agentId), true);
  assert.equal(office.expiredIdleAgentIds.has(worker.agentId), true);

  office.draw(exit.startedAt + AGENT_PRESENCE_DURATION_MS / 2);
  assert.equal(firstRecord.renderFrame.opacity, 0.5);
  assert.ok(firstRecord.renderFrame.renderScale < 1);
  assert.equal(office.agents.has(worker.agentId), true);

  clock = exit.startedAt + AGENT_PRESENCE_DURATION_MS;
  office.draw(clock);
  assert.equal(office.agents.has(worker.agentId), false);
  assert.equal(office.agents.has(coordinator.agentId), true);

  office.update([coordinator, { ...worker, status: 'running' }]);
  const reappeared = office.agents.get(worker.agentId);
  assert.notEqual(reappeared, firstRecord);
  assert.equal(reappeared.presence.phase, 'entering');
  assert.equal(office.expiredIdleAgentIds.has(worker.agentId), false);
  office.draw(reappeared.presence.startedAt + AGENT_PRESENCE_DURATION_MS / 2);
  assert.equal(reappeared.renderFrame.opacity, 0.5);
});

test('workflow office cancels idle episodes on non-idle transitions and restarts after omission', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const office = createLifecycleOffice(t, true);
  const transitions = ['running', 'completed', 'failed', 'cancelled'];
  const idleAgents = transitions.map((status, index) => ({
    agentId: `idle-transition-${status}`,
    name: `Idle Transition ${index}`,
    role: ['judge', 'specialist'][index % 2],
    stage: 'dispatch',
    status: 'idle',
  }));
  office.update(idleAgents);
  const firstEpisodes = new Map(
    idleAgents.map(({ agentId }) => {
      const record = office.agents.get(agentId);
      return [agentId, { record, idleTimer: record.idleTimer }];
    }),
  );

  office.update(idleAgents.map((agent, index) => ({
    ...agent,
    status: transitions[index],
  })));
  for (const agent of idleAgents) {
    const { record } = firstEpisodes.get(agent.agentId);
    assert.equal(record.idleStartedAt, null);
    assert.equal(record.idleDeadline, null);
    assert.equal(record.idleTimer, null);
  }
  t.mock.timers.tick(IDLE_RETENTION_MS);
  assert.equal(
    office.agents.size,
    idleAgents.length - 1,
    'the existing reduced-motion cancelled exit still removes immediately',
  );

  const restartedAgent = {
    ...idleAgents[0],
    status: 'idle',
  };
  office.update([restartedAgent]);
  const restarted = office.agents.get(restartedAgent.agentId);
  assert.notEqual(
    restarted.idleTimer,
    firstEpisodes.get(restartedAgent.agentId).idleTimer,
  );
  t.mock.timers.tick(IDLE_RETENTION_MS);
  assert.equal(office.agents.has(restartedAgent.agentId), false);

  office.update([]);
  assert.equal(office.expiredIdleAgentIds.has(restartedAgent.agentId), false);
  office.update([restartedAgent]);
  assert.equal(office.agents.has(restartedAgent.agentId), true);
  assert.notEqual(office.agents.get(restartedAgent.agentId).idleTimer, null);
});

test('workflow office expires completed overhead activity under reduced motion and keeps running', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const office = createLifecycleOffice(t, true);
  office.update([
    {
      agentId: 'worker-expiry',
      name: 'Expiry Worker',
      role: 'specialist',
      stage: 'done',
      status: 'completed',
      activityHistory: [{
        kind: 'edit',
        text: 'Edit office activity stack',
        completed: true,
      }],
    },
    {
      agentId: 'worker-running',
      name: 'Running Worker',
      role: 'coordinator',
      stage: 'implementation',
      status: 'running',
      activityHistory: [{
        kind: 'terminal',
        text: 'Run monitor tests',
      }],
    },
  ]);

  assert.equal(office.bubbleAreas.length, 2);
  t.mock.timers.tick(ACTION_LABEL_DURATION_MS - 1);
  assert.equal(office.bubbleAreas.length, 2);
  t.mock.timers.tick(1);
  assert.equal(office.bubbleAreas.length, 1);
  assert.equal(
    overheadAgentActionEntries(
      office.agents.get('worker-running').agent,
      office.agents.get('worker-running').actionLog,
      ACTION_LABEL_DURATION_MS,
    ).length,
    1,
  );
});

test('workflow office resets animation time when an agent action changes', {
  timeout: 2_000,
}, (t) => {
  const office = createLifecycleOffice(t);
  const agent = {
    agentId: 'worker-action-reset',
    role: 'specialist',
    stage: 'implementation',
    status: 'running',
    activityHistory: [{ kind: 'search', text: 'Search source one' }],
  };
  office.update([agent]);
  const record = office.agents.get(agent.agentId);
  const unchangedStart = record.actionStartedAt;
  office.update([agent]);
  assert.equal(record.actionStartedAt, unchangedStart);

  record.actionStartedAt = 10;
  office.update([{
    ...agent,
    activityHistory: [{ kind: 'read', text: 'Read source two' }],
  }]);
  assert.equal(record.actionKind, 'read');
  assert.ok(record.actionStartedAt > 10);
  assert.equal(
    robotSpriteFrameFor({
      presence: Object.freeze({
        phase: 'present',
        startedAt: record.presence.startedAt,
        durationMs: 0,
        from: 1,
        to: 1,
      }),
      status: record.status,
      moving: false,
      now: record.actionStartedAt,
      reducedMotion: false,
      agentId: record.agent.agentId,
      role: record.agent.role,
      actionKind: record.actionKind,
      actionStartedAt: record.actionStartedAt,
      movement: record.movement,
    }),
    actionFrameForKind('read'),
  );
});

test('workflow office presence eases at 0/160/320ms and resumes interrupted exits', () => {
  const enter = transitionAgentPresence(null, 'entering', 0);
  assert.deepEqual(agentPresenceAt(enter, 0), {
    phase: 'entering',
    progress: 0,
    opacity: 0,
    scanProgress: 0,
    scanDirection: 'in',
    offsetY: AGENT_PRESENCE_OFFSET_PX,
    scale: AGENT_PRESENCE_MIN_SCALE,
    complete: false,
  });
  assert.equal(agentPresenceAt(enter, 160).opacity, 0.5);
  assert.equal(agentPresenceAt(enter, 160).offsetY, AGENT_PRESENCE_OFFSET_PX / 2);
  assert.equal(agentPresenceAt(enter, 160).scale, 0.96);
  assert.equal(agentPresenceAt(enter, 320).opacity, 1);
  assert.equal(agentPresenceAt(enter, 320).complete, true);
  assert.equal(transitionAgentPresence(enter, 'entering', 160), enter);

  const exit = transitionAgentPresence({
    ...enter,
    phase: 'present',
    from: 1,
    to: 1,
  }, 'exiting', 0);
  assert.equal(agentPresenceAt(exit, 0).opacity, 1);
  assert.equal(agentPresenceAt(exit, 160).opacity, 0.5);
  assert.equal(agentPresenceAt(exit, 160).offsetY, AGENT_PRESENCE_OFFSET_PX / 2);
  assert.equal(agentPresenceAt(exit, 160).scale, 0.96);
  assert.equal(agentPresenceAt(exit, 320).opacity, 0);
  assert.equal(agentPresenceAt(exit, 320).complete, true);
  assert.equal(transitionAgentPresence(exit, 'exiting', 160), exit);
  const resumed = transitionAgentPresence(exit, 'entering', 160);
  assert.equal(resumed.durationMs, AGENT_PRESENCE_DURATION_MS);
  assert.equal(agentPresenceAt(resumed, 160).opacity, 0.5);
  assert.equal(agentPresenceAt(resumed, 320).opacity, 0.75);
  assert.equal(agentPresenceAt(resumed, 480).opacity, 1);
});

test('workflow office presence samples remain monotonic with balanced scale and motion', () => {
  const present = Object.freeze({
    phase: 'present',
    startedAt: 0,
    durationMs: 0,
    from: 1,
    to: 1,
  });
  for (const step of [16, 24, 32, 40]) {
    const entering = transitionAgentPresence(null, 'entering', 0);
    const exiting = transitionAgentPresence(present, 'exiting', 0);
    assert.equal(entering.durationMs, AGENT_PRESENCE_DURATION_MS);
    assert.equal(exiting.durationMs, AGENT_PRESENCE_DURATION_MS);
    const samples = [0];
    for (let elapsed = step; elapsed < AGENT_PRESENCE_DURATION_MS; elapsed += step) {
      samples.push(elapsed);
    }
    samples.push(AGENT_PRESENCE_DURATION_MS);
    const enterStates = samples.map((elapsed) => agentPresenceAt(entering, elapsed));
    const exitStates = samples.map((elapsed) => agentPresenceAt(exiting, elapsed));
    for (let index = 1; index < samples.length; index += 1) {
      assert.ok(enterStates[index].opacity >= enterStates[index - 1].opacity);
      assert.ok(enterStates[index].offsetY <= enterStates[index - 1].offsetY);
      assert.ok(enterStates[index].scale >= enterStates[index - 1].scale);
      assert.ok(exitStates[index].opacity <= exitStates[index - 1].opacity);
      assert.ok(exitStates[index].offsetY >= exitStates[index - 1].offsetY);
      assert.ok(exitStates[index].scale <= exitStates[index - 1].scale);
    }
    assert.equal(enterStates[0].scale, AGENT_PRESENCE_MIN_SCALE);
    assert.equal(enterStates.at(-1).scale, 1);
    assert.equal(exitStates[0].scale, 1);
    assert.equal(exitStates.at(-1).scale, AGENT_PRESENCE_MIN_SCALE);
  }
});

test('cancelled agents scan out in place without entering walking mode', (t) => {
  const office = createLifecycleOffice(t);
  const agent = {
    agentId: 'worker-cancelled-in-place',
    role: 'specialist',
    stage: 'implementation',
    status: 'running',
  };
  office.update([agent]);
  const record = office.agents.get(agent.agentId);
  record.x = 410;
  record.y = 620;
  record.movement.x = 410;
  record.movement.y = 620;
  record.presence = transitionAgentPresence(null, 'present', record.presence.startedAt);
  office.update([{ ...agent, status: 'cancelled' }]);
  assert.equal(record.x, 410);
  assert.equal(record.y, 620);
  assert.equal(record.presence.phase, 'exiting');
  assert.equal(robotLifecycleFrameFor(record.presence, record.presence.startedAt), 98);
  office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS / 2);
  assert.equal(record.x, 410);
  assert.equal(record.y, 620);
  assert.equal(characterRenderModeFor('cancelled', false, 'read'), '');
  assert.deepEqual(Object.keys(CHARACTER_RENDER_MODE), ['TASK_EXECUTING', 'CHARACTER_WALKING']);
  assert.ok(
    Math.max(...ROBOT_ACTION_FRAME_SEQUENCES.terminal)
      < Math.min(...Array.from({ length: 8 }, (_, index) => index + 90)),
  );
  office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS);
  assert.equal(office.agents.has(agent.agentId), false);
});

test('cancelled Aro remains present, stationary, and fully opaque', {
  timeout: 2_000,
}, (t) => {
  const office = createLifecycleOffice(t);
  const agent = {
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'running',
    status: 'running',
  };
  office.update([agent]);
  const record = office.agents.get(agent.agentId);
  office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS);
  const x = record.x;
  const y = record.y;

  office.update([{
    ...agent,
    stage: 'review',
    status: 'cancelled',
  }]);
  office.update([]);
  const cancelledAt = record.presence.startedAt;
  office.draw(cancelledAt + AGENT_PRESENCE_DURATION_MS * 2);

  assert.equal(office.agents.get(agent.agentId), record);
  assert.equal(record.status, 'cancelled');
  assert.equal(record.presence.phase, 'present');
  assert.equal(record.presence.durationMs, 0);
  assert.equal(record.x, x);
  assert.equal(record.y, y);
  assert.equal(record.renderFrame.opacity, 1);
  assert.equal(record.renderFrame.renderScale, 1);
  assert.equal(record.renderFrame.spriteRenderScale, CHARACTER_RENDER_SCALE);
  assert.equal(office.context.spriteRobotAlphas.at(-1), 1);
});

test('workflow office does not create ambient cross-domain collaboration links', (t) => {
  const office = createLifecycleOffice(t);
  const coordinator = {
    agentId: 'coordinator-connector',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'running',
    domain: 'Docs',
  };
  const specialist = {
    agentId: 'worker-connector',
    role: 'specialist',
    stage: 'dispatch',
    status: 'running',
    domain: 'Code',
  };
  office.update([coordinator, specialist]);
  const specialistRecord = office.agents.get(specialist.agentId);
  office.draw(specialistRecord.presence.startedAt + 160);
  assert.equal(office.context.connectorAlphas.length, 0);
  assert.ok(
    Math.abs(
      agentConnectorOpacity(
        office.agents.get(coordinator.agentId),
        specialistRecord,
        specialistRecord.presence.startedAt + 160,
      ) - 0.5,
    ) < 1e-12,
  );

  for (const record of [office.agents.get(coordinator.agentId), specialistRecord]) {
    record.presence = Object.freeze({
      phase: 'present',
      startedAt: record.presence.startedAt,
      durationMs: 0,
      from: 1,
      to: 1,
    });
  }
  office.update([coordinator]);
  const exiting = specialistRecord.presence;
  office.draw(exiting.startedAt + 160);
  assert.equal(office.agents.has(specialist.agentId), true);
  assert.equal(office.context.connectorAlphas.length, 0);
  office.draw(exiting.startedAt + AGENT_PRESENCE_DURATION_MS);
  assert.equal(office.agents.has(specialist.agentId), false);
  assert.equal(office.context.connectorAlphas.length, 0);

  office.update([coordinator, specialist]);
  const reappeared = office.agents.get(specialist.agentId);
  assert.notEqual(reappeared, specialistRecord);
  assert.equal(reappeared.presence.phase, 'entering');
  office.draw(reappeared.presence.startedAt + 160);
  assert.equal(office.context.connectorAlphas.length, 0);
});

test('workflow office draws parent-child connectors without changing child role placement', (t) => {
  const office = createLifecycleOffice(t);
  const parent = {
    agentId: 'parent-agent',
    name: 'Parent',
    role: 'coordinator',
    stage: 'running',
    status: 'running',
  };
  const child = {
    agentId: 'child-agent',
    name: 'Child Specialist',
    parentAgentId: parent.agentId,
    role: 'specialist',
    stage: 'running',
    status: 'running',
    domain: 'Code',
  };
  office.update([parent, child]);
  const parentRecord = office.agents.get(parent.agentId);
  const childRecord = office.agents.get(child.agentId);
  office.draw(childRecord.presence.startedAt + 160);

  assert.deepEqual(
    parentChildAgentConnections([...office.agents.values()]),
    [{ parent: parentRecord, child: childRecord }],
  );
  assert.ok(
    Math.abs(office.context.parentChildConnectorAlphas.at(-1) - 0.5) < 1e-12,
  );
  assert.equal(childRecord.agent.role, 'specialist');
  assert.notEqual(childRecord.target.x, parentRecord.target.x);
  assert.notEqual(childRecord.target.y, parentRecord.target.y);
});

test('workflow office retains omitted agents until exit then cleans records selection and hit tests', (t) => {
  const office = createLifecycleOffice(t);
  const agent = {
    agentId: 'worker-lifecycle',
    name: 'Lifecycle Worker',
    role: 'coordinator',
    stage: 'route',
    status: 'running',
  };
  office.update([agent]);
  const record = office.agents.get(agent.agentId);
  const enteredAt = record.presence.startedAt;
  office.draw(enteredAt);
  assert.equal(record.renderFrame.opacity, 0);
  assert.equal(office.hitAreas.length, 0);
  office.draw(enteredAt + 160);
  assert.ok(Math.abs(record.renderFrame.opacity - 0.5) < 1e-12);
  assert.ok(
    Math.abs(
      record.renderFrame.renderScale
      - 0.96
    ) < 1e-12,
  );
  assert.ok(
    Math.abs(
      record.renderFrame.y - (record.y + AGENT_PRESENCE_OFFSET_PX / 2)
    ) < 1e-12,
  );
  office.draw(enteredAt + AGENT_PRESENCE_DURATION_MS);
  assert.equal(record.renderFrame.opacity, 1);

  office.select(agent.agentId);
  office.update([]);
  const exit = office.agents.get(agent.agentId).presence;
  assert.equal(exit.phase, 'exiting');
  office.update([]);
  assert.equal(office.agents.get(agent.agentId).presence, exit);
  office.draw(exit.startedAt + 160);
  assert.equal(office.agents.size, 1);
  assert.equal(office.hitAreas.length, 1);
  office.draw(exit.startedAt + AGENT_PRESENCE_DURATION_MS);
  assert.equal(office.agents.size, 0);
  assert.equal(office.selectedId, '');
  assert.equal(office.hitAreas.length, 0);
});

test('workflow office applies one effective lifecycle alpha to PNG robot draws', (t) => {
  const agent = {
    agentId: 'worker-opacity',
    name: 'Opacity Worker',
    role: 'coordinator',
    stage: 'route',
    status: 'running',
  };
  const visible = { x: 0, y: 0, width: 20, height: 40 };
  const body = { x: 2, y: 0, width: 16, height: 40 };
  {
    const office = createLifecycleOffice(t);
    populateRobotSpriteAssets(office, visible, body);
    office.update([agent]);
    const record = office.agents.get(agent.agentId);
    const alphas = office.context.spriteRobotAlphas;
    for (let elapsed = 0; elapsed < AGENT_PRESENCE_DURATION_MS; elapsed += 32) {
      const now = record.presence.startedAt + elapsed;
      office.draw(now);
      const frame = robotLifecycleFrameFor(record.presence, now);
      const effectiveAlpha = alphas.at(-1) * robotLifecycleFrameBakedAlphaFor(frame);
      assert.ok(
        Math.abs(
          effectiveAlpha - agentPresenceAt(record.presence, now).opacity
        ) < 1e-12,
      );
    }

    record.presence = Object.freeze({
      phase: 'present',
      startedAt: record.presence.startedAt,
      durationMs: 0,
      from: 1,
      to: 1,
    });
    office.update([]);
    const exit = office.agents.get(agent.agentId).presence;
    for (let elapsed = 0; elapsed < AGENT_PRESENCE_DURATION_MS; elapsed += 40) {
      const now = exit.startedAt + elapsed;
      office.draw(now);
      const frame = robotLifecycleFrameFor(exit, now);
      const effectiveAlpha = alphas.at(-1) * robotLifecycleFrameBakedAlphaFor(frame);
      assert.ok(
        Math.abs(
          effectiveAlpha - agentPresenceAt(exit, now).opacity
        ) < 1e-12,
      );
    }
  }
});

test('workflow office compensates lifecycle PNG alpha at the 160ms midpoint', (t) => {
  const agent = {
    agentId: 'worker-opacity-midpoint',
    name: 'Opacity Midpoint Worker',
    role: 'specialist',
    stage: 'implementation',
    status: 'running',
  };
  const visible = { x: 0, y: 0, width: 20, height: 40 };
  const body = { x: 2, y: 0, width: 16, height: 40 };
  {
    const office = createLifecycleOffice(t);
    populateRobotSpriteAssets(office, visible, body);
    office.update([agent]);
    const record = office.agents.get(agent.agentId);
    const alphas = office.context.spriteRobotAlphas;
    const assertMidpoint = (presence) => {
      const now = presence.startedAt + 160;
      office.draw(now);
      const state = agentPresenceAt(presence, now);
      const frame = robotLifecycleFrameFor(presence, now);
      const bakedAlpha = robotLifecycleFrameBakedAlphaFor(frame);
      const effectiveAlpha = alphas.at(-1) * bakedAlpha;
      assert.ok(Math.abs(state.opacity - 0.5) < 1e-12);
      assert.equal(bakedAlpha, 5 / 8);
      assert.ok(Math.abs(effectiveAlpha - state.opacity) < 1e-12);
      assert.ok(
        Math.abs(alphas.at(-1) - 0.8) < 1e-12,
      );
    };
    assertMidpoint(record.presence);

    record.presence = Object.freeze({
      phase: 'present',
      startedAt: record.presence.startedAt,
      durationMs: 0,
      from: 1,
      to: 1,
    });
    office.update([]);
    assertMidpoint(office.agents.get(agent.agentId).presence);
  }
});

test('workflow office keeps Aro and specialist normal base character alpha at 1', (t) => {
  const visible = { x: 0, y: 0, width: 20, height: 40 };
  const body = { x: 2, y: 0, width: 16, height: 40 };
  for (const role of ['coordinator', 'specialist']) {
    const office = createLifecycleOffice(t);
    populateRobotSpriteAssets(office, visible, body);
    office.update([{
        agentId: `${role}-sprite-alpha`,
        name: role === 'coordinator' ? 'Aro' : 'Alpha Specialist',
        role,
        stage: role === 'coordinator' ? 'dispatch' : 'implementation',
        status: 'running',
      }]);
      const record = office.agents.values().next().value;
      office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS);
      const alphas = office.context.spriteRobotAlphas;
      assert.equal(record.renderFrame.opacity, 1);
      assert.equal(record.renderFrame.renderScale, 1);
      assert.equal(record.renderFrame.spriteRenderScale, CHARACTER_RENDER_SCALE);
      assert.equal(alphas.at(-1), 1);
  }
});

test('canonical and mirror office rendering have no fixed coordinator alpha factors', async () => {
  for (const relativePath of [
    '../com.github.copilot/extensions/aro-agent-monitor/assets/office.js',
    '../.github/extensions/aro-agent-monitor/assets/office.js',
  ]) {
    const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /0\.82/);
    assert.doesNotMatch(source, /Math\.sin\(progress \* Math\.PI\)\s*\*\s*0\.9/);
    assert.doesNotMatch(source, /#drawProceduralRobot|procedural robot/i);
    const robotSprite = source.slice(
      source.indexOf('  #drawRobotSprite('),
      source.indexOf('  #loadBackground('),
    );
    assert.match(
      robotSprite,
      /const bakedAlpha = robotLifecycleFrameBakedAlphaFor\(frame\)/,
    );
    assert.match(
      robotSprite,
      /context\.globalAlpha = inheritedAlpha \/ bakedAlpha/,
    );
    assert.match(source, /context\.globalAlpha = inheritedAlpha \* Math\.sin\(progress \* Math\.PI\)/);
  }
});

test('workflow office reappearance is unique and reduced motion prunes immediately', (t) => {
  const office = createLifecycleOffice(t);
  const agent = {
    agentId: 'worker-return',
    role: 'coordinator',
    stage: 'route',
    status: 'idle',
  };
  office.update([agent, { ...agent }]);
  assert.equal(office.agents.size, 1);
  const firstRecord = office.agents.get(agent.agentId);
  office.update([]);
  const exiting = firstRecord.presence;
  office.update([agent]);
  assert.equal(office.agents.get(agent.agentId), firstRecord);
  assert.equal(firstRecord.presence.phase, 'entering');
  assert.ok(firstRecord.presence.from >= 0 && firstRecord.presence.from <= 1);
  office.update([agent, { ...agent }]);
  assert.equal(office.agents.size, 1);

  office.reducedMotion = true;
  office.select(agent.agentId);
  office.update([]);
  assert.equal(office.agents.size, 0);
  assert.equal(office.selectedId, '');
  office.update([agent]);
  office.draw(performance.now());
  assert.equal(office.agents.size, 1);
  assert.equal(office.agents.get(agent.agentId).renderFrame.opacity, 1);
  assert.equal(office.hitAreas.length, 1);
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
    assert.ok(Math.abs(destination.body.width / source.width - 92 / source.height) < 1e-12);
    assert.ok(Math.abs(destination.body.height / source.height - 92 / source.height) < 1e-12);
  }
  assert.equal(robotRoleScaleFor('coordinator'), robotRoleScaleFor('specialist'));
  assert.deepEqual(
    characterFeetAnchorFor('coordinator', 512, 450),
    characterFeetAnchorFor('specialist', 512, 450),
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
  assert.ok(Math.abs(front.height - rear.height) < 1e-12);
  assert.equal(front.x, 320 - front.width / 2);
  assert.ok(
    Math.abs(
      front.y + front.height
      - (400 + 50 * labelScaleForAgent('specialist', 400))
    ) < 1e-12,
  );
});

test('workflow office hit areas contain northern judge sprites while walking and materializing', {
  timeout: 2_000,
}, (t) => {
  const office = createLifecycleOffice(t);
  populateRobotSpriteAssets(
    office,
    { x: 64, y: 16, width: 632, height: 992 },
    { x: 64, y: 16, width: 632, height: 992 },
  );
  office.update([{
    agentId: 'northern-walking-judge',
    name: 'Northern Walking Judge',
    role: 'judge',
    stage: 'review',
    status: 'running',
  }]);
  const record = office.agents.get('northern-walking-judge');
  record.x = DOMAIN_PAD_CENTERS[0][0] - DOMAIN_PAD_AGENT_RADIUS;
  record.y = DOMAIN_PAD_CENTERS[0][1] - DOMAIN_PAD_AGENT_RADIUS;
  record.target = { x: record.x, y: record.y - 100 };
  record.movement = null;
  record.routeVia = [];

  const assertContainsSprite = (hit, frame) => {
    const sprite = frame.spriteObstacle;
    assert.ok(sprite);
    assert.ok(hit.x <= sprite.left);
    assert.ok(hit.y <= sprite.top);
    assert.ok(hit.x + hit.width >= sprite.right);
    assert.ok(hit.y + hit.height >= sprite.bottom);
  };

  office.canvas.getBoundingClientRect = () => ({ width: 1200, height: 1200 });
  office.resize();
  office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS / 2);
  assert.ok(record.renderFrame.renderScale < 1);
  assertContainsSprite(office.hitAreas[0], record.renderFrame);

  office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS);
  assert.equal(record.renderFrame.renderScale, 1);
  assert.equal(record.renderFrame.spriteRenderScale, CHARACTER_RENDER_SCALE);
  const nominalTop = record.renderFrame.y - 95 * record.renderFrame.renderScale;
  assert.ok(nominalTop - record.renderFrame.spriteObstacle.top > 10);
  assertContainsSprite(office.hitAreas[0], record.renderFrame);
  assert.deepEqual(
    office.hitAreas[0],
    {
      id: record.agent.agentId,
      ...agentHitAreaFor(
        record.renderFrame.x,
        record.renderFrame.y,
        'judge',
        record.renderFrame.spriteObstacle,
        record.renderFrame.renderScale,
      ),
    },
  );

  office.canvas.getBoundingClientRect = () => ({ width: 2400, height: 1200 });
  office.resize();
  assertContainsSprite(office.hitAreas[0], record.renderFrame);
});

test('workflow office keeps character labels and hit areas independent of depth bands', () => {
  assert.equal(depthBandForY(110), 'rear');
  assert.equal(depthBandForY(800), 'front');
  assert.equal(depthBandForY(500), 'middle');
  assert.equal(robotFrameFor('running', false, 0, true), 4);
  assert.equal(robotFrameFor('running', false, 5000, true), 4);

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

test('workflow office caps wide canvases and uses a centered cover crop', async () => {
  const [officeSource, monitorSource, styles, index, app, background] = await Promise.all([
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
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/app.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office-background.png', import.meta.url),
    ),
  ]);
  assert.match(officeSource, /context\.drawImage\(this\.backgroundImage, 0, 0, OFFICE_WIDTH, OFFICE_HEIGHT\)/);
  assert.match(officeSource, /\/office-background\.png/);
  assert.match(officeSource, /\['robot-idle-sprites\.png', 4, 0\]/);
  assert.match(officeSource, /image\.src = `\/\$\{asset\}`/);
  assert.doesNotMatch(
    officeSource.slice(
      officeSource.indexOf('#drawScene(now)'),
      officeSource.indexOf('#drawActivityInteractions(now)'),
    ),
    /#drawHologramTable/,
  );
  assert.match(monitorSource, /\['office-background\.png', 'office-background\.png'\]/);
  const canvasStyles = styles.match(/#office-canvas\s*\{([^}]+)\}/)[1];
  const wrapStyles = styles.match(/\.canvas-wrap\s*\{([^}]+)\}/)[1];
  assert.match(styles, /main\s*\{[^}]*width:\s*100%/);
  assert.match(canvasStyles, /(?:^|\s)width:\s*100%/);
  assert.doesNotMatch(canvasStyles, /(?:^|\s)min-width:/);
  assert.match(canvasStyles, /(?:^|\s)height:\s*100%/);
  assert.doesNotMatch(canvasStyles, /aspect-ratio:/);
  assert.match(canvasStyles, /position:\s*absolute/);
  assert.match(canvasStyles, /(?:^|\s)left:\s*50%/);
  assert.match(canvasStyles, /(?:^|\s)top:\s*50%/);
  assert.match(canvasStyles, /transform:\s*translate\(-50%,\s*-50%\)/);
  assert.match(wrapStyles, /overflow:\s*hidden/);
  assert.match(wrapStyles, /(?:^|\s)width:\s*100%/);
  assert.match(wrapStyles, /(?:^|\s)height:\s*auto/);
  assert.match(wrapStyles, /max-height:\s*1200px/);
  assert.match(wrapStyles, /aspect-ratio:\s*1\s*\/\s*1/);
  assert.match(wrapStyles, /(?:^|\s)margin-inline:\s*auto/);
  assert.doesNotMatch(styles, /#office-canvas\s*\{[^}]*min-width:\s*(?:1536px|150%)/);
  assert.match(styles, /body\s*\{[^}]*min-height:\s*100vh[^}]*overflow:\s*hidden/s);
  assert.match(styles, /html\s*\{[^}]*overflow:\s*hidden/s);
  assert.doesNotMatch(styles, /(?:^|\s)(?:height|min-height):\s*1024px\b/);
  assert.doesNotMatch(styles, /(?:overflow(?:-[xy])?):\s*(?:auto|scroll)\b/);
  assert.doesNotMatch(app, /(?:scrollWidth|scrollHeight|scrollLeft|scrollTop|scrollTo)\b/);
  assert.doesNotMatch(index, /tabindex\s*=/);
  assert.match(index, /width="1536"/);
  assert.match(index, /height="1024"/);
  assert.equal(background.readUInt32BE(16), 1536, 'background width');
  assert.equal(background.readUInt32BE(20), 1024, 'background height');
  assert.equal(background.readUInt32BE(16) / background.readUInt32BE(20), 3 / 2);
  assert.deepEqual([...background.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(OFFICE_WIDTH, 1536);
  assert.equal(OFFICE_HEIGHT, 1024);
  assert.equal(OFFICE_WIDTH / OFFICE_HEIGHT, 3 / 2);
  assert.equal(OFFICE_WORKING_AREA_MIN_DISPLAY_WIDTH, 1024);
  assert.equal(OFFICE_WORKING_AREA_SCALE, 1.5);
  assert.deepEqual(OFFICE_WORKING_AREA_CROP, {
    left: 256,
    top: 0,
    right: 1280,
    bottom: 1024,
    width: 1024,
    height: 1024,
  });
  assert.equal(DOMAIN_PAD_CENTERS.length, 6);

  for (const displayWidth of [1199, 1200]) {
    const backingScale = 1.25;
    const viewport = officeViewportFor(displayWidth, displayWidth, backingScale);
    assert.deepEqual(viewport.content, {
      left: 0,
      top: 0,
      width: displayWidth * backingScale,
      height: displayWidth * backingScale,
    });
    assert.deepEqual(viewport.crop, OFFICE_WORKING_AREA_CROP);
    assert.equal(
      viewport.scale,
      Math.max(
        viewport.content.width / OFFICE_WIDTH,
        viewport.content.height / OFFICE_HEIGHT,
      ),
      'cover uses one uniform scale',
    );
    assert.equal(viewport.scale, displayWidth * backingScale / 1024);
    const renderedTopLeft = officeSourceToViewport(
      viewport,
      viewport.crop.left,
      viewport.crop.top,
    );
    const renderedBottomRight = officeSourceToViewport(
      viewport,
      viewport.crop.right,
      viewport.crop.bottom,
    );
    const rendered = {
      left: renderedTopLeft.x,
      top: renderedTopLeft.y,
      right: renderedBottomRight.x,
      bottom: renderedBottomRight.y,
    };
    assert.ok(rendered.left <= viewport.content.left);
    assert.ok(rendered.top <= viewport.content.top);
    assert.ok(
      rendered.right >= viewport.content.left + viewport.content.width,
    );
    assert.ok(
      rendered.bottom >= viewport.content.top + viewport.content.height,
      'the rendered crop must fully cover the target without gaps',
    );
    for (const [x, y] of DOMAIN_PAD_CENTERS) {
      assert.ok(
        x - DOMAIN_AREA_RADIUS >= viewport.crop.left
          && x + DOMAIN_AREA_RADIUS <= viewport.crop.right
          && y - DOMAIN_AREA_RADIUS >= viewport.crop.top
          && y + DOMAIN_AREA_RADIUS <= viewport.crop.bottom,
        `domain area at ${x},${y} must be fully visible in the cover crop`,
      );
    }
  }

  for (const displayWidth of [1600, 1920, 2400]) {
    const backingScale = 1.25;
    const displayHeight = 1200;
    const viewport = officeViewportFor(displayWidth, displayHeight, backingScale);
    const expectedScale = Math.max(
      displayWidth * backingScale / OFFICE_WIDTH,
      displayHeight * backingScale / OFFICE_HEIGHT,
    );
    assert.equal(viewport.scale, expectedScale);
    const renderedTopLeft = officeSourceToViewport(
      viewport,
      viewport.crop.left,
      viewport.crop.top,
    );
    assert.ok(Math.abs(renderedTopLeft.x) < 1e-9);
    assert.ok(Math.abs(renderedTopLeft.y) < 1e-9);
    const renderedBottomRight = officeSourceToViewport(
      viewport,
      viewport.crop.right,
      viewport.crop.bottom,
    );
    assert.ok(
      Math.abs(renderedBottomRight.x - displayWidth * backingScale) < 1e-9,
    );
    assert.ok(
      Math.abs(renderedBottomRight.y - displayHeight * backingScale) < 1e-9,
    );
    const sourcePoint = officeViewportToSource(viewport, 480, 640);
    assert.deepEqual(
      officeSourceToViewport(viewport, sourcePoint.x, sourcePoint.y),
      { x: 480, y: 640 },
    );
    for (const [x, y] of DOMAIN_PAD_CENTERS) {
      assert.ok(
        x - DOMAIN_AREA_RADIUS >= viewport.crop.left
          && x + DOMAIN_AREA_RADIUS <= viewport.crop.right
          && y - DOMAIN_AREA_RADIUS >= viewport.crop.top
          && y + DOMAIN_AREA_RADIUS <= viewport.crop.bottom,
        `${displayWidth}px wide canvas must include the domain area at ${x},${y}`,
      );
    }
  }
  assert.equal(OFFICE_OBJECT_BOUNDS.length, 0, 'floor logos must not obstruct routes');
});

test('workflow office matches narrow and wide CSS canvas bounds at capped DPR', (t) => {
  const office = createLifecycleOffice(t, true);
  const transforms = [];
  office.context.setTransform = (...args) => transforms.push(args);
  for (const ratio of [1, 1.25, 2, 4]) {
    window.devicePixelRatio = ratio;
    for (const bounds of [
      { width: 1199, height: 1199 },
      { width: 1200, height: 1200 },
      { width: 1600, height: 1200 },
      { width: 1920, height: 1200 },
      { width: 2400, height: 1200 },
    ]) {
      office.canvas.getBoundingClientRect = () => bounds;
      office.resize();
      const effectiveRatio = Math.min(ratio, 3);
      assert.equal(office.canvas.width, Math.round(bounds.width * effectiveRatio));
      assert.equal(office.canvas.height, Math.round(bounds.height * effectiveRatio));
      const viewport = officeViewportFor(office.canvas.width, office.canvas.height);
      assert.deepEqual(office.renderViewport, viewport);
      assert.deepEqual(transforms.at(-1), [
        viewport.scale,
        0,
        0,
        viewport.scale,
        viewport.x,
        viewport.y,
      ]);
      assert.equal(
        transforms.at(-1)[0],
        transforms.at(-1)[3],
        'the 1536x1024 scene must use uniform scaling',
      );
      assert.deepEqual(viewport.content, {
        left: 0,
        top: 0,
        width: office.canvas.width,
        height: office.canvas.height,
      });
      assert.equal(office.context.imageSmoothingEnabled, true);
      assert.equal(office.context.imageSmoothingQuality, 'high');
    }
  }
});

test('workflow office domain debug overlay is opt-in and follows the viewport transform', (t) => {
  const office = createLifecycleOffice(t, true);
  const boundaries = [];
  const labels = [];
  let transform = null;
  let transformOverride = null;
  office.context.setTransform = (...args) => {
    transform = transformOverride || args;
  };
  office.context.getTransform = () => ({
    a: transform[0],
    b: transform[1],
    c: transform[2],
    d: transform[3],
  });
  office.context.ellipse = (x, y, radiusX, radiusY) => {
    boundaries.push({ x, y, radiusX, radiusY, transform: [...transform] });
  };
  office.context.fillText = (value, x, y) => {
    if (DOMAIN_PAD_NAMES.includes(String(value))) {
      labels.push({
        value: String(value),
        x,
        y,
        transform: [...transform],
        alpha: office.context.globalAlpha,
      });
    }
  };

  assert.equal(office.debugDomains, false);
  office.draw(0);
  assert.deepEqual(boundaries, []);
  assert.deepEqual(labels, []);

  window.location = { search: '?debugDomains=1' };
  const debugOffice = new WorkflowOffice(office.canvas);
  debugOffice.backgroundImage = {};
  populateRobotSpriteAssets(debugOffice);
  assert.equal(debugOffice.debugDomains, true);
  debugOffice.draw(0);
  const viewport = debugOffice.renderViewport;
  const expectedTransform = [
    viewport.scale,
    0,
    0,
    viewport.scale,
    viewport.x,
    viewport.y,
  ];
  assert.deepEqual(
    boundaries,
    DOMAIN_PAD_CENTERS.map(([x, y]) => ({
      x: viewport.x + x * viewport.scale,
      y: viewport.y + y * viewport.scale,
      radiusX: DOMAIN_AREA_RADIUS * viewport.scale,
      radiusY: DOMAIN_AREA_RADIUS * viewport.scale,
      transform: [1, 0, 0, 1, 0, 0],
    })),
  );
  assert.deepEqual(
    labels,
    DOMAIN_PAD_NAMES.map((value, index) => ({
      value,
      x: DOMAIN_PAD_CENTERS[index][0],
      y: DOMAIN_PAD_CENTERS[index][1] - DOMAIN_AREA_RADIUS + 18,
      transform: expectedTransform,
      alpha: 0.68,
    })),
  );

  boundaries.length = 0;
  labels.length = 0;
  transformOverride = [1, 0, 0, 1, 0, 0];
  office.canvas.width = OFFICE_WIDTH;
  office.canvas.height = OFFICE_HEIGHT;
  debugOffice.draw(0);
  assert.deepEqual(
    boundaries,
    DOMAIN_PAD_CENTERS.map(([x, y]) => ({
      x: viewport.x + x * viewport.scale,
      y: viewport.y + y * viewport.scale,
      radiusX: DOMAIN_AREA_RADIUS * viewport.scale,
      radiusY: DOMAIN_AREA_RADIUS * viewport.scale,
      transform: transformOverride,
    })),
  );

  boundaries.length = 0;
  labels.length = 0;
  debugOffice.debugDomains = false;
  debugOffice.draw(0);
  assert.deepEqual(boundaries, []);
  assert.deepEqual(labels, []);
});

test('coordinator interaction stand renders once in scene transform without agents or debug', (t) => {
  const office = createLifecycleOffice(t, true);
  const viewport = office.renderViewport;
  const expectedTransform = [
    viewport.scale,
    0,
    0,
    viewport.scale,
    viewport.x,
    viewport.y,
  ];
  const standArcs = [];
  const events = [];
  let transform = expectedTransform;
  const originalFillRect = office.context.fillRect;
  const originalDrawImage = office.context.drawImage;
  office.context.setTransform = (...args) => {
    transform = args;
  };
  office.context.arc = (x, y, radius) => {
    if (radius === COORDINATOR_INTERACTION_RADIUS) {
      standArcs.push({ x, y, radius, transform: [...transform] });
      events.push('stand');
    } else {
      events.push('loading');
    }
  };
  office.context.fillRect = (...args) => {
    if (args.length === 4 && args[2] === OFFICE_WIDTH) events.push('fallback');
    return originalFillRect.apply(office.context, args);
  };
  office.context.drawImage = (...args) => {
    if (args.length === 5) events.push('background');
    if (args.length === 9) events.push('agent');
    return originalDrawImage.apply(office.context, args);
  };

  office.debugDomains = false;
  office.draw(1);
  assert.equal(office.agents.size, 0);
  assert.deepEqual(standArcs, [{
    x: COORDINATOR_STAND_POSITION.x,
    y: COORDINATOR_STAND_POSITION.y,
    radius: COORDINATOR_INTERACTION_RADIUS,
    transform: expectedTransform,
  }]);

  office.debugDomains = true;
  office.draw(2);
  assert.equal(standArcs.length, 2, 'the stand must render exactly once per frame');

  office.backgroundImage = null;
  office.backgroundSettled = false;
  office.robotSprite = null;
  office.robotSpriteSettled = false;
  office.debugDomains = false;
  events.length = 0;
  office.draw(3);
  assert.equal(standArcs.length, 3, 'the fallback/loading scene must retain the stand');
  assert.deepEqual(events.slice(0, 2), ['fallback', 'stand']);
  assert.ok(events.indexOf('stand') < events.indexOf('loading'));

  office.backgroundImage = {};
  populateRobotSpriteAssets(office);
  events.length = 0;
  office.update([{
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'running',
  }]);
  assert.ok(events.indexOf('background') < events.indexOf('stand'));
  assert.ok(events.indexOf('stand') < events.indexOf('agent'));
});

test('workflow office paints debug, connectors, depth-sorted characters, labels, and bubbles in layers', (t) => {
  const office = createLifecycleOffice(t, true);
  office.debugDomains = true;
  office.update([
    {
      agentId: 'aro',
      name: 'Aro',
      status: 'running',
      role: 'coordinator',
      stage: 'dispatch',
      task: 'Coordinate layering',
      detail: 'Route layering',
      activityHistory: [
        { kind: 'agent', text: 'Route layering' },
      ],
    },
    {
      agentId: 'layer-worker',
      name: 'Layer Worker',
      status: 'running',
      role: 'specialist',
      stage: 'implementation',
      domain: 'Code',
      parentAgentId: 'aro',
      task: 'Implement layering',
      detail: 'Diagnose layering',
      activityHistory: [
        { kind: 'read', text: 'Diagnose layering' },
      ],
    },
  ]);
  office.select('aro');

  const aro = office.agents.get('aro');
  const worker = office.agents.get('layer-worker');
  aro.x = 768;
  aro.y = 700;
  aro.routeVia = [];
  worker.x = 480;
  worker.y = 300;
  worker.movement = null;
  worker.routeVia = [];

  const events = [];
  const originalDrawImage = office.context.drawImage;
  const originalStroke = office.context.stroke;
  office.context.drawImage = (...args) => {
    if (args.length === 5) events.push({ layer: 'background' });
    if (args.length === 9) events.push({ layer: 'character', y: args[6] });
    originalDrawImage.apply(office.context, args);
  };
  office.context.stroke = (...args) => {
    if (office.context.strokeStyle === '#ffd166') {
      events.push({ layer: 'debug-boundary' });
    }
    if (office.context.strokeStyle === '#7fdcff') {
      events.push({ layer: 'connector' });
    }
    originalStroke.apply(office.context, args);
  };
  office.context.fillText = (value) => {
    const label = String(value);
    if (DOMAIN_PAD_NAMES.includes(label)) {
      events.push({ layer: 'debug-label' });
    } else if (label === 'Aro' || label === 'Layer Worker') {
      events.push({ layer: 'agent-label' });
    } else if (label === 'Route layering' || label === 'Diagnose layering') {
      events.push({ layer: 'bubble' });
    }
  };

  office.draw(performance.now());

  const lastEventIndex = (layer) => events.findLastIndex((event) => event.layer === layer);
  const firstEventIndex = (layer) => events.findIndex((event) => event.layer === layer);
  const characterEvents = events.filter(({ layer }) => layer === 'character');
  assert.equal(firstEventIndex('background'), 0);
  assert.ok(lastEventIndex('debug-boundary') < firstEventIndex('connector'));
  assert.ok(lastEventIndex('debug-label') < firstEventIndex('connector'));
  assert.ok(lastEventIndex('connector') < firstEventIndex('character'));
  assert.deepEqual(
    characterEvents.map(({ y }) => y),
    characterEvents.map(({ y }) => y).sort((first, second) => first - second),
  );
  assert.ok(lastEventIndex('character') < firstEventIndex('agent-label'));
  assert.ok(lastEventIndex('agent-label') < firstEventIndex('bubble'));
});

test('workflow office depth-sorts agents after movement in the same draw', (t) => {
  const office = createLifecycleOffice(t);
  office.update(['moving', 'rear', 'front'].map((agentId) => ({
    agentId,
    name: agentId,
    status: 'running',
    role: 'specialist',
    stage: 'implementation',
    domain: 'Code',
  })));

  const records = [...office.agents.values()];
  const positions = [
    { x: 320, y: 300, targetY: 400 },
    { x: 640, y: 301, targetY: 301 },
    { x: 960, y: 302, targetY: 302 },
  ];
  records.forEach((record, index) => {
    const position = positions[index];
    record.x = position.x;
    record.y = position.y;
    record.target = { x: position.x, y: position.targetY };
    record.movement = null;
    record.routeVia = [];
  });

  const characterDrawYs = [];
  const originalTranslate = office.context.translate;
  office.context.translate = (x, y) => {
    characterDrawYs.push(y);
    originalTranslate.call(office.context, x, y);
  };

  office.draw(0);

  assert.equal(records[0].y, 302.5);
  assert.ok(records[0].y > records[1].y && records[0].y > records[2].y);
  assert.equal(characterDrawYs.length, 3);
  assert.deepEqual(
    characterDrawYs,
    [...characterDrawYs].sort((first, second) => first - second),
  );
});

test('workflow office uses high-quality interpolation for scaled source sprites', async () => {
  const source = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const spriteDrawing = source.slice(
    source.indexOf('  #drawRobotSprite('),
    source.indexOf('  #loadBackground()'),
  );
  assert.match(spriteDrawing, /imageSmoothingEnabled = true/);
  assert.match(spriteDrawing, /imageSmoothingQuality = 'high'/);
});

test('workflow office loads and immediately draws the existing office background', async (t) => {
  const background = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office-background.png', import.meta.url),
  );
  const originalImage = globalThis.Image;
  const images = [];
  globalThis.Image = class {
    constructor() {
      images.push(this);
    }
  };
  t.after(() => {
    if (originalImage === undefined) delete globalThis.Image;
    else globalThis.Image = originalImage;
  });
  const office = createLifecycleOffice(t, true);
  const image = images.find((item) => item.src === '/office-background.png');
  assert.ok(image);
  image.naturalWidth = background.readUInt32BE(16);
  image.naturalHeight = background.readUInt32BE(20);
  const draws = [];
  office.context.drawImage = (...args) => draws.push(args);
  image.onload();
  assert.equal(office.backgroundImage, image);
  assert.deepEqual(draws, [[image, 0, 0, 1536, 1024]]);

  // A square asset must not replace the established 3:2 background source.
  image.naturalWidth = 1536;
  image.naturalHeight = 1536;
  image.onload();
  assert.equal(office.backgroundImage, null);
  assert.equal(draws.length, 1);
});

test('workflow office loads critical assets first without animating the loading state', (t) => {
  const originalImage = globalThis.Image;
  const requestedImages = [];
  let animationFrames = 0;
  globalThis.Image = class {
    constructor() {
      requestedImages.push(this);
    }
  };
  t.after(() => {
    if (originalImage === undefined) delete globalThis.Image;
    else globalThis.Image = originalImage;
  });

  const office = createLifecycleOffice(t, false, false);
  globalThis.requestAnimationFrame = () => {
    animationFrames += 1;
    return animationFrames;
  };
  assert.deepEqual(
    requestedImages.map(({ src }) => src),
    [
      ...ROBOT_SPRITE_ASSETS.map(({ asset }) => `/${asset}`),
      '/office-background.png',
    ],
  );
  assert.equal(animationFrames, 0, 'loading waits without a continuous RAF loop');
  assert.equal(office.loadingOverlay, null);
});

test('workflow office shows a stable loading state until useful scene assets are ready', async (t) => {
  const [source, index, styles] = await Promise.all([
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/index.html', import.meta.url),
      'utf8',
    ),
    readFile(
      new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/styles.css', import.meta.url),
      'utf8',
    ),
  ]);
  assert.match(index, /class="office-loading" role="status"/);
  assert.match(index, /Preparing agent office\.\.\./);
  assert.match(index, /office-loading-avatar/);
  assert.match(styles, /\.office-loading\s*\{[^}]*position:\s*absolute[^}]*inset:\s*0/s);
  assert.match(styles, /office-loading-track::after[^}]*animation:/s);
  assert.match(styles, /prefers-reduced-motion:[^}]+reduce[\s\S]*office-loading-track::after/);
  assert.match(source, /#assetsReady\(\)/);
  assert.match(source, /robotSpriteSettled/);
  assert.doesNotMatch(source, /getImageData|OffscreenCanvas/);

  const office = createLifecycleOffice(t, true, false);
  const overlay = { hidden: false };
  const labels = [];
  const arcs = [];
  office.loadingOverlay = overlay;
  office.context.fillText = (value) => labels.push(String(value));
  office.context.arc = (...args) => arcs.push(args);
  office.update([{
    agentId: 'loading-agent',
    name: 'Legacy Loading Label',
    stage: 'running',
    status: 'running',
    task: 'Wait for office assets',
    domain: 'Code',
  }]);
  const record = office.agents.get('loading-agent');
  record.x = 123;
  record.y = 456;
  arcs.length = 0;

  office.draw(1000);
  assert.equal(overlay.hidden, false);
  assert.equal(office.canvas.attributes.get('aria-busy'), 'true');
  assert.equal(record.x, 123, 'loading must not advance agent movement');
  assert.equal(record.y, 456, 'loading must not advance agent movement');
  assert.doesNotMatch(
    labels.join(' '),
    /Legacy Loading Label|NETWORK READY|Agent activity zones|Wait for office assets/,
  );
  assert.equal(
    arcs.length,
    16,
    'loading skeleton renders the coordinator stand, radar rings, and domain pads',
  );

  office.backgroundImage = { asset: 'office-background.png' };
  office.draw(2000);
  assert.equal(overlay.hidden, false, 'a loaded background still waits for sprites');
  assert.equal(record.x, 123);
  assert.equal(record.y, 456);

  office.agents.clear();
  office.robotSprite = { assets: new Map() };
  office.draw(3000);
  assert.equal(overlay.hidden, true);
  assert.equal(office.canvas.attributes.get('aria-busy'), 'false');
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
    '594c26d192ea7317f36a633c8ae227f39a0beab9c6204b4fd75e1a10c384d9fa',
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

test('canonical robot sprite sheet remains a 4-column RGBA role atlas', async () => {
  const image = await readFile(new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/robot-idle-sprites.png', import.meta.url));
  const mirror = await readFile(new URL('../.github/extensions/aro-agent-monitor/assets/robot-idle-sprites.png', import.meta.url));
  const decoded = readPngRgba(image);
  assert.deepEqual(mirror, image);
  assert.equal(decoded.width, 3072);
  assert.equal(decoded.height, 3072);
  assert.equal(decoded.bitDepth, 8);
  assert.equal(decoded.colorType, 6);
  assert.equal(decoded.interlaceMethod, 0);
  assert.equal(decoded.width / 4, 768);
  assert.equal(decoded.height / ROBOT_ROW_COUNT, 1024);
  const bounds = visibleSpriteBounds(
    { data: decoded.pixels, width: decoded.width, height: decoded.height },
    4,
    ROBOT_ROW_COUNT,
  );
  assert.equal(bounds.length, 12);
  for (const bound of bounds) {
    assert.ok(bound);
    assert.ok(bound.x > 0 && bound.y > 0);
    assert.ok(bound.x > 0 && bound.x + bound.width < 768);
    assert.ok(bound.y + bound.height < 1024);
  }
  const enter = transitionAgentPresence(null, 'entering', 0);
  const exit = transitionAgentPresence({ ...enter, phase: 'present', from: 1, to: 1 }, 'exiting', 0);
  assert.equal(robotLifecycleFrameFor(enter, 0), 90);
  assert.equal(robotLifecycleFrameFor(enter, AGENT_PRESENCE_DURATION_MS), null);
  assert.equal(robotLifecycleFrameFor(exit, 0), 98);
  assert.equal(robotLifecycleFrameFor(exit, AGENT_PRESENCE_DURATION_MS), 105);
  assert.equal(robotLifecycleFrameFor(exit, 0, true), 105);
  for (let index = 0; index < 8; index += 1) {
    assert.equal(
      robotLifecycleFrameBakedAlphaFor(90 + index),
      (index + 1) / 8,
    );
    assert.equal(
      robotLifecycleFrameBakedAlphaFor(98 + index),
      (8 - index) / 8,
    );
  }
  assert.equal(robotLifecycleFrameBakedAlphaFor(0), 1);
});

test('workflow office secures floor-pad geometry and domain placement', () => {
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_GEOMETRY.floor), true);
  assert.equal(Object.isFrozen(REVIEW_ROOM_PAD_GEOMETRY), true);
  assert.equal(Object.hasOwn(REVIEW_ROOM_GEOMETRY, 'table'), false);
  assert.deepEqual(REVIEW_ROOM_GEOMETRY.floor, [
    [92, 160],
    [616, 40],
    [920, 40],
    [1444, 160],
    [1444, 860],
    [1036, 990],
    [500, 990],
    [92, 860],
  ]);
  assert.deepEqual(REVIEW_ROOM_GEOMETRY.entry, [1412, 800, 1352, 870]);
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
    'the glass wall must remain within the logical scene',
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
    [602, 300],
    [934, 300],
    [1096, 482],
    [438, 482],
    [592, 686],
    [938, 686],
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
  assert.deepEqual(agentPositionFor('coordinator', 'route', 0), { x: 768, y: 475, slot: 0 });
  assert.deepEqual(agentPositionFor('coordinator', 'dispatch', 0), { x: 768, y: 475, slot: 0 });
  assert.deepEqual(agentPositionFor('coordinator', 'dispatch', 0, 'idle'), { x: 768, y: 475, slot: 0 });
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
    { x: 768, y: 475, slot: 0 },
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

test('specialist and judge dispatch movement reserve stable coordinator circle slots', (t) => {
  const office = createLifecycleOffice(t);
  const agents = [
    {
      agentId: 'aro',
      name: 'Aro',
      role: 'coordinator',
      stage: 'dispatch',
      status: 'running',
    },
    {
      agentId: 'circle-specialist',
      name: 'Circle Specialist',
      role: 'specialist',
      stage: 'dispatch',
      status: 'running',
      domain: 'Code',
    },
    {
      agentId: 'circle-judge',
      name: 'Circle Judge',
      role: 'judge',
      stage: 'dispatch',
      status: 'running',
      domain: 'Research',
    },
  ];
  office.update(agents);

  const aro = office.agents.get('aro');
  const specialist = office.agents.get('circle-specialist');
  const judge = office.agents.get('circle-judge');
  assert.deepEqual(
    { x: aro.x, y: aro.y },
    { x: COORDINATOR_STAND_POSITION.x, y: COORDINATOR_STAND_POSITION.y },
  );
  assert.equal(aro.movement, null);
  const reservations = [specialist, judge].map((record) => {
    assert.equal(record.movement.phase, 'dispatch-outbound');
    assert.ok(COORDINATOR_INTERACTION_SLOTS.some((slot) =>
      slot.x === record.movement.target.x
      && slot.y === record.movement.target.y));
    assert.deepEqual(
      { x: record.x, y: record.y },
      { x: record.target.x, y: record.target.y },
      'dispatch entry must advance from home instead of snapshot-jumping',
    );
    return record.movement.dispatchReservation;
  });
  assert.equal(agentTargetsCollide(...reservations), false);

  office.update(agents);
  assert.deepEqual(specialist.movement.dispatchReservation, reservations[0]);
  assert.deepEqual(judge.movement.dispatchReservation, reservations[1]);
  assert.deepEqual(
    specialist.movement.queue.map(({ phase }) => phase),
    ['dispatch-attention', 'dispatch-return', 'domain'],
  );

  advanceAgentMovement(judge.movement, 100_000, 100_000);
  assert.equal(judge.movement.phase, 'dispatch-attention');
  advanceAgentMovement(judge.movement, 100_000 + DISPATCH_VISIT_DURATION_MS + 1, 0);
  assert.equal(judge.movement.phase, 'dispatch-return');
  advanceAgentMovement(judge.movement, 200_000, 100_000);
  assert.equal(judge.movement.phase, 'domain');
  assert.deepEqual(
    { x: judge.movement.x, y: judge.movement.y },
    { x: judge.movement.homeTarget.x, y: judge.movement.homeTarget.y },
  );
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

test('real parent links make running children follow, face, and return home safely', () => {
  const child = {
    agentId: 'child',
    parentAgentId: 'parent',
    role: 'specialist',
    stage: 'running',
    status: 'running',
    domain: 'Code',
  };
  const parent = { x: 768, y: 450, agent: { agentId: 'parent', status: 'running' } };
  const home = { x: 630, y: 328 };
  const movement = createAgentMovementState(child, home, home, 10);

  transitionAgentMovement(movement, child, home, 20, { parent, parentPresent: true });
  assert.equal(movement.phase, 'parent-follow');
  assert.deepEqual(
    { x: movement.target.x, y: movement.target.y },
    sharedCollaborationWaypoint(parent, movement, home),
  );
  assert.ok(Math.hypot(
    movement.target.x - parent.x,
    movement.target.y - parent.y,
  ) < 80);

  transitionAgentMovement(movement, child, home, 30, { parent, parentPresent: false });
  assert.equal(movement.phase, 'parent-return');
  advanceAgentMovement(movement, 10_000, 10_000);
  assert.equal(movement.phase, 'domain');
  assert.deepEqual({ x: movement.x, y: movement.y }, home);
});

test('completed children return home while their parent remains running', () => {
  const child = {
    agentId: 'child',
    parentAgentId: 'parent',
    role: 'specialist',
    stage: 'running',
    status: 'running',
    domain: 'Code',
  };
  const parent = { x: 768, y: 450, agent: { agentId: 'parent', status: 'running' } };
  const home = { x: 630, y: 328 };
  const movement = createAgentMovementState(child, home, home, 10);

  transitionAgentMovement(movement, child, home, 20, { parent, parentPresent: true });
  assert.equal(movement.phase, 'parent-follow');

  transitionAgentMovement(
    movement,
    { ...child, status: 'completed' },
    home,
    30,
    { parent, parentPresent: true },
  );
  assert.equal(movement.phase, 'parent-return');
  assert.deepEqual(
    { x: movement.target.x, y: movement.target.y },
    home,
  );

  advanceAgentMovement(movement, 10_000, 10_000);
  assert.equal(movement.phase, 'domain');
  assert.deepEqual({ x: movement.x, y: movement.y }, home);
});

test('tool movement is debounced, approaches its domain, returns, and freezes on cancel', () => {
  const running = {
    agentId: 'tool-agent',
    role: 'specialist',
    stage: 'running',
    status: 'running',
    domain: 'Research',
    activityHistory: [{
      kind: 'read',
      text: 'Read office.js',
      correlationId: 'read-1',
    }],
  };
  const home = { x: 970, y: 326 };
  const movement = createAgentMovementState(running, home, home, 0);
  assert.equal(activeToolActivityFor(running).key, 'read-1');
  assert.deepEqual(toolStationTargetFor(running, home), {
    x: 934,
    y: 300,
    domain: 'Research',
  });

  transitionAgentMovement(movement, running, home, 100);
  assert.equal(movement.phase, 'tool-outbound');
  const startedAt = movement.phaseStartedAt;
  transitionAgentMovement(movement, running, home, 110);
  assert.equal(movement.phaseStartedAt, startedAt, 'duplicate tool reports do not restart motion');
  advanceAgentMovement(movement, 10_000, 10_000);
  assert.equal(movement.phase, 'tool-active');

  const completed = {
    ...running,
    activityHistory: running.activityHistory.map((entry) => ({
      ...entry,
      completed: true,
    })),
  };
  transitionAgentMovement(movement, completed, home, 10_100);
  assert.equal(movement.phase, 'tool-return');
  assert.equal(movement.toolCooldownUntil, 10_100 + TOOL_MOVEMENT_COOLDOWN_MS);
  advanceAgentMovement(movement, 20_000, 10_000);
  assert.deepEqual({ x: movement.x, y: movement.y }, home);

  transitionAgentMovement(movement, { ...running, status: 'cancelled' }, home, 20_100);
  const frozen = { x: movement.x, y: movement.y };
  assert.equal(movement.phase, 'frozen');
  advanceAgentMovement(movement, 30_000, 10_000);
  assert.deepEqual({ x: movement.x, y: movement.y }, frozen);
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
  assert.equal(actionFrameForKind(movementPoseFor(movement)), 46);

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
  for (const [kind, expected] of [
    ['open', 'read'],
    ['inspect', 'read'],
    ['implement', 'edit'],
    ['command', 'terminal'],
    ['assess', 'review'],
  ]) {
    assert.equal(
      activityKindForAgent({ activityHistory: [{ kind }] }),
      expected,
    );
  }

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
    [602, 300],
    [934, 300],
    [1096, 482],
    [438, 482],
    [592, 686],
    [938, 686],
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
  assert.deepEqual(COORDINATOR_STAND_POSITION, { x: 768, y: 475, slot: 0 });

  for (const stage of ['route', 'dispatch', 'running', 'review', 'done']) {
    for (const status of ['running', 'idle', 'completed', 'failed', 'cancelled']) {
      for (const slot of [0, 1, 7, 11]) {
        assert.deepEqual(agentPositionFor('coordinator', stage, slot, status), {
          x: 768,
          y: 475,
          slot,
        });
      }
    }
  }
});

test('workflow office renders shared bounded teleport beams without a projection field', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const sceneDrawing = officeSource.slice(
    officeSource.indexOf('  #drawScene('),
    officeSource.indexOf('  #drawActivityInteractions('),
  );
  const agentDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgent('),
    officeSource.indexOf('  #drawAgentLabel('),
  );
  const teleportDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgentTeleportEffect('),
    officeSource.indexOf('  #drawAgentChatBubble('),
  );

  assert.doesNotMatch(officeSource, /#drawStandPulse/);
  assert.doesNotMatch(sceneDrawing, /Math\.cos|Math\.sin|context\.ellipse/);
  assert.match(agentDrawing, /this\.#drawAgentTeleportEffect\(/);
  assert.match(teleportDrawing, /!\['entering', 'exiting'\]\.includes\(presence\.phase\)/);
  assert.match(teleportDrawing, /presence\.complete/);
  assert.match(teleportDrawing, /this\.reducedMotion/);
  assert.match(teleportDrawing, /const beamHeight = 108 \* scale/);
  assert.match(teleportDrawing, /Math\.sin\(progress \* Math\.PI\)/);
  assert.match(teleportDrawing, /for \(const \[index, \[offsetX, offsetY\]\]/);
  assert.doesNotMatch(teleportDrawing, /createRadialGradient|createLinearGradient/);
  assert.doesNotMatch(teleportDrawing, /context\.ellipse|context\.arc|Math\.cos/);
  assert.doesNotMatch(teleportDrawing, /polygon\(/);
  assert.doesNotMatch(agentDrawing, /#drawCoordinatorHologram/);
  assert.doesNotMatch(
    officeSource,
    /#drawGlassRoom|#drawRouting|#drawWorkPad|#drawReviewConsole|#drawServerBank|hologram-table/i,
  );
});

test('workflow office removes only character floor markers while retaining domain pads', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const agentDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgent('),
    officeSource.indexOf('  #drawAgentLabel('),
  );

  assert.doesNotMatch(agentDrawing, /#02070acc|#18333d/);
  assert.doesNotMatch(agentDrawing, /polygon\([\s\S]*?x - 18 \* renderScale/);
  assert.match(agentDrawing, /if \(selected && !coordinator\)/);
  assert.match(agentDrawing, /if \(!coordinator && !this\.reducedMotion && record\.stageChangedAt\)/);
  assert.match(officeSource, /DOMAIN_PAD_CENTERS/);
  assert.match(officeSource, /context\.drawImage\(this\.backgroundImage, 0, 0, OFFICE_WIDTH, OFFICE_HEIGHT\)/);
  assert.ok(DOMAIN_PAD_CENTERS.length > 0);
});

test('workflow office teleports Aro and specialists in and out, but not under reduced motion', (t) => {
  for (const definition of [
    {
      agentId: 'aro',
      name: 'Aro',
      role: 'coordinator',
      accent: '#65fff0',
      stage: 'dispatch',
    },
    {
      agentId: 'worker-teleport',
      name: 'Teleport Worker',
      role: 'specialist',
      accent: '#50f6d1',
      stage: 'implementation',
      domain: 'Code',
    },
  ]) {
    const office = createLifecycleOffice(t);
    office.update([{
      ...definition,
      status: 'running',
    }]);
    const record = office.agents.get(definition.agentId);
    const assertEffect = (phase) => {
      office.context.fillRects.length = 0;
      office.draw(record.presence.startedAt + AGENT_PRESENCE_DURATION_MS / 2);
      const teleportRects = office.context.fillRects.filter(
        ({ color }) => color === definition.accent,
      );
      const beams = teleportRects.filter(({ height }) => height >= 100 * record.renderFrame.renderScale);
      const particles = teleportRects.filter(
        ({ width, height }) => width <= 2.5 && height <= 2.5,
      );
      assert.ok(beams.length >= 2, `${definition.role} ${phase} must draw a light column`);
      assert.equal(particles.length, 8, `${definition.role} ${phase} must draw bounded particles`);
      assert.ok(
        beams.every(({ width, height }) => width <= 35 * record.renderFrame.renderScale
          && height <= 109 * record.renderFrame.renderScale),
      );
      assert.ok(
        particles.every(({ x, y }) =>
          Math.abs(x - record.renderFrame.x) <= 30 * record.renderFrame.renderScale
          && y <= record.renderFrame.y + 3
          && y >= record.renderFrame.y - 109 * record.renderFrame.renderScale),
      );
    };
    assertEffect('appearance');

    record.presence = transitionAgentPresence(
      null,
      'present',
      record.presence.startedAt + AGENT_PRESENCE_DURATION_MS,
      true,
    );
    office.update([]);
    assert.equal(record.presence.phase, 'exiting');
    assertEffect('disappearance');
  }

  const reducedOffice = createLifecycleOffice(t, true);
  reducedOffice.update([{
    agentId: 'aro',
    name: 'Aro',
    role: 'coordinator',
    stage: 'dispatch',
    status: 'running',
  }]);
  reducedOffice.context.fillRects.length = 0;
  reducedOffice.draw(performance.now() + AGENT_PRESENCE_DURATION_MS);
  assert.doesNotMatch(
    JSON.stringify(reducedOffice.context.fillRects),
    /"color":"#65fff0"/,
  );
});

test('sprite destinations use uniform x and y scale within floating-point tolerance', () => {
  const visible = { x: 23, y: 29, width: 151, height: 214 };
  const body = { x: 46, y: 29, width: 94, height: 214 };
  const destination = spriteBodyDestinationFor(visible, body, 700, 1000);
  assert.ok(Math.abs(destination.width / visible.width - destination.scale) <= 1e-12);
  assert.ok(Math.abs(destination.height / visible.height - destination.scale) <= 1e-12);
  assert.ok(Math.abs(destination.width / destination.height - visible.width / visible.height) <= 1e-12);
});

test('workflow office suppresses coordinator ground effects but preserves specialist effects', async () => {
  const officeSource = await readFile(
    new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/office.js', import.meta.url),
    'utf8',
  );
  const agentDrawing = officeSource.slice(
    officeSource.indexOf('  #drawAgent('),
    officeSource.indexOf('  #drawAgentTeleportEffect('),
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
  assert.match(agentDrawing, /this\.#drawAgentTeleportEffect\(/);
});

test('workflow office selects agents using the DPR-aware render transform', () => {
  const originalWindow = globalThis.window;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  let clickHandler;
  let selected = '';
  let bounds = { left: 0, top: 80, width: 1199, height: 1199 };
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
    drawImage() {},
    fillText() {},
    setLineDash() {},
    translate() {},
    scale() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    getBoundingClientRect: () => bounds,
    addEventListener(type, handler) {
      if (type === 'click') clickHandler = handler;
    },
  };

  globalThis.window = {
    devicePixelRatio: 1.25,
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
    office.backgroundImage = {};
    populateRobotSpriteAssets(office);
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

    for (const nextBounds of [
      { left: 0, top: 8, width: 1199, height: 1199 },
      { left: 16, top: 8, width: 1200, height: 1200 },
      { left: 24, top: 8, width: 1600, height: 1200 },
      { left: 32, top: 8, width: 1920, height: 1200 },
      { left: 48, top: 8, width: 2400, height: 1200 },
    ]) {
      bounds = nextBounds;
      office.resize();
      selected = '';
      const frame = record.renderFrame;
      const expected = agentHitAreaFor(
        frame.x,
        frame.y,
        record.agent.role,
        frame.spriteObstacle,
        frame.renderScale,
      );
      assert.deepEqual(office.hitAreas, [{ id: 'worker-front', ...expected }]);
      const viewport = office.renderViewport;
      const rendered = officeSourceToViewport(
        viewport,
        expected.x + expected.width / 2,
        expected.y + expected.height / 2,
      );
      const backingScaleX = office.canvas.width / bounds.width;
      const backingScaleY = office.canvas.height / bounds.height;
      clickHandler({
        clientX: bounds.left + rendered.x / backingScaleX,
        clientY: bounds.top + rendered.y / backingScaleY,
      });
      assert.equal(selected, 'worker-front');
      const source = officeViewportToSource(viewport, rendered.x, rendered.y);
      assert.ok(Math.abs(source.x - expected.x - expected.width / 2) < 1e-9);
      assert.ok(Math.abs(source.y - expected.y - expected.height / 2) < 1e-9);
      selected = '';
      clickHandler({
        clientX: bounds.left + bounds.width / 2,
        clientY: bounds.top + 1,
      });
      assert.equal(selected, '', 'canvas-edge clicks must use the cropped logical scene');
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
      width: 1536,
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
  assert.equal(properties.parentAgentId.maxLength, 128);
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
    const sprite = await fetch(new URL('/robot-idle-sprites.png', url));
    assert.equal(sprite.status, 200);
    assert.equal(sprite.headers.get('content-type'), 'image/png');
    const spriteBytes = new Uint8Array(await sprite.arrayBuffer());
    assert.deepEqual([...spriteBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(
      Number(sprite.headers.get('content-length')),
      (await readFile(new URL('../com.github.copilot/extensions/aro-agent-monitor/assets/robot-idle-sprites.png', import.meta.url))).length,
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
