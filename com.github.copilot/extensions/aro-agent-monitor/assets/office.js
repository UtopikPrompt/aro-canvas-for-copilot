const STATUSES = new Set(['running', 'idle', 'completed', 'failed', 'cancelled']);
export const OFFICE_WIDTH = 1024;
export const OFFICE_HEIGHT = 1024;

export const STATUS_PRESENTATION = Object.freeze({
  running: { label: 'Running', color: '#50f6d1', action: 'working' },
  idle: { label: 'Idle', color: '#7da2ff', action: 'thinking' },
  completed: { label: 'Completed', color: '#72ff9d', action: 'approved' },
  failed: { label: 'Failed', color: '#ff668c', action: 'attention needed' },
  cancelled: { label: 'Cancelled', color: '#ffc766', action: 'departing' },
});

export const DOMAIN_PAD_CENTERS = Object.freeze([
  Object.freeze([324, 250]),
  Object.freeze([700, 250]),
  Object.freeze([868, 456]),
  Object.freeze([156, 456]),
  Object.freeze([322, 698]),
  Object.freeze([702, 698]),
]);
export const OFFICE_STATION_GEOMETRY = Object.freeze(
  DOMAIN_PAD_CENTERS.map(([x, y]) => Object.freeze([x, y])),
);
const STATIONS = OFFICE_STATION_GEOMETRY;
export const DOMAIN_PAD_NAMES = Object.freeze([
  'Code',
  'Research',
  'Architecture',
  'Infrastructure',
  'Security',
  'Business',
]);
export const DOMAIN_OPEN_SPOT_NAMES = Object.freeze([
  'General',
  'Data',
  'AI',
  'Content',
]);
export const AGENT_DOMAINS = Object.freeze([
  ...DOMAIN_PAD_NAMES,
  ...DOMAIN_OPEN_SPOT_NAMES,
]);
export const DOMAIN_AREA_RADIUS = 96;

export const DOMAIN_PAD_LAYOUTS = Object.freeze(
  DOMAIN_PAD_NAMES.map((domain, index) => Object.freeze({
    domain,
    center: Object.freeze({
      x: DOMAIN_PAD_CENTERS[index][0],
      y: DOMAIN_PAD_CENTERS[index][1],
    }),
    workPoint: Object.freeze([
      Object.freeze({ x: 324, y: 350 }),
      Object.freeze({ x: 700, y: 350 }),
      Object.freeze({ x: 735, y: 520 }),
      Object.freeze({ x: 289, y: 520 }),
      Object.freeze({ x: 322, y: 790 }),
      Object.freeze({ x: 702, y: 790 }),
    ][index]),
  })),
);

export const DOMAIN_OPEN_WORK_SPOTS = Object.freeze(
  DOMAIN_OPEN_SPOT_NAMES.map((domain, index) => Object.freeze({
    domain,
    workPoint: Object.freeze([
      Object.freeze({ x: 350, y: 350 }),
      Object.freeze({ x: 674, y: 350 }),
      Object.freeze({ x: 350, y: 665 }),
      Object.freeze({ x: 674, y: 665 }),
    ][index]),
  })),
);

export const DOMAIN_WORK_SPOTS = Object.freeze(
  [...DOMAIN_PAD_LAYOUTS, ...DOMAIN_OPEN_WORK_SPOTS].map((entry) =>
    Object.freeze({
      domain: entry.domain,
      x: entry.workPoint.x,
      y: entry.workPoint.y,
      hasLogo: DOMAIN_PAD_NAMES.includes(entry.domain),
    })),
);

export const COORDINATOR_STAND_POSITION = Object.freeze({ x: 512, y: 450, slot: 0 });
export const DISPATCH_INTERACTION_POINT = Object.freeze({ x: 512, y: 552 });
export const PERIPHERAL_DIAGNOSTIC_POINTS = Object.freeze([
  Object.freeze({ id: 'north-west-server', x: 118, y: 198 }),
  Object.freeze({ id: 'north-east-server', x: 906, y: 198 }),
  Object.freeze({ id: 'south-west-server', x: 118, y: 824 }),
  Object.freeze({ id: 'south-east-server', x: 906, y: 824 }),
]);
export const AGENT_MOVEMENT_SPEED_PX_PER_SECOND = 180;
export const DISPATCH_VISIT_DURATION_MS = 700;

export const STATION_APPROACH_BOUNDS = Object.freeze(
  OFFICE_STATION_GEOMETRY.map(([x, y], index) => Object.freeze({
    id: `station-approach-${index + 1}`,
    left: x - 70,
    top: y - 45,
    right: x + 70,
    bottom: y + 45,
  })),
);

export const AGENT_WORK_AREAS = Object.freeze({
  search: Object.freeze({
    left: 120,
    top: 130,
    width: 260,
    height: 260,
    label: 'SEARCH ZONE',
  }),
  read: Object.freeze({
    left: 644,
    top: 130,
    width: 260,
    height: 260,
    label: 'READ ZONE',
  }),
  edit: Object.freeze({
    left: 40,
    top: 490,
    width: 260,
    height: 260,
    label: 'EDIT ZONE',
  }),
  terminal: Object.freeze({
    left: 724,
    top: 490,
    width: 260,
    height: 260,
    label: 'RUN ZONE',
  }),
  judge: Object.freeze({
    left: 170,
    top: 710,
    width: 260,
    height: 260,
    label: 'JUDGE ZONE',
  }),
  specialist: Object.freeze({
    left: 594,
    top: 710,
    width: 260,
    height: 260,
    label: 'SPECIALIST ZONE',
  }),
});

export const IDLE_CORNER_POSITIONS = Object.freeze([
  Object.freeze({ x: 140, y: 150, slot: 0 }),
  Object.freeze({ x: 884, y: 350, slot: 1 }),
  Object.freeze({ x: 884, y: 900, slot: 2 }),
  Object.freeze({ x: 140, y: 900, slot: 3 }),
]);

export const TERMINAL_CORNER_POSITIONS = Object.freeze([
  Object.freeze({ x: 140, y: 150, slot: 0 }),
  Object.freeze({ x: 884, y: 350, slot: 1 }),
  Object.freeze({ x: 884, y: 900, slot: 2 }),
  Object.freeze({ x: 140, y: 900, slot: 3 }),
  Object.freeze({ x: 230, y: 110, slot: 4 }),
  Object.freeze({ x: 794, y: 410, slot: 5 }),
  Object.freeze({ x: 794, y: 960, slot: 6 }),
  Object.freeze({ x: 230, y: 960, slot: 7 }),
  Object.freeze({ x: 90, y: 590, slot: 8 }),
  Object.freeze({ x: 934, y: 700, slot: 9 }),
  Object.freeze({ x: 350, y: 940, slot: 10 }),
  Object.freeze({ x: 674, y: 940, slot: 11 }),
]);

export const OFFICE_DEPTH_BANDS = Object.freeze([
  Object.freeze({ name: 'rear', minY: 0, maxY: 340 }),
  Object.freeze({ name: 'middle', minY: 341, maxY: 700 }),
  Object.freeze({ name: 'front', minY: 701, maxY: OFFICE_HEIGHT }),
]);

export const OFFICE_OBJECT_BOUNDS = Object.freeze([]);

const FLOW_STAGES = Object.freeze([
  Object.freeze({ stage: 'route', label: 'ROUTE', color: '#9cb6ff' }),
  Object.freeze({ stage: 'dispatch', label: 'DISPATCH', color: '#55dce9' }),
  Object.freeze({ stage: 'running', label: 'RUNNING', color: '#50f6d1' }),
  Object.freeze({ stage: 'review', label: 'REVIEW', color: '#ff668c' }),
  Object.freeze({ stage: 'done', label: 'DONE', color: '#72ff9d' }),
]);

export function flowTimeline(flow) {
  return FLOW_STAGES.map(({ stage, label, color }) => {
    const value = Number(flow?.[stage]);
    return {
      stage,
      label,
      color,
      count: Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0,
    };
  });
}

export const REVIEW_ROOM_GEOMETRY = Object.freeze({
  floor: Object.freeze([
    Object.freeze([92, 160]),
    Object.freeze([360, 40]),
    Object.freeze([664, 40]),
    Object.freeze([932, 160]),
    Object.freeze([932, 860]),
    Object.freeze([780, 990]),
    Object.freeze([244, 990]),
    Object.freeze([92, 860]),
  ]),
  wallHeight: 32,
  entry: Object.freeze([900, 800, 840, 870]),
});

export const REVIEW_ROOM_PAD_GEOMETRY = Object.freeze(
  DOMAIN_PAD_CENTERS.map(([x, y]) => Object.freeze([x, y])),
);

export const ROBOT_FRAME_COUNT = 12;
export const ROBOT_ROW_COUNT = 3;
export const ROBOT_BODY_SOURCE_HEIGHT = 220;
export const ROBOT_BODY_DESTINATION_HEIGHT = 92;
const ROBOT_RUNNING_FRAME_STEP_MS = 600;
const ROBOT_WALKING_FRAME_STEP_MS = 425;
const ROBOT_STATUS_FRAMES = Object.freeze({
  running: [2, 3],
  idle: [0],
  thinking: [4],
  completed: [7],
  failed: [4],
  cancelled: [5, 6],
});
export const ROBOT_ACTION_FRAMES = Object.freeze({
  attention: 4,
  search: 8,
  read: 9,
  edit: 10,
  terminal: 11,
});
export const ACTION_LABEL_DURATION_MS = 5_000;

export const CHARACTER_ROLE_CONFIG = Object.freeze({
  coordinator: Object.freeze({
    spriteRow: 0,
    fixedScale: 1,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 30 }),
  }),
  judge: Object.freeze({
    spriteRow: 1,
    fixedScale: 1,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 10 }),
  }),
  specialist: Object.freeze({
    spriteRow: 2,
    fixedScale: 1,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 0 }),
  }),
});

function characterRoleConfigFor(role) {
  return Object.hasOwn(CHARACTER_ROLE_CONFIG, role)
    ? CHARACTER_ROLE_CONFIG[role]
    : CHARACTER_ROLE_CONFIG.specialist;
}

export function actionFrameForKind(kind) {
  return ROBOT_ACTION_FRAMES[String(kind || '').toLowerCase()] ?? null;
}

export function robotFrameFor(
  status,
  moving = false,
  now = 0,
  reducedMotion = false,
  role = '',
  actionKind = '',
) {
  const actionFrame = actionFrameForKind(actionKind);
  if (!moving && status === 'running' && actionFrame !== null) return actionFrame;
  if (role === 'coordinator' && status === 'running') return 0;
  if (reducedMotion) {
    if (moving || status === 'cancelled') return 5;
    if (status === 'running') return 2;
    if (status === 'failed' || status === 'thinking') return 4;
    if (status === 'completed') return 7;
    return 0;
  }
  if (moving || status === 'cancelled') {
    const frames = ROBOT_STATUS_FRAMES.cancelled;
    return frames[Math.floor(Math.max(0, now) / ROBOT_WALKING_FRAME_STEP_MS) % frames.length];
  }
  const frames = ROBOT_STATUS_FRAMES[status] || ROBOT_STATUS_FRAMES.idle;
  const step = status === 'running' ? ROBOT_RUNNING_FRAME_STEP_MS : 0;
  return step
    ? frames[Math.floor(Math.max(0, now) / step) % frames.length]
    : frames[0];
}

export function robotRoleRowFor(role) {
  return characterRoleConfigFor(role).spriteRow;
}

export function robotRoleScaleFor(role) {
  return characterRoleConfigFor(role).fixedScale;
}

export function characterRenderAnchorFor(role, x, y, renderScale = 1) {
  const offset = characterRoleConfigFor(role).renderOffset;
  return Object.freeze({
    x: x + offset.x * renderScale,
    y: y + offset.y * renderScale,
  });
}

export function perspectiveScaleForY(y, role) {
  return characterRoleConfigFor(role).fixedScale;
}

export function depthSortedAgents(records) {
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) =>
      a.record.y - b.record.y
      || a.record.x - b.record.x
      || String(a.record.agent?.agentId || '').localeCompare(
        String(b.record.agent?.agentId || ''),
      )
      || a.index - b.index)
    .map(({ record }) => record);
}

export function depthBandForY(y) {
  const numericY = Number(y);
  const safeY = Number.isFinite(numericY) ? numericY : 280;
  return OFFICE_DEPTH_BANDS.find(({ minY, maxY }) => safeY >= minY && safeY <= maxY)?.name
    ?? 'front';
}

export function labelScaleForAgent(role, y) {
  return Math.min(1.05, Math.max(0.92, perspectiveScaleForY(y, role)));
}

export function agentHitAreaFor(x, y, role) {
  const renderScale = perspectiveScaleForY(y, role);
  const labelScale = labelScaleForAgent(role, y);
  const halfWidth = Math.max(60 * renderScale, 57 * labelScale);
  const top = y - 95 * renderScale;
  const bottom = y + 50 * labelScale;
  return Object.freeze({
    x: x - halfWidth,
    y: top,
    width: halfWidth * 2,
    height: bottom - top,
  });
}

export function agentSpriteObstacleFor(spriteBounds) {
  if (
    !Number.isFinite(spriteBounds?.left)
    || !Number.isFinite(spriteBounds?.top)
    || !Number.isFinite(spriteBounds?.right)
    || !Number.isFinite(spriteBounds?.bottom)
  ) return null;
  return Object.freeze({
    left: spriteBounds.left,
    top: spriteBounds.top,
    right: spriteBounds.right,
    bottom: spriteBounds.bottom,
  });
}

export function visibleSpriteBounds(
  imageData,
  frameCount = ROBOT_FRAME_COUNT,
  rowCount = 1,
  threshold = 16,
) {
  const { data, width, height } = imageData;
  const bounds = [];

  for (let row = 0; row < rowCount; row += 1) {
    const cellTop = Math.floor(row * height / rowCount);
    const cellBottom = Math.floor((row + 1) * height / rowCount);
    for (let frame = 0; frame < frameCount; frame += 1) {
      const cellLeft = Math.floor(frame * width / frameCount);
      const cellRight = Math.floor((frame + 1) * width / frameCount);
      const bound = {
        x: cellRight - cellLeft,
        y: cellBottom - cellTop,
        right: -1,
        bottom: -1,
      };
      for (let y = cellTop; y < cellBottom; y += 1) {
        for (let x = cellLeft; x < cellRight; x += 1) {
          if (data[(y * width + x) * 4 + 3] < threshold) continue;
          bound.x = Math.min(bound.x, x - cellLeft);
          bound.y = Math.min(bound.y, y - cellTop);
          bound.right = Math.max(bound.right, x - cellLeft);
          bound.bottom = Math.max(bound.bottom, y - cellTop);
        }
      }
      bounds.push(
        bound.right < bound.x || bound.bottom < bound.y
          ? null
          : {
              x: bound.x,
              y: bound.y,
              width: bound.right - bound.x + 1,
              height: bound.bottom - bound.y + 1,
            },
      );
    }
  }

  return bounds;
}

export function isRobotActionEffectPixel(red, green, blue, alpha, threshold = 16) {
  if (alpha < threshold) return false;
  const cyan = green >= 145 && blue >= 145 && green > red * 1.2;
  const magenta = red >= 145 && blue >= 135 && blue > green * 1.2;
  const blueEffect = blue >= 150 && blue > green * 1.35 && blue > red * 1.35;
  return cyan || magenta || blueEffect;
}

export function robotBodySpriteBounds(
  imageData,
  frameCount = ROBOT_FRAME_COUNT,
  rowCount = 1,
  threshold = 16,
) {
  const visible = visibleSpriteBounds(imageData, frameCount, rowCount, threshold);
  const { data, width, height } = imageData;
  const bounds = [];

  for (let row = 0; row < rowCount; row += 1) {
    const cellTop = Math.floor(row * height / rowCount);
    const cellBottom = Math.floor((row + 1) * height / rowCount);
    for (let frame = 0; frame < frameCount; frame += 1) {
      const cellLeft = Math.floor(frame * width / frameCount);
      const cellRight = Math.floor((frame + 1) * width / frameCount);
      const bound = {
        x: cellRight - cellLeft,
        y: cellBottom - cellTop,
        right: -1,
        bottom: -1,
      };
      for (let y = cellTop; y < cellBottom; y += 1) {
        for (let x = cellLeft; x < cellRight; x += 1) {
          const offset = (y * width + x) * 4;
          if (
            data[offset + 3] < threshold
            || isRobotActionEffectPixel(
              data[offset],
              data[offset + 1],
              data[offset + 2],
              data[offset + 3],
              threshold,
            )
          ) continue;
          const localX = x - cellLeft;
          const localY = y - cellTop;
          bound.x = Math.min(bound.x, localX);
          bound.y = Math.min(bound.y, localY);
          bound.right = Math.max(bound.right, localX);
          bound.bottom = Math.max(bound.bottom, localY);
        }
      }
      const body = bound.right < bound.x || bound.bottom < bound.y
        ? null
        : {
            x: bound.x,
            y: bound.y,
            width: bound.right - bound.x + 1,
            height: bound.bottom - bound.y + 1,
          };
      bounds.push(body || visible[row * frameCount + frame]);
    }
  }

  return bounds;
}

export function spriteBodyDestinationFor(
  visibleBounds,
  bodyBounds,
  anchorX,
  feetY,
  bodyDestinationHeight = ROBOT_BODY_DESTINATION_HEIGHT,
  bodySourceHeight = ROBOT_BODY_SOURCE_HEIGHT,
  roleScale = 1,
) {
  if (
    !Number.isFinite(visibleBounds?.width)
    || !Number.isFinite(visibleBounds?.height)
    || !Number.isFinite(bodyBounds?.width)
    || !Number.isFinite(bodyBounds?.height)
    || visibleBounds.width <= 0
    || visibleBounds.height <= 0
    || bodyBounds.width <= 0
    || bodyBounds.height <= 0
  ) return null;
  const normalizedBodyHeight = Math.max(1, Number(bodyDestinationHeight) || 1);
  const normalizedSourceHeight = Math.max(1, Number(bodySourceHeight) || 1);
  const scale = normalizedBodyHeight / normalizedSourceHeight
    * Math.max(0.01, Number(roleScale) || 1);
  const bodyCenterX = bodyBounds.x + bodyBounds.width / 2;
  const bodyBottom = bodyBounds.y + bodyBounds.height;
  const left = Number(anchorX) + (visibleBounds.x - bodyCenterX) * scale;
  const top = Number(feetY) + (visibleBounds.y - bodyBottom) * scale;
  const destination = Object.freeze({
    left,
    top,
    width: visibleBounds.width * scale,
    height: visibleBounds.height * scale,
    scale,
    body: Object.freeze({
      left: Number(anchorX) - bodyBounds.width * scale / 2,
      top: Number(feetY) - bodyBounds.height * scale,
      width: bodyBounds.width * scale,
      height: bodyBounds.height * scale,
    }),
  });
  return destination;
}

export function spriteDestinationFor(
  sourceBounds,
  anchorX,
  bottom,
  destinationHeight = 92,
  cellWidth = sourceBounds?.width,
  cellHeight = sourceBounds?.height,
) {
  if (
    !Number.isFinite(sourceBounds?.width)
    || !Number.isFinite(sourceBounds?.height)
    || sourceBounds.width <= 0
    || sourceBounds.height <= 0
  ) return null;
  const height = Math.max(1, Number(destinationHeight) || 1);
  const normalizedCellWidth = Math.max(1, Number(cellWidth) || sourceBounds.width);
  const normalizedCellHeight = Math.max(1, Number(cellHeight) || sourceBounds.height);
  const cellRenderWidth = height * normalizedCellWidth / normalizedCellHeight;
  const cellRenderHeight = height;
  const left = Number(anchorX) - cellRenderWidth / 2
    + (Number(sourceBounds.x) || 0) / normalizedCellWidth * cellRenderWidth;
  const top = Number(bottom) - cellRenderHeight
    + (Number(sourceBounds.y) || 0) / normalizedCellHeight * cellRenderHeight;
  return Object.freeze({
    left,
    top,
    width: sourceBounds.width / normalizedCellWidth * cellRenderWidth,
    height: sourceBounds.height / normalizedCellHeight * cellRenderHeight,
  });
}

export function normalizeOfficeAgentName(value, fallback = 'Agent') {
  if (typeof value !== 'string') return fallback;
  return value
    .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || fallback;
}

export function statusPresentation(status) {
  return STATUS_PRESENTATION[STATUSES.has(status) ? status : 'idle'];
}

export function agentLabelSecondaryText(agent, presentation = statusPresentation(agent?.status)) {
  if (agent?.role !== 'coordinator') return 'Open subagent chat';
  return agent.task || agent.detail || presentation.action;
}

export function hashAgentId(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function assignStationSlots(agentIds, capacity = STATIONS.length) {
  const ids = [...new Set(agentIds)].sort((a, b) => {
    const difference = hashAgentId(a) - hashAgentId(b);
    return difference || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0);
  });
  const assignments = new Map();
  const available = Math.max(1, capacity | 0);
  const occupied = new Set();

  for (const id of ids) {
    let slot = hashAgentId(id) % available;
    for (let attempt = 0; attempt < available && occupied.has(slot); attempt += 1) {
      slot = (slot + 1) % available;
    }
    if (occupied.has(slot)) slot = assignments.size % available;
    assignments.set(id, slot);
    occupied.add(slot);
  }
  return assignments;
}

export function normalizeDomain(value) {
  return AGENT_DOMAINS.find((domain) => domain.toLowerCase() === String(value).toLowerCase())
    ?? 'General';
}

export function domainWorkPointFor(domain) {
  const normalized = normalizeDomain(domain);
  const point = DOMAIN_WORK_SPOTS.find((entry) => entry.domain === normalized);
  return Object.freeze({ x: point.x, y: point.y, domain: point.domain });
}

export function domainCenterFor(domain) {
  return domainWorkPointFor(domain);
}

export function agentTargetsCollide(
  left,
  right,
  { horizontal = 108, vertical = 68 } = {},
) {
  return Boolean(
    left
    && right
    && Math.abs(Number(left.x) - Number(right.x)) < horizontal
    && Math.abs(Number(left.y) - Number(right.y)) < vertical,
  );
}

function clampTarget(target, slot) {
  return Object.freeze({
    x: Math.max(64, Math.min(OFFICE_WIDTH - 64, target.x)),
    y: Math.max(96, Math.min(OFFICE_HEIGHT - 64, target.y)),
    slot,
  });
}

function activityTargetFor(role, activity, slot = 0) {
  if (role !== 'judge' && role !== 'specialist') return null;
  const stationKind = activity === 'terminal' ? 'terminal'
    : ['search', 'read', 'edit'].includes(activity) ? activity
      : 'specialist';
  const stationIndex = {
    search: 0,
    read: 1,
    edit: 2,
    terminal: 3,
    specialist: 5,
    judge: 4,
  }[role === 'judge' ? 'judge' : stationKind];
  const [stationX, stationY] = STATIONS[stationIndex];
  const activityOffsets = {
    search: [-18, 0],
    read: [0, 0],
    edit: [18, 0],
    terminal: [0, 18],
  };
  const [offsetX, offsetY] = activityOffsets[activity] || activityOffsets.edit;
  return Object.freeze({ x: stationX + offsetX, y: stationY + offsetY, slot });
}

export function activityKindForAgent(agent) {
  const history = Array.isArray(agent?.activityHistory) ? agent.activityHistory : [];
  const latestKind = String(history.at(-1)?.kind || '').toLowerCase();
  if (['search', 'read', 'edit', 'terminal', 'attention'].includes(latestKind)) {
    return latestKind;
  }
  if (['idle', 'complete', 'completed', 'error', 'cancelled'].includes(latestKind)) return '';
  if (['idle', 'completed', 'failed', 'cancelled'].includes(agent?.status)) return '';
  const value = `${agent?.task || ''} ${agent?.detail || ''}`.toLowerCase();
  if (/\b(search|find|lookup|inspect)\w*\b/.test(value)) return 'search';
  if (/\b(read|review|open|view|document)\w*\b/.test(value)) return 'read';
  if (/\b(command|terminal|run|test|build|lint)\w*\b/.test(value)) return 'terminal';
  if (/\b(edit|implement|write|fix|update|patch)\w*\b/.test(value)) return 'edit';
  return 'edit';
}

export function separateAgentTargets(records) {
  const stableRecords = [...records].sort((left, right) => {
    const leftAro = left.role === 'coordinator'
      && /^aro(?:$|[\s._:-])/.test(String(left.agentId).toLowerCase());
    const rightAro = right.role === 'coordinator'
      && /^aro(?:$|[\s._:-])/.test(String(right.agentId).toLowerCase());
    return Number(rightAro) - Number(leftAro)
      || Number(right.role === 'coordinator') - Number(left.role === 'coordinator')
      || String(left.agentId).localeCompare(String(right.agentId));
  });
  const offsets = [
    [0, 0],
    [-116, 0],
    [116, 0],
    [0, -76],
    [0, 76],
    [-116, -76],
    [116, -76],
    [-116, 76],
    [116, 76],
  ];
  const occupied = [];
  const targets = new Map();
  for (const record of stableRecords) {
    const base = record.target ?? record;
    const candidates = [...offsets];
    for (let ring = 2; ring <= 5; ring += 1) {
      candidates.push(
        [-116 * ring, 0],
        [116 * ring, 0],
        [0, -76 * ring],
        [0, 76 * ring],
      );
    }
    const target = candidates
      .map(([x, y]) => clampTarget({
        x: Number(base.x) + x,
        y: Number(base.y) + y,
      }, base.slot ?? record.slot ?? 0))
      .find((candidate) => {
        const domainCenter = domainWorkPointFor(base.domain ?? record.domain);
        const distance = Math.hypot(candidate.x - domainCenter.x, candidate.y - domainCenter.y);
        const staysInRoleArea = record.role === 'specialist'
          ? distance <= DOMAIN_AREA_RADIUS
          : record.role === 'judge'
            ? distance >= DOMAIN_AREA_RADIUS
            : true;
        return occupied.every((other) => !agentTargetsCollide(candidate, other))
          && stationSafePosition(candidate)
          && staysInRoleArea;
      });
    const resolved = target ?? clampTarget(base, base.slot ?? record.slot ?? 0);
    targets.set(record.agentId, resolved);
    occupied.push(resolved);
  }
  return targets;
}

function stationPosition(slot) {
  const [x, y] = STATIONS[slot % STATIONS.length];
  const overflow = Math.floor(slot / STATIONS.length);
  return {
    x: x + (overflow % 2 ? 18 : -18),
    y: y - overflow * 8,
    slot,
  };
}

export function agentPositionFor(
  role,
  stage,
  slot = 0,
  status = '',
  activity = '',
  domain = 'General',
) {
  if (role === 'coordinator') {
    return Object.freeze({
      x: COORDINATOR_STAND_POSITION.x,
      y: COORDINATOR_STAND_POSITION.y,
      slot,
    });
  }
  const workPoint = domainWorkPointFor(domain);
  const direction = ((Math.max(0, Number(slot) || 0) * 137.5) + 22.5) * Math.PI / 180;
  const distance = role === 'judge'
    ? DOMAIN_AREA_RADIUS + 28
    : 24 + (Math.max(0, Number(slot) || 0) % 3) * 10;
  return Object.freeze({
    x: Math.round(workPoint.x + Math.cos(direction) * distance),
    y: Math.round(workPoint.y + Math.sin(direction) * distance),
    domain: workPoint.domain,
    slot,
  });
}

export function nearestDiagnosticPointFor(position) {
  const x = Number(position?.x) || 0;
  const y = Number(position?.y) || 0;
  const reachable = PERIPHERAL_DIAGNOSTIC_POINTS.filter(stationSafePosition);
  return (reachable.length ? reachable : PERIPHERAL_DIAGNOSTIC_POINTS).reduce((nearest, point) => {
    if (!nearest) return point;
    const distance = Math.hypot(point.x - x, point.y - y);
    const nearestDistance = Math.hypot(nearest.x - x, nearest.y - y);
    return distance < nearestDistance
      || (distance === nearestDistance && point.id < nearest.id)
      ? point
      : nearest;
  }, null);
}

function movementTarget(point, phase, holdMs = 0) {
  return Object.freeze({
    x: Number(point.x),
    y: Number(point.y),
    phase,
    holdMs,
  });
}

export function createAgentMovementState(agent, homeTarget, position = homeTarget, now = 0) {
  return {
    phase: 'domain',
    target: Object.freeze({ x: homeTarget.x, y: homeTarget.y }),
    homeTarget: Object.freeze({ x: homeTarget.x, y: homeTarget.y }),
    queue: [],
    phaseStartedAt: Number(now) || 0,
    lastStage: undefined,
    lastStatus: undefined,
    x: Number(position?.x ?? homeTarget.x),
    y: Number(position?.y ?? homeTarget.y),
  };
}

export function transitionAgentMovement(movement, agent, homeTarget, now = 0) {
  const state = movement ?? createAgentMovementState(agent, homeTarget, homeTarget, now);
  const nextStage = agent?.stage;
  const nextStatus = agent?.status;
  const stageEntered = nextStage === 'dispatch' && state.lastStage !== 'dispatch';
  const failureEntered = nextStatus === 'failed' && state.lastStatus !== 'failed';
  state.homeTarget = Object.freeze({ x: homeTarget.x, y: homeTarget.y });

  if (failureEntered) {
    const diagnostic = nearestDiagnosticPointFor(state);
    state.phase = 'diagnostic-outbound';
    state.target = movementTarget(diagnostic, 'diagnostic-outbound');
    state.queue = [movementTarget(diagnostic, 'diagnostic', 0)];
    state.phaseStartedAt = Number(now) || 0;
  } else if (
    nextStatus === 'failed'
    && ['diagnostic-outbound', 'diagnostic'].includes(state.phase)
  ) {
    // A repeated failed snapshot is intentionally a no-op until retention removes it.
  } else if (stageEntered && nextStatus !== 'failed') {
    state.phase = 'dispatch-outbound';
    state.target = movementTarget(
      DISPATCH_INTERACTION_POINT,
      'dispatch-outbound',
    );
    state.queue = [
      movementTarget(DISPATCH_INTERACTION_POINT, 'dispatch-attention', DISPATCH_VISIT_DURATION_MS),
      movementTarget(homeTarget, 'dispatch-return'),
      movementTarget(homeTarget, 'domain', 0),
    ];
    state.phaseStartedAt = Number(now) || 0;
  } else if (state.phase === 'dispatch-return' || state.phase === 'domain') {
    state.target = movementTarget(homeTarget, state.phase);
  } else {
    for (let index = state.queue.length - 1; index >= 0; index -= 1) {
      if (!state.queue[index].phase.startsWith('dispatch-return')
        && state.queue[index].phase !== 'domain') continue;
      state.queue[index] = movementTarget(homeTarget, state.queue[index].phase);
      break;
    }
  }

  state.lastStage = nextStage;
  state.lastStatus = nextStatus;
  return state;
}

export function advanceAgentMovement(movement, now, deltaMs) {
  const state = movement;
  if (!state) return movement;
  const elapsed = Math.max(0, Number(deltaMs) || 0);
  const timestamp = Number(now) || 0;
  const target = state.target;

  if (state.phase === 'dispatch-attention') {
    const holdMs = Number(state.target?.holdMs) || DISPATCH_VISIT_DURATION_MS;
    if (timestamp - state.phaseStartedAt >= holdMs) {
      state.target = state.queue.shift() || movementTarget(state.homeTarget, 'domain');
      state.phase = state.target.phase;
      state.phaseStartedAt = timestamp;
    }
    return state;
  }
  if (state.phase === 'diagnostic') return state;

  const distance = Math.hypot(target.x - state.x, target.y - state.y);
  const step = AGENT_MOVEMENT_SPEED_PX_PER_SECOND * elapsed / 1000;
  if (distance <= Math.max(0.5, step)) {
    state.x = target.x;
    state.y = target.y;
    state.target = state.queue.shift() || movementTarget(state.target, 'domain');
    state.phase = state.target.phase;
    state.phaseStartedAt = timestamp;
    if (state.phase === 'domain') {
      state.target = movementTarget(state.homeTarget, 'domain');
      state.queue = [];
    } else if (state.phase === 'diagnostic') {
      state.queue = [];
    }
    return state;
  }
  if (step > 0) {
    state.x += (target.x - state.x) / distance * step;
    state.y += (target.y - state.y) / distance * step;
  }
  return state;
}

export function movementPoseFor(state) {
  if (state?.phase === 'dispatch-attention') return 'attention';
  if (state?.phase === 'diagnostic' || state?.phase === 'diagnostic-outbound') return 'read';
  return '';
}

export function facingDirectionFor(currentX, targetX, previousDirection = 1) {
  const delta = Number(targetX) - Number(currentX);
  if (Math.abs(delta) < 0.5 || !Number.isFinite(delta)) {
    return previousDirection < 0 ? -1 : 1;
  }
  return delta < 0 ? -1 : 1;
}

export function judgeReviewTargetFor(specialists) {
  const specialist = specialists.find(
    (agent) => agent.status === 'running' || agent.stage === 'running' || agent.stage === 'review',
  );
  if (!specialist) return null;
  return Object.freeze({
    x: specialist.x - 34,
    y: specialist.y - 22,
  });
}

function segmentIntersectsBounds(start, end, bounds, clearance = 0) {
  const minX = bounds.left - clearance;
  const maxX = bounds.right + clearance;
  const minY = bounds.top - clearance;
  const maxY = bounds.bottom + clearance;
  let near = 0;
  let far = 1;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  for (const [origin, direction, minimum, maximum] of [
    [start.x, dx, minX, maxX],
    [start.y, dy, minY, maxY],
  ]) {
    if (direction === 0) {
      if (origin < minimum || origin > maximum) return false;
      continue;
    }
    let first = (minimum - origin) / direction;
    let last = (maximum - origin) / direction;
    if (first > last) [first, last] = [last, first];
    near = Math.max(near, first);
    far = Math.min(far, last);
    if (near > far) return false;
  }
  return far >= 0 && near <= 1;
}

export function stationSafePosition(position) {
  if (!position) return false;
  const point = { x: Number(position.x), y: Number(position.y) };
  return Number.isFinite(point.x)
    && Number.isFinite(point.y)
    && point.x >= 0
    && point.x <= OFFICE_WIDTH
    && point.y >= 0
    && point.y <= OFFICE_HEIGHT
    && !OFFICE_OBJECT_BOUNDS.some(({ bounds }) =>
      point.x >= bounds.left
      && point.x <= bounds.right
      && point.y >= bounds.top
      && point.y <= bounds.bottom);
}

export function agentRouteFor(start, target) {
  return Object.freeze([]);
}

export function agentRoutePointFor(start, target) {
  const targetX = Number(target?.x);
  const targetY = Number(target?.y);
  const safeTargetX = Number.isFinite(targetX) ? targetX : COORDINATOR_STAND_POSITION.x;
  const safeTargetY = Number.isFinite(targetY) ? targetY : COORDINATOR_STAND_POSITION.y;
  return Object.freeze({ x: safeTargetX, y: safeTargetY, direct: true });
}

function polygon(context, points, fill, stroke) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1.5;
    context.stroke();
  }
}

function line(context, points, color, width = 2) {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke();
}

function text(context, value, x, y, options = {}) {
  context.font = `${options.bold ? '700 ' : ''}${options.size || 13}px ui-monospace, monospace`;
  context.textAlign = options.align || 'center';
  context.textBaseline = 'middle';
  context.fillStyle = options.color || '#dceaf4';
  context.fillText(String(value), Math.round(x), Math.round(y));
}

function rect(context, x, y, width, height, color, radius = 0) {
  context.fillStyle = color;
  if (!radius) {
    context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
    return;
  }
  context.beginPath();
  context.roundRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height), radius);
  context.fill();
}

function truncate(value, max = 20) {
  const string = String(value || '');
  return string.length > max ? `${string.slice(0, max - 1)}…` : string;
}

function drawActivityIcon(context, icon, x, y, scale, color) {
  context.save();
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 1.25 * scale;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  if (icon === 'search') {
    context.arc(x - 1 * scale, y - 1 * scale, 3.5 * scale, 0, Math.PI * 2);
    context.moveTo(x + 1.8 * scale, y + 1.8 * scale);
    context.lineTo(x + 5.2 * scale, y + 5.2 * scale);
  } else if (icon === 'read') {
    context.roundRect(x - 5 * scale, y - 5 * scale, 10 * scale, 11 * scale, 1.2 * scale);
    context.moveTo(x - 2.5 * scale, y - 1.5 * scale);
    context.lineTo(x + 2.5 * scale, y - 1.5 * scale);
    context.moveTo(x - 2.5 * scale, y + 1.5 * scale);
    context.lineTo(x + 2.5 * scale, y + 1.5 * scale);
  } else if (icon === 'edit') {
    context.moveTo(x - 4.5 * scale, y + 4.5 * scale);
    context.lineTo(x + 3.5 * scale, y - 3.5 * scale);
    context.lineTo(x + 5 * scale, y - 2 * scale);
    context.lineTo(x - 3 * scale, y + 6 * scale);
    context.closePath();
  } else if (icon === 'terminal') {
    context.moveTo(x - 4 * scale, y - 3.5 * scale);
    context.lineTo(x, y);
    context.lineTo(x - 4 * scale, y + 3.5 * scale);
    context.moveTo(x + 1 * scale, y + 3.5 * scale);
    context.lineTo(x + 5 * scale, y + 3.5 * scale);
  } else if (icon === 'agent') {
    context.arc(x, y - 3 * scale, 2.2 * scale, 0, Math.PI * 2);
    context.moveTo(x - 4.5 * scale, y + 5 * scale);
    context.arc(x, y + 2 * scale, 4.5 * scale, Math.PI, Math.PI * 2);
  } else if (icon === 'complete') {
    context.moveTo(x - 4.5 * scale, y);
    context.lineTo(x - 1 * scale, y + 3.5 * scale);
    context.lineTo(x + 5 * scale, y - 4 * scale);
  } else if (icon === 'error') {
    context.moveTo(x - 4 * scale, y - 4 * scale);
    context.lineTo(x + 4 * scale, y + 4 * scale);
    context.moveTo(x + 4 * scale, y - 4 * scale);
    context.lineTo(x - 4 * scale, y + 4 * scale);
  } else {
    context.arc(x, y, 3.5 * scale, 0, Math.PI * 2);
    context.moveTo(x - 3.5 * scale, y);
    context.lineTo(x + 3.5 * scale, y);
  }
  context.stroke();
  context.restore();
}

export function fitCanvasText(value, maxWidth, measureWidth) {
  const string = String(value || '');
  const widthOf = typeof measureWidth === 'function'
    ? measureWidth
    : (candidate) => Array.from(candidate).length;
  const availableWidth = Math.max(0, Number(maxWidth) || 0);
  if (widthOf(string) <= availableWidth) return string;

  const ellipsis = ['…', '...'].find((candidate) => widthOf(candidate) <= availableWidth) || '';
  const characters = Array.from(string);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = `${characters.slice(0, middle).join('')}${ellipsis}`;
    if (widthOf(candidate) <= availableWidth) low = middle;
    else high = middle - 1;
  }
  return `${characters.slice(0, low).join('')}${ellipsis}`;
}

export function activityIconForEntry(entry) {
  const explicit = String(entry?.icon || entry?.kind || '').toLowerCase();
  if (['search', 'read', 'edit', 'terminal', 'agent', 'complete', 'error'].includes(explicit)) {
    return explicit;
  }
  const text = String(entry?.text || entry || '').toLowerCase();
  if (text.startsWith('failed:') || text.startsWith('stopped')) return 'error';
  if (text.startsWith('finished:') || text.startsWith('completed ')) return 'complete';
  if (text.startsWith('search')) return 'search';
  if (text.startsWith('read')) return 'read';
  if (text.startsWith('edit')) return 'edit';
  if (
    text.startsWith('run')
    || /^(?:gh|git|npm|pnpm|yarn|dotnet|node|python)\b/.test(text)
  ) return 'terminal';
  if (text.startsWith('dispatch') || text.startsWith('delegate')) return 'agent';
  return 'activity';
}

export function selectedAgentBubbleEntries(agent) {
  if (!agent) return [];
  const history = Array.isArray(agent.activityHistory)
    ? agent.activityHistory
      .map((value) => {
        const raw = typeof value === 'string'
          ? { text: value }
          : value;
        const activityText = String(raw?.text || '').trim().slice(0, 500);
        if (!activityText) return null;
        return Object.freeze({
          text: activityText,
          icon: activityIconForEntry(raw),
          ...(raw?.completed === true ? { completed: true } : {}),
        });
      })
      .filter(Boolean)
    : [];
  if (history.length) return history;
  const activity = agentChatText(agent);
  return activity
    ? [{
        text: activity,
        icon: activityIconForEntry({ text: activity }),
        ...(agent.status === 'completed' ? { completed: true } : {}),
      }]
    : [];
}

export function selectedAgentBubbleLines(agent) {
  return selectedAgentBubbleEntries(agent).map(({ text }) => text);
}

export function actionNameForEntry(entry) {
  const icon = activityIconForEntry(entry);
  return Object.freeze({
    search: 'Search',
    read: 'Read',
    edit: 'Edit',
    terminal: 'Run',
    agent: 'Agent',
    complete: 'Done',
    error: 'Failed',
  })[icon] || 'Action';
}

function sameActivityEntries(left, right) {
  return left?.text === right?.text
    && left?.icon === right?.icon
    && left?.completed === right?.completed;
}

export function appendAgentActionLog(existingLog, previousEntries, nextEntries, now) {
  const before = Array.isArray(previousEntries) ? previousEntries : [];
  const after = Array.isArray(nextEntries) ? nextEntries : [];
  let overlap = Math.min(before.length, after.length);
  while (overlap > 0) {
    const oldTail = before.slice(before.length - overlap);
    const newHead = after.slice(0, overlap);
    if (oldTail.every((entry, index) => sameActivityEntries(entry, newHead[index]))) break;
    overlap -= 1;
  }
  const additions = after.slice(overlap).map((entry, index) => Object.freeze({
    ...entry,
    name: actionNameForEntry(entry),
    observedAt: Number(now) + index,
  }));
  return Object.freeze([
    ...(Array.isArray(existingLog) ? existingLog : []),
    ...additions,
  ]);
}

export function activeAgentActionLog(log, now, durationMs = ACTION_LABEL_DURATION_MS) {
  return (Array.isArray(log) ? log : [])
    .filter((entry) =>
      Number.isFinite(entry?.observedAt)
      && Number(now) - entry.observedAt < durationMs);
}

export function overheadAgentActionEntries(
  agent,
  log = [],
  now = 0,
  durationMs = ACTION_LABEL_DURATION_MS,
) {
  const entries = selectedAgentBubbleEntries(agent);
  const logged = Array.isArray(log) ? log : [];
  let searchFrom = 0;
  return entries.map((entry) => {
    const loggedIndex = logged.findIndex(
      (candidate, index) => index >= searchFrom && sameActivityEntries(candidate, entry),
    );
    const match = loggedIndex >= 0 ? logged[loggedIndex] : null;
    if (loggedIndex >= 0) searchFrom = loggedIndex + 1;
    if (
      Number.isFinite(match?.observedAt)
      && Number(now) - match.observedAt >= durationMs
    ) return null;
    return Object.freeze({
      ...entry,
      name: actionNameForEntry(entry),
      observedAt: Number.isFinite(match?.observedAt) ? match.observedAt : Number(now),
    });
  }).filter(Boolean);
}

function presentationActionForStatus(status) {
  return STATUS_PRESENTATION[status]?.action || 'Waiting';
}

const AGENT_CHAT_BUBBLE_BASE_ANCHOR_OFFSET = Object.freeze({ x: 0, y: -72 });
export const AGENT_CHAT_BUBBLE_ROLE_ANCHOR_OFFSETS = Object.freeze(
  Object.fromEntries(
    Object.entries(CHARACTER_ROLE_CONFIG).map(([role, config]) => [
      role,
      config.bubbleOffset,
    ]),
  ),
);

export function agentChatBubbleAnchorOffsetFor(role) {
  return characterRoleConfigFor(role).bubbleOffset;
}

export function agentChatBubbleAnchorFor(role, x, y, renderScale = 1) {
  const roleOffset = agentChatBubbleAnchorOffsetFor(role);
  return Object.freeze({
    x: x + (AGENT_CHAT_BUBBLE_BASE_ANCHOR_OFFSET.x + roleOffset.x) * renderScale,
    y: y + (AGENT_CHAT_BUBBLE_BASE_ANCHOR_OFFSET.y - roleOffset.y) * renderScale,
  });
}

export function agentChatBubbleBottomFor(role, y, renderScale = 1) {
  return agentChatBubbleAnchorFor(role, 0, y, renderScale).y;
}

export function agentChatText(agent) {
  if (!agent) return '';
  const task = String(agent.task || '').trim();
  const detail = String(agent.detail || '').trim();
  const normalize = (value) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const generic = (value) =>
    /^(?:working|waiting|idle|running|completed|failed|cancelled|thinking|approved|attention needed|departing|local coordinator|using tool|finished agent)$/i.test(value);
  if (!detail) return generic(task) ? '' : task;
  if (!task) return generic(detail) ? '' : detail;
  if (normalize(task) === normalize(detail)) return generic(detail) ? '' : detail;
  if (generic(detail)) return generic(task) ? '' : task;
  if (generic(task)) return detail;
  if (normalize(detail).includes(normalize(task))) return detail;
  return detail;
}

export function agentChatBubbleDimensionsFor(lines, renderScale = 1) {
  const scale = Math.max(0.5, Number(renderScale) || 1);
  const lineCount = Math.max(1, Array.isArray(lines) ? lines.length : 0);
  return Object.freeze({
    width: 340 * scale,
    height: lineCount * 18 * scale,
  });
}

export function placeAgentChatBubble(
  anchor,
  width,
  height,
  obstacles = [],
  occupied = [],
  { left = 8, top = 8, right = OFFICE_WIDTH - 8, bottom = OFFICE_HEIGHT - 8 } = {},
) {
  const numericWidth = Math.max(1, Number(width) || 1);
  const numericHeight = Math.max(1, Number(height) || 1);
  const gap = 12;
  const normalizeBounds = (value) => {
    if (Number.isFinite(value?.x) && Number.isFinite(value?.width)) {
      return {
        left: Number(value.x),
        top: Number(value.y),
        right: Number(value.x) + Number(value.width),
        bottom: Number(value.y) + Number(value.height),
      };
    }
    if (
      Number.isFinite(value?.left)
      && Number.isFinite(value?.top)
      && Number.isFinite(value?.right)
      && Number.isFinite(value?.bottom)
    ) {
      return {
        left: value.left,
        top: value.top,
        right: value.right,
        bottom: value.bottom,
      };
    }
    return null;
  };
  const agentBlockers = obstacles.map(normalizeBounds).filter(Boolean);
  const bubbleBlockers = occupied.map(normalizeBounds).filter(Boolean);
  const blockers = [...agentBlockers, ...bubbleBlockers];
  const baseX = Number(anchor?.x) || 0;
  const baseBottom = Number(anchor?.bottom ?? anchor?.y) || 0;
  const candidateLefts = [
    baseX - numericWidth / 2,
    left,
    right - numericWidth,
  ];
  const candidateBottoms = [
    baseBottom,
    top + numericHeight,
    bottom,
  ];
  for (const blocker of blockers) {
    candidateLefts.push(
      blocker.left - numericWidth - gap,
      blocker.right + gap,
    );
    candidateBottoms.push(
      blocker.top - gap,
      blocker.bottom + numericHeight + gap,
    );
  }
  const intersects = (box, other) =>
    box.left < other.right
    && box.right > other.left
    && box.top < other.bottom
    && box.bottom > other.top;
  const boxesByPosition = new Map();
  for (const candidateLeft of candidateLefts) {
    const bubbleLeft = Math.max(left, Math.min(right - numericWidth, candidateLeft));
    for (const candidateBottom of candidateBottoms) {
      const safeBottom = Math.max(
        top + numericHeight,
        Math.min(bottom, candidateBottom),
      );
      const key = `${bubbleLeft}:${safeBottom}`;
      if (boxesByPosition.has(key)) continue;
      boxesByPosition.set(key, Object.freeze({
        left: bubbleLeft,
        top: safeBottom - numericHeight,
        right: bubbleLeft + numericWidth,
        bottom: safeBottom,
        x: bubbleLeft + numericWidth / 2,
      }));
    }
  }
  const boxes = [...boxesByPosition.values()].sort((first, second) =>
    Math.hypot(first.x - baseX, first.bottom - baseBottom)
      - Math.hypot(second.x - baseX, second.bottom - baseBottom)
    || first.top - second.top
    || first.left - second.left);
  const clearOfBubbles = (box) =>
    bubbleBlockers.every((blocker) => !intersects(box, blocker));
  return boxes.find((box) =>
    clearOfBubbles(box)
    && agentBlockers.every((blocker) => !intersects(box, blocker)))
    ?? boxes.find(clearOfBubbles)
    ?? null;
}

export function agentChatBubbleTailXFor(
  characterX,
  placement,
  renderScale = 1,
  tailHalfWidth = 7,
) {
  const left = Number(placement?.left);
  const right = Number(placement?.right);
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    return Number.isFinite(Number(characterX)) ? Number(characterX) : 0;
  }
  const scale = Math.max(0, Number(renderScale) || 1);
  const bubbleHalfWidth = Math.max(0, (right - left) / 2);
  const inset = Math.min(
    bubbleHalfWidth,
    Math.max(8 * scale, Math.max(0, Number(tailHalfWidth) || 0) * scale),
  );
  const safeLeft = left + inset;
  const safeRight = Math.max(safeLeft, right - inset);
  const x = Number(characterX);
  return Math.max(safeLeft, Math.min(safeRight, Number.isFinite(x) ? x : (left + right) / 2));
}

export function wrapChatLines(value, maxChars = 48, maxLines = 3) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = '';
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      let remainder = word;
      while (remainder.length > maxChars) {
        lines.push(remainder.slice(0, maxChars));
        remainder = remainder.slice(maxChars);
      }
      line = remainder;
      continue;
    }
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxChars - 1)}…`;
  }
  return lines;
}

export function agentChatBubbleRows(entries, maxChars = 48) {
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => ({
      ...entry,
      lines: wrapChatLines(entry.text, maxChars, 100),
    }))
    .filter((entry) => entry.lines.length > 0);
}

export function agentChatOpacity(
  now,
  chatAt,
  durationMs = ACTION_LABEL_DURATION_MS,
  reducedMotion = false,
  expanded = false,
) {
  if (!Number.isFinite(chatAt)) return 0;
  if (expanded) return 1;
  const elapsed = Math.max(0, Number(now) - chatAt);
  if (elapsed >= durationMs) return 0;
  if (reducedMotion) return elapsed < durationMs ? 1 : 0;
  if (elapsed < 250) return elapsed / 250;
  if (elapsed > durationMs - 1400) return (durationMs - elapsed) / 1400;
  return 1;
}

export class WorkflowOffice {
  constructor(canvas, { onSelect } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.onSelect = onSelect;
    this.agents = new Map();
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.selectedId = '';
    this.frame = 0;
    this.hitAreas = [];
    this.bubbleAreas = [];
    this.robotSprite = null;
    this.backgroundImage = null;
    this.flow = undefined;
    this.canvas.addEventListener('click', (event) => this.#handleClick(event));
    this.motionQuery.addEventListener?.('change', (event) => {
      this.reducedMotion = event.matches;
      this.#snapMotion();
      this.draw(performance.now());
      if (!this.reducedMotion) this.#loop();
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.#loadRobotSprite();
    this.#loadBackground();
    this.#loop();
  }

  update(agents, flow) {
    this.flow = flow;
    const capacity = Math.max(STATIONS.length, agents.length);
    const slots = assignStationSlots(agents.map((agent) => agent.agentId), capacity);
    const nameCounts = new Map();
    for (const agent of agents) {
      const name = normalizeOfficeAgentName(agent.name || agent.agentId);
      nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
    }
    const currentIds = new Set(agents.map((agent) => agent.agentId));
    const newIds = new Set();
    for (const [id] of this.agents) {
      if (!currentIds.has(id)) this.agents.delete(id);
    }
    for (const agent of agents) {
      const target = agentPositionFor(
        agent.role,
        agent.stage,
        slots.get(agent.agentId),
        agent.status,
        activityKindForAgent(agent),
        agent.domain,
      );
      const previous = this.agents.get(agent.agentId);
      const baseName = normalizeOfficeAgentName(agent.name || agent.agentId);
      const agentLabel = nameCounts.get(baseName) > 1
        ? `${baseName} · ${String(agent.agentId).slice(-4)}`
        : baseName;
      if (previous) {
          const previousStage = previous.agent.stage;
          const previousSignature = [
            previous.agent.status,
            previous.agent.stage,
            previous.agent.task,
            previous.agent.detail,
            previous.agent.model,
            JSON.stringify(previous.agent.activityHistory || []),
          ].join('|');
          const nextSignature = [
            agent.status,
            agent.stage,
            agent.task,
            agent.detail,
            agent.model,
            JSON.stringify(agent.activityHistory || []),
          ].join('|');
        previous.agent = agent;
        previous.agentLabel = agentLabel;
        previous.target = target;
        if (agent.role === 'coordinator') {
          previous.x = target.x;
          previous.y = target.y;
          previous.routeVia = [];
        }
          if (previousSignature !== nextSignature) {
            previous.chatAt = performance.now();
            previous.chatText = agentChatText(agent);
            previous.chatLines = selectedAgentBubbleLines(agent);
            const nextEntries = selectedAgentBubbleEntries(agent);
            previous.actionLog = appendAgentActionLog(
              previous.actionLog,
              previous.chatEntries,
              nextEntries,
              performance.now(),
            );
            previous.chatEntries = nextEntries;
            previous.actionKind = activityKindForAgent(agent);
          }
          if (agent.role !== 'coordinator') {
            previous.routeVia = [...agentRouteFor(previous, target)];
          }
          if (previousStage !== agent.stage) {
            previous.stageChangedAt = performance.now();
          }
        if (previous.status !== agent.status && this.reducedMotion) {
          previous.x = target.x;
          previous.y = target.y;
        }
        previous.status = agent.status;
      } else {
        newIds.add(agent.agentId);
        this.agents.set(agent.agentId, {
          agent,
          agentLabel,
          status: agent.status,
          target,
          x: target.x,
          y: target.y,
          accent: `hsl(${hashAgentId(agent.agentId) % 360} 72% 62%)`,
          stageChangedAt: 0,
          chatAt: 0,
          chatText: '',
          chatLines: [],
          chatEntries: [],
          actionLog: [],
          actionKind: activityKindForAgent(agent),
          routeVia: [],
          movement: null,
          facingDirection: 1,
        });
      }
    }
    const separatedTargets = separateAgentTargets(
      [...this.agents.values()].map((record) => ({
        agentId: record.agent.agentId,
        role: record.agent.role,
        domain: record.agent.domain,
        stage: record.agent.stage,
        target: record.target,
      })),
    );
    for (const record of this.agents.values()) {
      const separated = separatedTargets.get(record.agent.agentId);
      if (!separated) continue;
      const targetChanged =
        record.target.x !== separated.x || record.target.y !== separated.y;
      record.target = separated;
      if (
        newIds.has(record.agent.agentId)
        || this.reducedMotion
        || record.agent.role === 'coordinator'
      ) {
        record.x = separated.x;
        record.y = separated.y;
      } else if (targetChanged && record.agent.role !== 'coordinator') {
        record.routeVia = [...agentRouteFor(record, separated)];
      }
      if (record.agent.role === 'coordinator') {
        record.routeVia = [];
      } else {
        const observedAt = performance.now();
        if (!record.movement) {
          record.movement = createAgentMovementState(
            record.agent,
            separated,
            { x: record.x, y: record.y },
            observedAt,
          );
        } else {
          record.movement.x = record.x;
          record.movement.y = record.y;
        }
        transitionAgentMovement(record.movement, record.agent, separated, observedAt);
      }
      if (newIds.has(record.agent.agentId)) {
        const observedAt = performance.now();
        record.chatAt = observedAt;
        record.chatText = agentChatText(record.agent);
        record.chatLines = selectedAgentBubbleLines(record.agent);
        record.chatEntries = selectedAgentBubbleEntries(record.agent);
        record.actionLog = appendAgentActionLog(
          [],
          [],
          record.chatEntries,
          observedAt,
        );
      }
    }
    this.draw(performance.now());
  }

  select(agentId) {
    this.selectedId = agentId;
    this.draw(performance.now());
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.max(1, Math.round(bounds.width * ratio));
    this.canvas.height = Math.max(1, Math.round(bounds.width * OFFICE_HEIGHT / OFFICE_WIDTH * ratio));
    this.context.setTransform(
      this.canvas.width / OFFICE_WIDTH,
      0,
      0,
      this.canvas.height / OFFICE_HEIGHT,
      0,
      0,
    );
    this.context.imageSmoothingEnabled = true;
    this.draw(performance.now());
  }

  draw(now) {
    if (!this.context) return;
    const context = this.context;
    context.save();
    context.setTransform(
      this.canvas.width / OFFICE_WIDTH,
      0,
      0,
      this.canvas.height / OFFICE_HEIGHT,
      0,
      0,
    );
    this.#drawScene(now);
    this.hitAreas = [];
    this.bubbleAreas = [];
    this.#drawActivityInteractions(now);
    const records = [...this.agents.values()];
    const depthRecords = depthSortedAgents(records);
    for (const record of depthRecords) this.#advanceAndDraw(record, now);
    for (const record of depthRecords) this.#drawAgentLabel(record);
    for (const record of depthRecords) this.#drawAgentChatBubbleFor(record, now);
    if (this.agents.size === 0) this.#drawEmpty();
    context.restore();
  }

  #loop() {
    cancelAnimationFrame(this.frame);
    const tick = (now) => {
      this.draw(now);
      if (!this.reducedMotion) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  #snapMotion() {
    for (const record of this.agents.values()) {
      const coordinator = record.agent.role === 'coordinator';
      const failed = !coordinator && record.status === 'failed';
      const endpoint = failed
        ? record.movement?.target
        : record.target;
      record.x = !coordinator && record.status === 'cancelled' ? 92 : endpoint?.x ?? record.x;
      record.y = !coordinator && record.status === 'cancelled'
        ? 940
        : endpoint?.y ?? record.y;
      record.routeVia = [];
      if (record.movement) {
        record.movement.x = record.x;
        record.movement.y = record.y;
        record.movement.lastAdvancedAt = performance.now();
        if (failed) {
          record.movement.phase = 'diagnostic';
          record.movement.queue = [];
        } else {
          record.movement.phase = 'domain';
          record.movement.target = movementTarget(record.target, 'domain');
          record.movement.queue = [];
        }
      }
    }
  }

  #drawScene(now) {
    const context = this.context;
    if (this.backgroundImage) {
      context.drawImage(this.backgroundImage, 0, 0, OFFICE_WIDTH, OFFICE_HEIGHT);
    } else {
      const gradient = context.createLinearGradient(0, 0, OFFICE_WIDTH, OFFICE_HEIGHT);
      gradient.addColorStop(0, '#45525a');
      gradient.addColorStop(1, '#69757c');
      context.fillStyle = gradient;
      context.fillRect(0, 0, OFFICE_WIDTH, OFFICE_HEIGHT);
    }
  }

  #drawActivityInteractions(now) {
    const context = this.context;
    const records = [...this.agents.values()];
    const specialists = records.filter(({ agent }) => agent.role === 'specialist');
    const judges = records.filter(
      ({ agent }) => agent.role === 'judge' && agent.stage === 'review',
    );
    for (const judge of judges) {
      const specialist = specialists
        .filter(({ agent }) => agent.status === 'running')
        .sort((left, right) =>
          Math.hypot(left.x - judge.x, left.y - judge.y)
          - Math.hypot(right.x - judge.x, right.y - judge.y))[0];
      if (!specialist) continue;
      context.save();
      context.setLineDash([6, 8]);
      context.lineDashOffset = this.reducedMotion ? 0 : -now / 40;
      line(
        context,
        [[judge.x, judge.y - 28], [specialist.x, specialist.y - 28]],
        '#ef8db0',
        2,
      );
      context.restore();
    }
    const coordinator = records.find(({ agent }) => agent.role === 'coordinator');
    if (!coordinator) return;
    for (const record of records) {
      if (record.agent.role === 'coordinator' || record.agent.stage !== 'dispatch') continue;
      context.save();
      context.setLineDash([3, 9]);
      context.lineDashOffset = this.reducedMotion ? 0 : -now / 55;
      const interactionTarget = record.movement?.target ?? record.target;
      line(
        context,
        [[coordinator.x, coordinator.y - 20], [interactionTarget.x, interactionTarget.y - 20]],
        '#8de8df',
        1.5,
      );
      context.restore();
    }
  }

  #advanceAndDraw(record, now) {
    const coordinator = record.agent.role === 'coordinator';
    const terminalExit = !coordinator && record.status === 'cancelled';
    let targetX = terminalExit ? 82 : record.target.x;
    let targetY = terminalExit ? 940 : record.target.y;
    let moving = false;
    if (record.movement && !coordinator && !terminalExit) {
      const lastAdvancedAt = Number(record.movement.lastAdvancedAt ?? now);
      if (!this.reducedMotion) {
        advanceAgentMovement(record.movement, now, now - lastAdvancedAt);
      } else if (record.status === 'failed') {
        record.movement.x = record.movement.target.x;
        record.movement.y = record.movement.target.y;
        record.movement.phase = 'diagnostic';
        record.movement.queue = [];
      } else {
        record.movement.x = record.movement.homeTarget.x;
        record.movement.y = record.movement.homeTarget.y;
        record.movement.phase = 'domain';
        record.movement.target = movementTarget(record.movement.homeTarget, 'domain');
        record.movement.queue = [];
      }
      record.movement.lastAdvancedAt = now;
      record.x = record.movement.x;
      record.y = record.movement.y;
      targetX = record.movement.target.x;
      targetY = record.movement.target.y;
      moving = ['dispatch-outbound', 'dispatch-return', 'diagnostic-outbound']
        .includes(record.movement.phase)
        && Math.hypot(targetX - record.x, targetY - record.y) > 0.5;
    } else if (!terminalExit && record.routeVia?.length) {
      targetX = record.routeVia[0].x;
      targetY = record.routeVia[0].y;
    }
    if (record.agent.role === 'coordinator') record.routeVia = [];
    record.facingDirection = facingDirectionFor(
      record.x,
      targetX,
      record.facingDirection,
    );
    if (!this.reducedMotion && (!record.movement || terminalExit || coordinator)) {
      const distance = Math.hypot(targetX - record.x, targetY - record.y);
      if (distance > 0.5) {
        const step = Math.min(distance, 2.5);
        record.x += ((targetX - record.x) / distance) * step;
        record.y += ((targetY - record.y) / distance) * step;
      }
    }
    if (!this.reducedMotion && record.routeVia?.length) {
      if (Math.hypot(record.routeVia[0].x - record.x, record.routeVia[0].y - record.y) <= 3) {
        record.routeVia.shift();
      }
    }
    moving ||= Math.hypot(targetX - record.x, targetY - record.y) > 7;
    this.#drawAgent(record, now, moving);
  }

  #drawAgent(record, now, moving) {
    const context = this.context;
    const presentation = statusPresentation(record.status);
    const x = record.x;
    const y = record.y + (moving && !this.reducedMotion ? Math.sin(now / 90) * 2 : 0);
    const renderScale = perspectiveScaleForY(y, record.agent.role);
    const labelScale = labelScaleForAgent(record.agent.role, y);
    const selected = record.agent.agentId === this.selectedId;
    const coordinator = record.agent.role === 'coordinator';
    context.save();
    context.fillStyle = '#02070acc';
    context.beginPath();
    context.ellipse(
      x,
      y + 8 * renderScale,
      25 * renderScale,
      7 * renderScale,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.restore();
    if (selected && !coordinator) {
      context.save();
      context.strokeStyle = `${presentation.color}cc`;
      context.lineWidth = 1.5;
      context.setLineDash([4, 5]);
      context.beginPath();
      context.ellipse(x, y + 9 * renderScale, 31 * renderScale, 10 * renderScale, 0, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    if (!coordinator && !this.reducedMotion && record.stageChangedAt) {
      const elapsed = now - record.stageChangedAt;
      if (elapsed >= 0 && elapsed < 900) {
        const progress = elapsed / 900;
        context.save();
        context.strokeStyle = `rgba(97, 255, 232, ${1 - progress})`;
        context.lineWidth = 2;
        context.beginPath();
        context.ellipse(
          x,
          y + 10 * renderScale,
          28 * renderScale + progress * 18,
          9 * renderScale + progress * 6,
          0,
          0,
          Math.PI * 2,
        );
        context.stroke();
        context.restore();
      }
    }
    context.save();
    context.shadowColor = presentation.color;
    context.shadowBlur = selected ? 18 : 8;
    polygon(
      context,
      [
        [x - 18 * renderScale, y + 2 * renderScale],
        [x, y - 9 * renderScale],
        [x + 19 * renderScale, y + 2 * renderScale],
        [x, y + 14 * renderScale],
      ],
      '#18333d',
      presentation.color,
    );
    context.restore();
    const calmStatus = !coordinator
      && (record.status === 'idle' || record.status === 'completed');
    const bob = 0;
      // this.reducedMotion || calmStatus
      //   ? 0
      //   : Math.round(Math.sin(now / 220 + hashAgentId(record.agent.agentId)) * 2);
    const drawnSprite = this.#drawRobotSprite(record, x, y, now, moving, bob, presentation, renderScale);
    const spriteBounds = typeof drawnSprite === 'object'
      ? drawnSprite
      : this.#drawProceduralRobot(x, y, bob, presentation, renderScale, coordinator);
    if (coordinator && spriteBounds) {
      this.#drawCoordinatorHologram(
        x,
        y,
        renderScale,
        now,
        spriteBounds.bodyDestination || spriteBounds,
      );
    }
    context.save();
    context.translate(x, y);
    context.scale(renderScale, renderScale);
    this.#drawStateGlyph(record, 0, 0, now, moving);
    context.restore();
    record.renderFrame = Object.freeze({
      x,
      y,
      renderScale,
      labelScale,
      presentation,
      spriteObstacle: agentSpriteObstacleFor(spriteBounds),
    });
    this.hitAreas.push({ id: record.agent.agentId, ...agentHitAreaFor(x, y, record.agent.role) });
  }

  #drawAgentLabel(record) {
    const frame = record.renderFrame;
    if (!frame) return;
    const { x, y, labelScale, presentation } = frame;
    const context = this.context;
    const labelWidth = 114;
    const statusAccentWidth = 4;
    const leftPadding = 7;
    const rightPadding = 5;
    const availableTextWidth = (
      labelWidth - statusAccentWidth - leftPadding - rightPadding
    ) * labelScale;
    const fitLine = (value, fontSize, bold = false) => {
      context.font = `${bold ? '700 ' : ''}${fontSize}px ui-monospace, monospace`;
      const measureWidth = typeof context.measureText === 'function'
        ? (candidate) => context.measureText(candidate).width
        : undefined;
      return fitCanvasText(value, availableTextWidth, measureWidth);
    };
    const nameSize = Math.round(9 * labelScale);
    const statusSize = Math.round(7 * labelScale);
    const agentName = record.agentLabel
      || normalizeOfficeAgentName(record.agent.name || record.agent.agentId);
    const statusText = agentLabelSecondaryText(record.agent, presentation);
    rect(context, x - 57 * labelScale, y + 20 * labelScale, labelWidth * labelScale, 30 * labelScale, '#07121adf', 5);
    rect(context, x - 57 * labelScale, y + 20 * labelScale, statusAccentWidth * labelScale, 30 * labelScale, presentation.color);
    text(context, fitLine(agentName, nameSize, true), x + 3 * labelScale, y + 31 * labelScale, {
      size: nameSize,
      bold: true,
      color: '#effcff',
    });
    text(context, fitLine(statusText, statusSize), x + 3 * labelScale, y + 43 * labelScale, {
      size: statusSize,
      color: presentation.color,
    });
    const model = typeof record.agent.model === 'string'
      ? record.agent.model.trim()
      : '';
    if (model) {
      const fontSize = Math.max(1, Math.round(7 * labelScale));
      context.font = `${fontSize}px ui-monospace, monospace`;
      const width = context.measureText(model).width + 12 * labelScale;
      const height = 14 * labelScale;
      rect(context, x - width / 2, y + 3 * labelScale, width, height, '#07121adf', 5);
      text(context, model, x, y + 10 * labelScale, {
        size: fontSize,
        color: presentation.color,
      });
    }
  }

  #drawAgentChatBubbleFor(record, now) {
    const frame = record.renderFrame;
    if (!frame) return;
    this.#drawAgentChatBubble(
      record,
      frame.x,
      frame.y,
      frame.presentation,
      frame.renderScale,
      now,
    );
  }

  #drawCoordinatorHologram(x, y, scale, now, spriteBounds) {
    const context = this.context;
    const float = this.reducedMotion ? 0 : Math.sin(now / 260) * 2;
    const top = spriteBounds.top + 4 * scale + float;
    const bottom = spriteBounds.bottom - 5 * scale + float;

    context.save();
    if (!this.reducedMotion) {
      const scanY = top + ((now / 5) % Math.max(1, bottom - top));
      line(
        context,
        [[spriteBounds.left + 7 * scale, scanY], [spriteBounds.right - 7 * scale, scanY]],
        'rgba(167, 255, 248, 0.36)',
        1.2,
      );
      const offsets = [[-3, 0], [4, 3], [-1, 7], [3, 11], [-4, 15]];
      for (const [index, [offsetX, offsetY]] of offsets.entries()) {
        const inset = (3 + index % 2 * 2) * scale;
        const particleX = (index % 2 === 0
          ? spriteBounds.left + inset
          : spriteBounds.right - inset) + offsetX * scale;
        const particleY = top + (offsetY + 3) * scale;
        rect(context, particleX - 1, particleY - 1, 2, 2, '#8ffff4', 1);
      }
    }
    context.restore();
  }

  #drawAgentChatBubble(record, x, y, presentation, renderScale, now) {
    const entries = overheadAgentActionEntries(record.agent, record.actionLog, now);
    if (entries.length === 0) return;
    const context = this.context;
    const rows = entries;
    const rowStep = Math.min(18, Math.max(6, (OFFICE_HEIGHT - 32) / rows.length));
    const rowScale = rowStep / 18;
    const width = 340 * renderScale;
    const height = rows.length * rowStep * renderScale;
    const bubbleAnchor = agentChatBubbleAnchorFor(record.agent.role, x, y, renderScale);
    const agentObstacles = [...this.agents.values()]
      .filter(({ agent }) => agent.agentId !== record.agent.agentId)
      .map((other) => other.renderFrame
        ? other.renderFrame.spriteObstacle
        : null)
      .filter(Boolean);
    const placement = placeAgentChatBubble(
      { x: bubbleAnchor.x, bottom: bubbleAnchor.y },
      width,
      height,
      agentObstacles,
      this.bubbleAreas,
      { left: 8, top: 8, right: OFFICE_WIDTH - 8, bottom: OFFICE_HEIGHT - 8 },
    );
    if (!placement) return;
    this.bubbleAreas.push(Object.freeze({
      ...placement,
    }));
    const bubbleX = placement.x;
    const bubbleY = placement.top;

    context.save();
    context.shadowColor = 'rgba(1, 7, 11, 0.95)';
    context.shadowBlur = 6 * renderScale;
    context.shadowOffsetY = 1 * renderScale;
    rows.forEach((row, index) => {
      const rowY = bubbleY + (rowStep / 2 + index * rowStep) * renderScale;
      context.globalAlpha = agentChatOpacity(
        now,
        row.observedAt,
        ACTION_LABEL_DURATION_MS,
        this.reducedMotion,
      );
      rect(
        context,
        bubbleX - width / 2 + 2 * renderScale,
        rowY - 8 * renderScale * rowScale,
        width - 4 * renderScale,
        16 * renderScale * rowScale,
        'rgba(4, 13, 20, 0.94)',
        4 * renderScale,
      );
      drawActivityIcon(
        context,
        row.icon,
        bubbleX - width / 2 + 12 * renderScale,
        rowY,
        renderScale * 0.7 * rowScale,
        presentation.color,
      );
      text(
        context,
        fitCanvasText(
          row.text,
          width - (row.completed ? 50 : 34) * renderScale,
          (value) => {
            context.font = `600 ${Math.max(6, Math.round(11 * renderScale * rowScale))}px ui-monospace, monospace`;
            return context.measureText?.(value).width ?? Array.from(value).length * 6;
          },
        ),
        bubbleX - width / 2 + 24 * renderScale,
        rowY,
        {
          size: Math.max(6, Math.round(11 * renderScale * rowScale)),
          bold: true,
          align: 'left',
          color: '#ffffff',
        },
      );
      if (row.completed) {
        drawActivityIcon(
          context,
          'complete',
          bubbleX + width / 2 - 12 * renderScale,
          rowY,
          renderScale * 0.62 * rowScale,
          '#72ff9d',
        );
      }
    });
    context.restore();
  }

  #drawProceduralRobot(x, y, bob, presentation, scale, coordinator = false) {
    const context = this.context;
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.globalAlpha = coordinator ? 0.82 : 1;
    context.shadowColor = coordinator ? '#65fff0' : presentation.color;
    context.shadowBlur = coordinator ? 14 : 0;
    rect(context, -11, -35 + bob, 22, 21, '#a8d9dc', 6);
    rect(context, -7, -29 + bob, 14, 8, '#102630', 3);
    rect(context, -5, -27 + bob, 4, 3, presentation.color, 1);
    rect(context, 1, -27 + bob, 4, 3, presentation.color, 1);
    line(context, [[0, -36 + bob], [0, -44 + bob]], '#6fd9d1', 2);
    rect(context, -2, -47 + bob, 4, 4, presentation.color, 2);
    line(context, [[-10, -13], [-22, 1], [-31, -5]], '#83bdc5', 5);
    line(context, [[10, -13], [22, 1], [31, -6]], '#83bdc5', 5);
    context.restore();
    return {
      left: x - 31 * scale,
      top: y - 47 * scale + bob * scale,
      right: x + 31 * scale,
      bottom: y + 14 * scale,
    };
  }

  #drawRobotSprite(record, x, y, now, moving, bob, presentation, perspectiveScale) {
    if (!this.robotSprite) return false;
    const movementPose = movementPoseFor(record.movement);
    const frame = robotFrameFor(
      record.status,
      moving,
      now,
      this.reducedMotion,
      record.agent.role,
      movementPose || record.actionKind,
    );
    const row = robotRoleRowFor(record.agent.role);
    const context = this.context;
    const coordinator = record.agent.role === 'coordinator';
    const anchor = characterRenderAnchorFor(
      record.agent.role,
      x,
      y,
      perspectiveScale,
    );
    const spriteBottom = anchor.y + 14 * perspectiveScale;
    const cellLeft = Math.floor(frame * this.robotSprite.width / ROBOT_FRAME_COUNT);
    const cellTop = Math.floor(row * this.robotSprite.height / ROBOT_ROW_COUNT);
    const visible = this.robotSprite.bounds[row * ROBOT_FRAME_COUNT + frame];
    const body = this.robotSprite.bodyBounds[row * ROBOT_FRAME_COUNT + frame];
    if (!visible || !body) return false;
    const destination = spriteBodyDestinationFor(
      visible,
      body,
      anchor.x,
      spriteBottom + bob * perspectiveScale,
      ROBOT_BODY_DESTINATION_HEIGHT,
      ROBOT_BODY_SOURCE_HEIGHT,
      perspectiveScale,
    );
    if (!destination) return false;
    context.save();
    context.imageSmoothingEnabled = false;
    context.shadowColor = coordinator ? '#65fff0' : presentation.color;
    context.shadowBlur = coordinator
      ? (record.agent.agentId === this.selectedId ? 26 : 16)
      : (record.agent.agentId === this.selectedId ? 18 : 8);
    context.globalAlpha = coordinator ? 0.82 : 1;
    const facing = record.facingDirection < 0 ? -1 : 1;
    context.translate(
      facing < 0 ? destination.left + destination.width : destination.left,
      destination.top,
    );
    context.scale(facing, 1);
    context.drawImage(
      this.robotSprite.image,
      cellLeft + visible.x,
      cellTop + visible.y,
      visible.width,
      visible.height,
      0,
      0,
      destination.width,
      destination.height,
    );
    context.restore();
    return {
      left: destination.left,
      top: destination.top,
      right: destination.left + destination.width,
      bottom: destination.top + destination.height,
      bodyDestination: {
        left: destination.body.left,
        top: destination.body.top,
        right: destination.body.left + destination.body.width,
        bottom: destination.body.top + destination.body.height,
      },
      imageData: this.robotSprite.imageData,
      source: {
        left: cellLeft + visible.x,
        top: cellTop + visible.y,
        width: visible.width,
        height: visible.height,
      },
      destination,
      facingDirection: facing,
    };
  }

  #loadBackground() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth === OFFICE_WIDTH && image.naturalHeight === OFFICE_HEIGHT) {
        this.backgroundImage = image;
      } else {
        this.backgroundImage = null;
      }
      this.draw(performance.now());
    };
    image.onerror = () => {
      this.backgroundImage = null;
    };
    image.src = '/office-background.png';
  }

  #loadRobotSprite() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      try {
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        if (
          width !== ROBOT_FRAME_COUNT * 144
          || height !== ROBOT_ROW_COUNT * 256
        ) return;
        const analysisCanvas =
          typeof OffscreenCanvas === 'function'
            ? new OffscreenCanvas(width, height)
            : globalThis.document?.createElement('canvas');
        if (!analysisCanvas) return;
        analysisCanvas.width = width;
        analysisCanvas.height = height;
        const analysisContext = analysisCanvas.getContext('2d');
        if (!analysisContext) return;
        analysisContext.drawImage(image, 0, 0);
        const imageData = analysisContext.getImageData(0, 0, analysisCanvas.width, analysisCanvas.height);
        const bounds = visibleSpriteBounds(
          imageData,
          ROBOT_FRAME_COUNT,
          ROBOT_ROW_COUNT,
        );
        const bodyBounds = robotBodySpriteBounds(
          imageData,
          ROBOT_FRAME_COUNT,
          ROBOT_ROW_COUNT,
        );
        if (
          bounds.every((bound) => bound === null)
          || bodyBounds.every((bound) => bound === null)
        ) return;
        this.robotSprite = {
          image,
          imageData,
          bounds,
          bodyBounds,
          width,
          height,
          cellWidth: 144,
          cellHeight: 256,
        };
        this.draw(performance.now());
      } catch {
        this.robotSprite = null;
      }
    };
    image.onerror = () => {
      this.robotSprite = null;
    };
    image.src = '/robot-sprites.png';
  }

  #drawStateGlyph(record, x, y, now, moving) {
    const context = this.context;
    const presentation = statusPresentation(record.status);
    if (record.status === 'running' && !moving) {
      const offset = this.reducedMotion ? 0 : Math.floor(now / 600) % 2;
      for (let index = 0; index < 3; index += 1) {
        rect(context, x + 24, y - 20 - index * 7 - offset, 5, 3, '#50f6d1', 1);
      }
    } else if (record.status === 'idle') {
      text(context, '•', x + 28, y - 30, { size: 12, color: '#9cb6ff' });
    } else if (record.status === 'completed') {
      text(context, '✓', x + 31, y - 34, { size: 15, bold: true, color: presentation.color });
    } else if (record.status === 'failed') {
      rect(context, x + 21, y - 51, 22, 22, '#4a1423', 3);
      text(context, '!', x + 32, y - 40, { size: 15, bold: true, color: presentation.color });
    } else if (record.status === 'cancelled') {
      line(context, [[x + 22, y - 28], [x + 38, y - 40], [x + 38, y - 30]], presentation.color, 3);
    }
  }

  #drawEmpty() {
    rect(this.context, 304, 654, 352, 72, '#07121ae6', 8);
    text(this.context, 'NETWORK READY', 480, 676, {
      size: 15,
      bold: true,
      color: '#a8fbef',
    });
    text(this.context, 'Agent activity zones appear when real events arrive.', 700, 900, {
      size: 10,
      color: '#829ba6',
    });
  }

  #handleClick(event) {
    const bounds = this.canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * OFFICE_WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * OFFICE_HEIGHT / bounds.height;
    const area = [...this.hitAreas].reverse().find(
      (item) =>
        x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height,
    );
    if (area) this.onSelect?.(area.id);
  }
}
