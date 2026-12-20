const STATUSES = new Set(['running', 'idle', 'completed', 'failed', 'cancelled']);

export const STATUS_PRESENTATION = Object.freeze({
  running: { label: 'Running', color: '#50f6d1', action: 'working' },
  idle: { label: 'Idle', color: '#7da2ff', action: 'thinking' },
  completed: { label: 'Completed', color: '#72ff9d', action: 'approved' },
  failed: { label: 'Failed', color: '#ff668c', action: 'attention needed' },
  cancelled: { label: 'Cancelled', color: '#ffc766', action: 'departing' },
});

export const OFFICE_DESK_GEOMETRY = Object.freeze([
  Object.freeze([280, 170]),
  Object.freeze([680, 170]),
  Object.freeze([210, 300]),
  Object.freeze([750, 300]),
  Object.freeze([260, 430]),
  Object.freeze([650, 430]),
  Object.freeze([380, 450]),
  Object.freeze([580, 450]),
]);
const DESKS = OFFICE_DESK_GEOMETRY;
export const COORDINATOR_STAND_POSITION = Object.freeze({ x: 480, y: 275, slot: 0 });

export const IDLE_CORNER_POSITIONS = Object.freeze([
  Object.freeze({ x: 116, y: 150, slot: 0 }),
  Object.freeze({ x: 844, y: 150, slot: 1 }),
  Object.freeze({ x: 844, y: 414, slot: 2 }),
  Object.freeze({ x: 116, y: 414, slot: 3 }),
]);

export const TERMINAL_CORNER_POSITIONS = Object.freeze([
  Object.freeze({ x: 116, y: 150, slot: 0 }),
  Object.freeze({ x: 844, y: 150, slot: 1 }),
  Object.freeze({ x: 844, y: 414, slot: 2 }),
  Object.freeze({ x: 116, y: 414, slot: 3 }),
  Object.freeze({ x: 170, y: 110, slot: 4 }),
  Object.freeze({ x: 790, y: 110, slot: 5 }),
  Object.freeze({ x: 790, y: 454, slot: 6 }),
  Object.freeze({ x: 170, y: 454, slot: 7 }),
  Object.freeze({ x: 90, y: 250, slot: 8 }),
  Object.freeze({ x: 870, y: 250, slot: 9 }),
  Object.freeze({ x: 250, y: 510, slot: 10 }),
  Object.freeze({ x: 710, y: 510, slot: 11 }),
]);

export const OFFICE_DEPTH_BANDS = Object.freeze([
  Object.freeze({ name: 'rear', minY: 0, maxY: 220 }),
  Object.freeze({ name: 'middle', minY: 221, maxY: 420 }),
  Object.freeze({ name: 'front', minY: 421, maxY: 576 }),
]);

export const OFFICE_OBJECT_BOUNDS = Object.freeze([
  Object.freeze({
    id: 'server-rack',
    kind: 'rack',
    bounds: Object.freeze({ left: 402, top: 88, right: 470, bottom: 125 }),
    rearBand: 'rear',
  }),
  Object.freeze({
    id: 'review-console',
    kind: 'console',
    bounds: Object.freeze({ left: 320, top: 222, right: 369, bottom: 250 }),
    rearBand: 'middle',
  }),
  Object.freeze({
    id: 'left-pillar',
    kind: 'pillar',
    bounds: Object.freeze({ left: 106, top: 143, right: 134, bottom: 422 }),
    rearBand: 'middle',
  }),
  Object.freeze({
    id: 'right-pillar',
    kind: 'pillar',
    bounds: Object.freeze({ left: 826, top: 143, right: 854, bottom: 422 }),
    rearBand: 'middle',
  }),
]);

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
    Object.freeze([120, 145]),
    Object.freeze([300, 85]),
    Object.freeze([660, 85]),
    Object.freeze([840, 145]),
    Object.freeze([840, 420]),
    Object.freeze([660, 500]),
    Object.freeze([300, 500]),
    Object.freeze([120, 420]),
  ]),
  wallHeight: 68,
  entry: Object.freeze([820, 360, 780, 420]),
  table: Object.freeze([
    Object.freeze([414, 166]),
    Object.freeze([450, 146]),
    Object.freeze([510, 146]),
    Object.freeze([546, 166]),
    Object.freeze([546, 198]),
    Object.freeze([510, 218]),
    Object.freeze([450, 218]),
    Object.freeze([414, 198]),
  ]),
});

export const REVIEW_ROOM_PAD_GEOMETRY = Object.freeze([
  Object.freeze([180, 200]),
  Object.freeze([220, 150]),
  Object.freeze([300, 116]),
  Object.freeze([390, 96]),
  Object.freeze([570, 96]),
  Object.freeze([660, 116]),
  Object.freeze([740, 150]),
  Object.freeze([780, 200]),
  Object.freeze([780, 320]),
  Object.freeze([680, 420]),
  Object.freeze([280, 420]),
  Object.freeze([180, 320]),
]);

export function hologramPulse(now, reducedMotion = false) {
  if (reducedMotion) return 0;
  return (Math.sin(Math.max(0, now) / 600) + 1) / 2;
}

const ROBOT_FRAME_COUNT = 8;
const ROBOT_ROW_COUNT = 3;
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

export const CHARACTER_ROLE_CONFIG = Object.freeze({
  coordinator: Object.freeze({
    spriteRow: 0,
    fixedScale: 1.08,
    perspective: false,
    renderOffset: Object.freeze({ x: 0, y: 10 }),
    bubbleOffset: Object.freeze({ x: 0, y: 30 }),
  }),
  judge: Object.freeze({
    spriteRow: 1,
    fixedScale: 1,
    perspective: true,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 10 }),
  }),
  specialist: Object.freeze({
    spriteRow: 2,
    fixedScale: 1,
    perspective: true,
    renderOffset: Object.freeze({ x: 0, y: 0 }),
    bubbleOffset: Object.freeze({ x: 0, y: 0 }),
  }),
});

function characterRoleConfigFor(role) {
  return Object.hasOwn(CHARACTER_ROLE_CONFIG, role)
    ? CHARACTER_ROLE_CONFIG[role]
    : CHARACTER_ROLE_CONFIG.specialist;
}

export function robotFrameFor(status, moving = false, now = 0, reducedMotion = false, role = '') {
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
  const roleConfig = characterRoleConfigFor(role);
  if (!roleConfig.perspective) return roleConfig.fixedScale;
  const numericY = Number(y);
  const depthY = Number.isFinite(numericY) ? numericY : 280;
  if (depthY <= 100) return 0.82;
  if (depthY <= 280) return 0.82 + ((depthY - 100) / 180) * 0.18;
  if (depthY < 448) return 1 + ((depthY - 280) / 168) * 0.16;
  return 1.16;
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

export function occlusionObjectBounds(objectOrId) {
  if (typeof objectOrId === 'string') {
    return OFFICE_OBJECT_BOUNDS.find(({ id }) => id === objectOrId)?.bounds ?? null;
  }
  return objectOrId?.bounds ?? null;
}

export function occlusionRelationForSprite(spriteBounds, object, y, index = 0) {
  const bounds = occlusionObjectBounds(object);
  if (!bounds || !spriteBounds) return 'none';
  const overlap = spriteBounds.left < bounds.right
    && spriteBounds.right > bounds.left
    && spriteBounds.top < bounds.bottom
    && spriteBounds.bottom > bounds.top;
  if (!overlap) return 'none';
  const numericY = Number(y);
  const safeY = Number.isFinite(numericY) ? numericY : 280;
  const band = depthBandForY(safeY);
  const rear = OFFICE_DEPTH_BANDS.find(({ name }) => name === band)?.name;
  if (rear === 'rear' || rear === 'middle') {
    return 'rear';
  }
  return 'front';
}

export function characterSpriteOcclusionFor(
  spriteBounds,
  object,
  y,
  {
    foregroundAvailable = true,
    maskAvailable = true,
    index = 0,
    spriteImageData,
    spriteSource,
    spriteDestination,
    maskImageData,
  } = {},
) {
  if (!foregroundAvailable || !maskAvailable) return false;
  if (occlusionRelationForSprite(spriteBounds, object, y, index) !== 'rear') return false;
  if (!spriteImageData || !spriteSource || !spriteDestination || !maskImageData) return true;
  const bounds = occlusionObjectBounds(object);
  return sampleOccludedSpritePixels(
    spriteImageData,
    spriteSource,
    spriteDestination,
    maskImageData,
    {
      left: Math.max(spriteBounds.left, bounds.left),
      top: Math.max(spriteBounds.top, bounds.top),
      right: Math.min(spriteBounds.right, bounds.right),
      bottom: Math.min(spriteBounds.bottom, bounds.bottom),
    },
  ).length > 0;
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

export function sampleOccludedSpritePixels(
  spriteImageData,
  spriteSource,
  spriteDestination,
  maskImageData,
  overlapBounds,
  threshold = 16,
) {
  if (!spriteImageData || !spriteSource || !spriteDestination || !maskImageData || !overlapBounds) {
    return [];
  }
  const left = Math.max(0, Math.ceil(overlapBounds.left));
  const top = Math.max(0, Math.ceil(overlapBounds.top));
  const right = Math.min(maskImageData.width, Math.floor(overlapBounds.right));
  const bottom = Math.min(maskImageData.height, Math.floor(overlapBounds.bottom));
  if (right <= left || bottom <= top) return [];

  const pixels = [];
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const sourceX = spriteSource.left
        + Math.max(0, Math.min(
          spriteSource.width - 1,
          Math.floor((x - spriteDestination.left) / spriteDestination.width * spriteSource.width),
        ));
      const sourceY = spriteSource.top
        + Math.max(0, Math.min(
          spriteSource.height - 1,
          Math.floor((y - spriteDestination.top) / spriteDestination.height * spriteSource.height),
        ));
      const spriteOffset = (sourceY * spriteImageData.width + sourceX) * 4;
      if (spriteImageData.data[spriteOffset + 3] < threshold) continue;

      const maskOffset = (y * maskImageData.width + x) * 4;
      if (maskImageData.data[maskOffset + 3] < threshold) continue;
      pixels.push(Object.freeze({ x, y }));
    }
  }
  return pixels;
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

export function hashAgentId(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function assignDeskSlots(agentIds, capacity = DESKS.length) {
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
    x: Math.max(70, Math.min(890, target.x)),
    y: Math.max(96, Math.min(500, target.y)),
    slot,
  });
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
      .find((candidate) => occupied.every(
        (other) => !agentTargetsCollide(candidate, other),
      ));
    const resolved = target ?? clampTarget(base, base.slot ?? record.slot ?? 0);
    targets.set(record.agentId, resolved);
    occupied.push(resolved);
  }
  return targets;
}

function deskPosition(slot) {
  const [x, y] = DESKS[slot % DESKS.length];
  const overflow = Math.floor(slot / DESKS.length);
  return {
    x: x + (overflow % 2 ? 18 : -18),
    y: y - overflow * 8,
    slot,
  };
}

export function agentPositionFor(role, stage, slot = 0, status = '') {
  if (role === 'coordinator') {
    return Object.freeze({
      x: COORDINATOR_STAND_POSITION.x,
      y: COORDINATOR_STAND_POSITION.y,
      slot,
    });
  }
  if (status === 'failed' || status === 'cancelled') {
    return Object.freeze({ x: 92, y: 414, slot });
  }
  if (status === 'completed') {
    const corner = TERMINAL_CORNER_POSITIONS[
      Math.max(0, slot) % TERMINAL_CORNER_POSITIONS.length
    ];
    return Object.freeze({ x: corner.x, y: corner.y, slot });
  }
  if (status === 'idle') {
    const corner = IDLE_CORNER_POSITIONS[
      Math.max(0, slot) % IDLE_CORNER_POSITIONS.length
    ];
    return Object.freeze({ x: corner.x, y: corner.y, slot });
  }
  if (role === 'judge') {
    const lane = Math.max(0, slot) % 2;
    if (stage === 'done' || status === 'completed') {
      return Object.freeze({ x: 480 + (lane ? 34 : -34), y: 330, slot });
    }
    return Object.freeze({
      x: lane === 0 ? 346 : 614,
      y: stage === 'review' ? 142 : 132,
      slot,
    });
  }
  if (stage === 'route' || stage === 'dispatch') {
    const lane = Math.max(0, slot) % 2;
    return Object.freeze({ x: lane === 0 ? 430 : 530, y: 330 + lane * 10, slot });
  }
  if (stage === 'done' || status === 'completed') {
    const lane = Math.max(0, slot) % 3;
    return Object.freeze({ x: 446 + lane * 34, y: 390 + (lane % 2) * 8, slot });
  }
  return deskPosition(slot);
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

export function agentRoutePointFor(start, target) {
  const startX = Number(start?.x);
  const startY = Number(start?.y);
  const targetX = Number(target?.x);
  const targetY = Number(target?.y);
  const safeStartX = Number.isFinite(startX) ? startX : 480;
  const safeStartY = Number.isFinite(startY) ? startY : 330;
  const safeTargetX = Number.isFinite(targetX) ? targetX : 480;
  const safeTargetY = Number.isFinite(targetY) ? targetY : 330;
  const crossesStand =
    safeStartY >= 220
    && safeStartY < 360
    && safeTargetY >= 220
    && safeTargetY < 360
    && safeStartX < 430
    && safeTargetX > 530;
  if (crossesStand) {
    return Object.freeze({ x: 480, y: 380, direct: false });
  }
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

export function selectedAgentBubbleLines(agent) {
  if (!agent) return [];
  const activity = agentChatText(agent);
  return activity ? [activity] : [];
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
  const lineCount = Math.max(1, Math.min(2, Array.isArray(lines) ? lines.length : 0));
  const longestLine = Math.max(
    1,
    ...(Array.isArray(lines) ? lines.map((line) => String(line || '').length) : []),
  );
  return Object.freeze({
    width: Math.max(198 * scale, Math.min(338 * scale, longestLine * 6.8 * scale)),
    height: (22 + lineCount * 12) * scale,
  });
}

export function placeAgentChatBubble(
  anchor,
  width,
  height,
  obstacles = [],
  occupied = [],
  { left = 8, top = 8, right = 952, bottom = 568 } = {},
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
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
    if (lines.length === maxLines - 1) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxChars - 1)}…`;
  }
  return lines;
}

export function agentChatOpacity(now, chatAt, durationMs = 5000, reducedMotion = false) {
  if (!Number.isFinite(chatAt)) return 0;
  const elapsed = Math.max(0, Number(now) - chatAt);
  if (elapsed >= durationMs) return 0;
  if (reducedMotion) return elapsed < durationMs ? 1 : 0;
  if (elapsed < 250) return elapsed / 250;
  if (elapsed > durationMs - 700) return (durationMs - elapsed) / 700;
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
    this.foregroundImage = null;
    this.occlusionMaskImage = null;
    this.occlusionMaskImageData = null;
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
    this.#loadForeground();
    this.#loadOcclusionMask();
    this.#loop();
  }

  update(agents, flow) {
    this.flow = flow;
    const capacity = Math.max(DESKS.length, agents.length);
    const slots = assignDeskSlots(agents.map((agent) => agent.agentId), capacity);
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
          ].join('|');
          const nextSignature = [
            agent.status,
            agent.stage,
            agent.task,
            agent.detail,
            agent.model,
          ].join('|');
        previous.agent = agent;
        previous.agentLabel = agentLabel;
        previous.target = target;
        if (agent.role === 'coordinator') {
          previous.x = target.x;
          previous.y = target.y;
          previous.routeVia = null;
        }
          if (previousSignature !== nextSignature) {
            previous.chatAt = performance.now();
            previous.chatText = agentChatText(agent);
            previous.chatLines = previous.chatText ? [previous.chatText] : [];
          }
          if (agent.role !== 'coordinator') {
            previous.routeVia = agentRoutePointFor(previous, target).direct
              ? null
              : agentRoutePointFor(previous, target);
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
          routeVia: null,
        });
      }
    }
    const specialistRecords = [...this.agents.values()].filter(
      ({ agent }) => agent.role === 'specialist',
    );
    for (const record of this.agents.values()) {
      if (record.agent.role !== 'judge' || record.agent.stage !== 'review') continue;
      const target = judgeReviewTargetFor(
        specialistRecords.map((specialist) => ({
          x: specialist.target?.x ?? specialist.x ?? 480,
          y: specialist.target?.y ?? specialist.y ?? 268,
          status: specialist.status,
          stage: specialist.agent.stage,
        })),
      );
      if (target) record.target = target;
    }
    const separatedTargets = separateAgentTargets(
      [...this.agents.values()].map((record) => ({
        agentId: record.agent.agentId,
        role: record.agent.role,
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
        record.routeVia = agentRoutePointFor(record, separated);
        if (record.routeVia.direct) record.routeVia = null;
      }
      if (record.agent.role === 'coordinator') {
        record.routeVia = null;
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
    this.canvas.height = Math.max(1, Math.round(bounds.width * 0.6 * ratio));
    this.context.setTransform(this.canvas.width / 960, 0, 0, this.canvas.height / 576, 0, 0);
    this.context.imageSmoothingEnabled = true;
    this.draw(performance.now());
  }

  draw(now) {
    if (!this.context) return;
    const context = this.context;
    context.save();
    context.setTransform(this.canvas.width / 960, 0, 0, this.canvas.height / 576, 0, 0);
    this.#drawScene(now);
    this.hitAreas = [];
    this.bubbleAreas = [];
    const records = depthSortedAgents([...this.agents.values()]);
    for (const record of records) {
      this.#advanceAndDraw(record, now);
    }
    for (const record of records) this.#drawAgentLabel(record);
    for (const record of records) this.#drawAgentChatBubbleFor(record, now);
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
      record.x = !coordinator && record.status === 'cancelled' ? 92 : record.target.x;
      record.y = !coordinator && record.status === 'cancelled' ? 414 : record.target.y;
      record.routeVia = null;
    }
  }

  #drawScene(now) {
    const context = this.context;
    if (this.backgroundImage) {
      context.drawImage(this.backgroundImage, 0, 0, 960, 576);
      return;
    }
    const gradient = context.createLinearGradient(0, 0, 960, 576);
    gradient.addColorStop(0, '#07111a');
    gradient.addColorStop(0.52, '#0e1c27');
    gradient.addColorStop(1, '#060e16');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 960, 576);

    for (let x = 70; x < 920; x += 210) {
      line(context, [[x, 32], [x + 300, 548]], '#10243055', 0.7);
    }

    for (let x = 96; x < 890; x += 92) {
      line(context, [[x, 86], [x + 230, 452]], '#23434b40', 0.8);
    }
    for (let x = 190; x < 930; x += 112) {
      line(context, [[x, 452], [x - 172, 86]], '#18384438', 0.8);
    }

    this.#drawGlassRoom(now);
  }

  #drawRouting(now) {
    const context = this.context;
    const routes = [
      [[54, 82], [54, 458], [906, 458], [906, 82]],
      [[154, 76], [54, 76]],
      [[806, 76], [906, 76]],
      [[888, 350], [906, 350]],
    ];
    for (const route of routes) {
      line(context, route, '#123f4a', 8);
      line(context, route, '#2aa7ba', 3);
      context.save();
      context.setLineDash([4, 10]);
      context.lineDashOffset = this.reducedMotion ? 0 : -now / 35;
      line(context, route, '#72fff0', 2);
      context.restore();
    }
  }

  #drawGlassRoom(now) {
    const context = this.context;
    const floor = REVIEW_ROOM_GEOMETRY.floor;
    const { wallHeight } = REVIEW_ROOM_GEOMETRY;
    const pulse = hologramPulse(now, this.reducedMotion);

    context.save();
    polygon(context, floor, '#19343ee8', '#4a8990');
    polygon(
      context,
      [floor[5], floor[6], [floor[6][0], floor[6][1] + 12], [floor[5][0], floor[5][1] + 12]],
      '#081923dd',
      '#1f4650',
    );
    polygon(
      context,
      [floor[4], floor[5], [floor[5][0], floor[5][1] + 12], [floor[4][0], floor[4][1] + 12]],
      '#0b1c26dd',
      '#1f4650',
    );
    polygon(
      context,
      [floor[6], floor[7], [floor[7][0], floor[7][1] + 12], [floor[6][0], floor[6][1] + 12]],
      '#0a1d27dd',
      '#1f4650',
    );

    const glow = context.createRadialGradient(490, 184, 10, 490, 184, 190);
    glow.addColorStop(0, `rgba(74, 235, 221, ${0.13 + pulse * 0.07})`);
    glow.addColorStop(1, '#4de3d900');
    polygon(context, floor, glow);

    // The wrap walls read as a complete enclosure, with a deliberate gap
    // across the front ramp rather than a floating rear-room vignette.
    for (const [bottomA, bottomB, fill] of [
      [floor[0], floor[1], '#245b654f'],
      [floor[1], floor[2], '#1f4e5c66'],
      [floor[2], floor[3], '#1d4b5d66'],
      [floor[3], floor[4], '#1b45545f'],
      [floor[7], floor[0], '#214c595f'],
    ]) {
      polygon(
        context,
        [bottomA, bottomB, [bottomB[0], bottomB[1] - wallHeight], [bottomA[0], bottomA[1] - wallHeight]],
        fill,
        '#63dfe3',
      );
    }

    for (const points of [
      [[302, 146], [406, 108], [554, 108], [658, 146], [648, 284], [312, 284], [262, 242]],
      [[332, 148], [420, 122], [540, 122], [628, 148], [620, 268], [340, 268], [290, 242]],
    ]) {
      polygon(context, points, null, '#3f8f9666');
    }
    line(context, [[332, 148], [620, 268]], '#265d6666', 1);
    line(context, [[628, 148], [340, 268]], '#265d6666', 1);
    line(context, [[480, 108], [480, 284]], '#265d6655', 1);
    for (const x of [364, 416, 544, 596]) {
      line(context, [[x, 118], [x + (480 - x) * 0.42, 286]], '#265d6650', 1);
    }

    for (const wallPath of [
      floor.slice(0, 5).map(([x, y]) => [x, y - wallHeight]),
      [floor[7], floor[0]].map(([x, y]) => [x, y - wallHeight]),
    ]) {
      line(context, wallPath, '#122d38', 8);
      line(context, wallPath, '#9af5ed', 2);
    }

    for (const bottom of [floor[0], floor[1], floor[2], floor[3], floor[4], floor[7]]) {
      const top = [bottom[0], bottom[1] - wallHeight];
      line(context, [bottom, top], '#13343f', 6);
      line(context, [bottom, top], '#b0fff4', 2);
    }

    for (const [x, y] of REVIEW_ROOM_PAD_GEOMETRY) this.#drawWorkPad(x, y);
    this.#drawServerBank(414, 116);
    this.#drawServerBank(436, 108);
    this.#drawServerBank(458, 102);
    this.#drawReviewConsole(344, 232);

    polygon(
      context,
      [[414, 198], [450, 218], [510, 218], [546, 198], [546, 210], [510, 230], [450, 230], [414, 210]],
      '#102630',
      '#315c64',
    );
    polygon(context, REVIEW_ROOM_GEOMETRY.table, '#244b56', '#81dfe0');
    context.save();
    context.shadowColor = '#4de3d9';
    context.shadowBlur = 8 + pulse * 10;
    polygon(context, [[426, 178], [450, 164], [510, 164], [534, 178], [534, 194], [510, 208], [450, 208], [426, 194]], null, '#72e8e1');
    polygon(context, [[438, 178], [456, 168], [504, 168], [522, 178], [522, 191], [504, 200], [456, 200], [438, 191]], '#28666c', '#b2fff6');
    polygon(context, [[450, 178], [480, 162], [510, 178], [480, 194]], '#2f7880', '#9afff4');
    line(context, [[456, 178], [480, 166], [504, 178]], '#b8fff8', 2);
    polygon(
      context,
      [[456, 143], [480, 132], [504, 143], [480, 155]],
      `rgba(86, 242, 226, ${0.22 + pulse * 0.12})`,
      '#8ffff4',
    );
    const lift = Math.round(pulse * 3);
    polygon(
      context,
      [[461, 118 - lift], [480, 108 - lift], [499, 118 - lift], [480, 128 - lift]],
      `rgba(55, 223, 214, ${0.13 + pulse * 0.13})`,
      '#67e9e2',
    );
    line(context, [[480, 111], [480, 157]], '#4ce8dc', 2);
    context.restore();

    rect(context, 365, 30, 230, 30, '#071721ee', 4);
    line(context, [[365, 30], [410, 30], [450, 24], [510, 24], [550, 30], [595, 30]], '#4edbd5', 2);
    line(context, [[365, 60], [595, 60]], '#1b6570', 3);
    text(context, 'REVIEW CHAMBER', 480, 45, {
      size: 12,
      bold: true,
      color: '#d2fffb',
    });

    context.restore();
  }

  #drawReviewConsole(x, y) {
    const context = this.context;
    polygon(context, [[x - 22, y], [x, y - 8], [x + 23, y], [x + 1, y + 9]], '#17333e', '#4ccfce');
    polygon(context, [[x - 22, y], [x + 1, y + 9], [x + 1, y + 16], [x - 22, y + 7]], '#10232d', '#315c64');
    polygon(context, [[x - 8, y - 4], [x + 8, y - 4], [x + 17, y], [x, y + 5]], '#0b252d', '#69e9df');
  }

  #drawServerBank(x, y) {
    const context = this.context;
    polygon(context, [[x - 9, y], [x, y - 4], [x + 10, y], [x + 1, y + 5]], '#172f39', '#4fb7bb');
    line(context, [[x - 6, y - 8], [x - 6, y + 5]], '#2b6470', 5);
    line(context, [[x + 6, y - 8], [x + 6, y + 5]], '#2b6470', 5);
  }

  #drawWorkPad(x, y) {
    polygon(
      this.context,
      [[x - 14, y], [x - 5, y - 4], [x + 10, y - 1], [x + 1, y + 5]],
      '#15323d',
      '#55cbd0',
    );
  }

  #drawArtifactNode(x, y, label, kind) {
    const context = this.context;
    context.save();
    context.shadowColor = '#38e8d2';
    context.shadowBlur = 9;
    polygon(context, [[x - 25, y], [x, y - 13], [x + 25, y], [x, y + 13]], '#112d37', '#42dfd0');
    context.restore();
    line(context, [[x - 11, y - 4], [x + 1, y - 9], [x + 11, y - 4]], '#8ef8eb', 2);
    if (kind === 'check') {
      line(context, [[x - 8, y + 2], [x - 2, y + 6], [x + 9, y - 4]], '#72ff9d', 3);
    } else if (kind === 'cloud') {
      line(context, [[x - 11, y], [x - 6, y - 7], [x + 1, y - 7], [x + 9, y - 2], [x + 13, y + 2]], '#8adfff', 3);
    } else if (kind === 'chart') {
      line(context, [[x - 10, y + 5], [x - 5, y], [x, y + 3], [x + 10, y - 6]], '#72ff9d', 3);
    } else if (kind === 'code') {
      text(context, '<>', x, y + 1, { size: 10, bold: true, color: '#b3c8ff' });
    } else {
      line(context, [[x - 10, y], [x + 7, y]], '#8ef8eb', 2);
      line(context, [[x - 10, y + 5], [x + 2, y + 5]], '#8ef8eb', 2);
    }
    rect(context, x - 37, y + 17, 74, 16, '#08131bd9', 3);
    text(context, label, x, y + 25, { size: 7, bold: true, color: '#a8d8df' });
  }

  #drawDesk(x, y) {
    const context = this.context;
    polygon(context, [[x - 45, y + 8], [x, y - 14], [x + 49, y + 8], [x + 3, y + 31]], '#243b45', '#3e6671');
    polygon(context, [[x - 45, y + 8], [x + 3, y + 31], [x + 3, y + 40], [x - 45, y + 17]], '#172a33', '#294650');
    polygon(context, [[x + 3, y + 31], [x + 49, y + 8], [x + 49, y + 18], [x + 3, y + 40]], '#101f28', '#294650');
    polygon(context, [[x - 5, y - 14], [x + 4, y - 19], [x + 34, y - 4], [x + 25, y + 1]], '#0a151d', '#55dfd1');
    polygon(context, [[x - 3, y - 14], [x + 5, y - 17], [x + 29, y - 5], [x + 21, y - 1]], '#1b6670', '#7effef');
    line(context, [[x - 4, y + 2], [x + 16, y + 11], [x + 31, y + 4]], '#78909b', 2);
  }

  #drawEntry() {
    const context = this.context;
    polygon(context, [[62, 382], [92, 366], [126, 382], [96, 399]], '#17323c', '#43d8cb');
    line(context, [[74, 394], [92, 404], [113, 393]], '#6bfff0', 2);
    text(context, 'EVENT IN', 92, 420, { size: 8, bold: true, color: '#76ddd3' });
  }

  #advanceAndDraw(record, now) {
    const coordinator = record.agent.role === 'coordinator';
    const terminalExit = !coordinator
      && (record.status === 'cancelled' || record.status === 'failed');
    let targetX = terminalExit ? 92 : record.target.x;
    let targetY = terminalExit ? 414 : record.target.y;
    if (!terminalExit && record.routeVia) {
      targetX = record.routeVia.x;
      targetY = record.routeVia.y;
    }
    if (record.agent.role === 'coordinator') record.routeVia = null;
    if (!this.reducedMotion) {
      const distance = Math.hypot(targetX - record.x, targetY - record.y);
      if (distance > 0.5) {
        const step = Math.min(distance, 2.5);
        record.x += ((targetX - record.x) / distance) * step;
        record.y += ((targetY - record.y) / distance) * step;
      }
    }
    if (!this.reducedMotion && record.routeVia) {
      if (Math.hypot(record.routeVia.x - record.x, record.routeVia.y - record.y) <= 3) {
        record.routeVia = null;
      }
    }
    const moving = Math.hypot(targetX - record.x, targetY - record.y) > 7;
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
      this.#drawCoordinatorHologram(x, y, renderScale, now, spriteBounds);
    }
    this.#drawCharacterSpriteOcclusion(spriteBounds, y, record.agent.agentId);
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
    const statusText = record.agent.task || record.agent.detail || presentation.action;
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
    const opacity = agentChatOpacity(
      now,
      record.chatAt,
      5000,
      this.reducedMotion,
    );
    const chatLines = record.chatText ? [record.chatText] : [];
    if (!opacity || chatLines.length === 0) return;
    const context = this.context;
    const lines = chatLines.flatMap((line) =>
      wrapChatLines(truncate(line, 220), 48, 2),
    ).slice(-2);
    const { width, height } = agentChatBubbleDimensionsFor(lines, renderScale);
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
    );
    if (!placement) return;
    this.bubbleAreas.push(Object.freeze({
      ...placement,
      bottom: placement.bottom + 8 * renderScale,
    }));
    const bubbleX = placement.x;
    const bubbleBottom = placement.bottom;
    const bubbleY = placement.top;
    const tailX = agentChatBubbleTailXFor(x, placement, renderScale, 6);

    context.save();
    context.globalAlpha = opacity;
    context.fillStyle = '#07131be8';
    context.strokeStyle = `${presentation.color}cc`;
    context.lineWidth = 1.25;
    context.beginPath();
    context.roundRect(bubbleX - width / 2, bubbleY, width, height, 8 * renderScale);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(tailX - 6 * renderScale, bubbleBottom);
    context.lineTo(tailX, bubbleBottom + 8 * renderScale);
    context.lineTo(tailX + 6 * renderScale, bubbleBottom);
    context.closePath();
    context.fill();
    context.stroke();
    lines.forEach((line, index) => {
      text(context, line, bubbleX, bubbleY + 16 * renderScale + index * 13 * renderScale, {
        size: Math.round(8 * renderScale),
        bold: true,
        align: 'center',
        color: '#f0fbff',
      });
    });
    context.restore();
  }

  #drawSelectionBubble(agent, x, y, presentation, renderScale) {
    const context = this.context;
    const lines = selectedAgentBubbleLines(agent);
    if (lines.length === 0) return;
    const width = 230 * renderScale;
    const height = 74 * renderScale;
    const bubbleX = Math.max(width / 2 + 8, Math.min(960 - width / 2 - 8, x));
    const bubbleBottom = Math.max(8 + height, y - 82 * renderScale);
    const bubbleY = bubbleBottom - height;
    const tailY = bubbleBottom;
    const tailX = agentChatBubbleTailXFor(x, {
      left: bubbleX - width / 2,
      right: bubbleX + width / 2,
    }, renderScale, 7);

    context.save();
    context.fillStyle = '#07131be8';
    context.strokeStyle = `${presentation.color}cc`;
    context.lineWidth = 1.25;
    context.beginPath();
    context.roundRect(bubbleX - width / 2, bubbleY, width, height, 8 * renderScale);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(tailX - 7 * renderScale, tailY);
    context.lineTo(tailX, tailY + 9 * renderScale);
    context.lineTo(tailX + 7 * renderScale, tailY);
    context.closePath();
    context.fill();
    context.stroke();

    text(context, truncate(lines[0], 34), bubbleX, bubbleY + 38 * renderScale, {
      size: Math.round(8 * renderScale),
      bold: true,
      align: 'center',
      color: '#f0fbff',
    });
    context.restore();
  }

  #drawCharacterSpriteOcclusion(spriteBounds, y, agentId) {
    if (
      !spriteBounds
      || !this.foregroundImage
      || !this.occlusionMaskImage
      || !this.occlusionMaskImageData
      || !spriteBounds.imageData
      || !spriteBounds.source
      || !spriteBounds.destination
    ) return;
    const context = this.context;
    const index = hashAgentId(agentId);
    for (const object of OFFICE_OBJECT_BOUNDS) {
      if (!characterSpriteOcclusionFor(spriteBounds, object, y, {
        foregroundAvailable: true,
        maskAvailable: true,
        index,
        spriteImageData: spriteBounds.imageData,
        spriteSource: spriteBounds.source,
        spriteDestination: spriteBounds.destination,
        maskImageData: this.occlusionMaskImageData,
      })) continue;
      const bounds = object.bounds;
      const left = Math.max(spriteBounds.left, bounds.left);
      const top = Math.max(spriteBounds.top, bounds.top);
      const right = Math.min(spriteBounds.right, bounds.right);
      const bottom = Math.min(spriteBounds.bottom, bounds.bottom);
      if (right <= left || bottom <= top) continue;
      const occludedPixels = sampleOccludedSpritePixels(
        spriteBounds.imageData,
        spriteBounds.source,
        spriteBounds.destination,
        this.occlusionMaskImageData,
        { left, top, right, bottom },
      );
      if (occludedPixels.length === 0) continue;
      context.save();
      context.beginPath();
      for (const pixel of occludedPixels) {
        context.rect(pixel.x, pixel.y, 1, 1);
      }
      context.clip();
      context.drawImage(this.foregroundImage, 0, 0, 960, 576);
      context.restore();
    }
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
    const frame = robotFrameFor(
      record.status,
      moving,
      now,
      this.reducedMotion,
      record.agent.role,
    );
    const row = robotRoleRowFor(record.agent.role);
    const context = this.context;
    const cellWidth = Math.floor(this.robotSprite.width / ROBOT_FRAME_COUNT);
    const cellHeight = Math.floor(this.robotSprite.height / ROBOT_ROW_COUNT);
    const scale = Math.min(70 / cellWidth, 92 / cellHeight) * perspectiveScale;
    const width = cellWidth * scale;
    const height = cellHeight * scale;
    const coordinator = record.agent.role === 'coordinator';
    const anchor = characterRenderAnchorFor(
      record.agent.role,
      x,
      y,
      perspectiveScale,
    );
    const spriteBottom = anchor.y + (coordinator ? 0 : 14 * perspectiveScale);
    const cellLeft = Math.floor(frame * this.robotSprite.width / ROBOT_FRAME_COUNT);
    const cellTop = Math.floor(row * this.robotSprite.height / ROBOT_ROW_COUNT);
    context.save();
    context.imageSmoothingEnabled = false;
    context.shadowColor = coordinator ? '#65fff0' : presentation.color;
    context.shadowBlur = coordinator
      ? (record.agent.agentId === this.selectedId ? 26 : 16)
      : (record.agent.agentId === this.selectedId ? 18 : 8);
    context.globalAlpha = coordinator ? 0.82 : 1;
    context.drawImage(
      this.robotSprite.image,
      cellLeft,
      cellTop,
      cellWidth,
      cellHeight,
      anchor.x - width / 2,
      spriteBottom - height + bob * perspectiveScale,
      width,
      height,
    );
    context.restore();
    return {
      left: anchor.x - width / 2,
      top: spriteBottom - height + bob * perspectiveScale,
      right: anchor.x + width / 2,
      bottom: spriteBottom + bob * perspectiveScale,
      imageData: this.robotSprite.imageData,
      source: {
        left: cellLeft,
        top: cellTop,
        width: cellWidth,
        height: cellHeight,
      },
      destination: {
        left: anchor.x - width / 2,
        top: spriteBottom - height + bob * perspectiveScale,
        width,
        height,
      },
    };
  }

  #loadBackground() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth === 960 && image.naturalHeight === 576) {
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

  #loadForeground() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth === 960 && image.naturalHeight === 576) {
        this.foregroundImage = image;
      } else {
        this.foregroundImage = null;
      }
      this.draw(performance.now());
    };
    image.onerror = () => {
      this.foregroundImage = null;
    };
    image.src = '/office-foreground.png';
  }

  #loadOcclusionMask() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth === 960 && image.naturalHeight === 576) {
        this.occlusionMaskImage = image;
        try {
          const maskCanvas =
            typeof OffscreenCanvas === 'function'
              ? new OffscreenCanvas(960, 576)
              : globalThis.document?.createElement('canvas');
          if (maskCanvas) {
            maskCanvas.width = 960;
            maskCanvas.height = 576;
            const maskContext = maskCanvas.getContext('2d');
            if (maskContext) {
              maskContext.drawImage(image, 0, 0, 960, 576);
              this.occlusionMaskImageData =
                maskContext.getImageData(0, 0, 960, 576);
            }
          }
        } catch {
          this.occlusionMaskImage = null;
          this.occlusionMaskImageData = null;
        }
      } else {
        this.occlusionMaskImage = null;
        this.occlusionMaskImageData = null;
      }
      this.draw(performance.now());
    };
    image.onerror = () => {
      this.occlusionMaskImage = null;
    };
    image.src = '/office-occlusion-mask.png';
  }

  #loadRobotSprite() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      try {
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        if (!width || !height) return;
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
        if (bounds.every((bound) => bound === null)) return;
        this.robotSprite = { image, imageData, bounds, width, height };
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
    rect(this.context, 304, 270, 352, 72, '#07121ae6', 8);
    text(this.context, 'NETWORK READY', 480, 292, {
      size: 15,
      bold: true,
      color: '#a8fbef',
    });
    text(this.context, 'Workstations appear only when real agent events arrive.', 480, 320, {
      size: 10,
      color: '#829ba6',
    });
  }

  #handleClick(event) {
    const bounds = this.canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 960 / bounds.width;
    const y = (event.clientY - bounds.top) * 576 / bounds.height;
    const area = [...this.hitAreas].reverse().find(
      (item) =>
        x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height,
    );
    if (area) this.onSelect?.(area.id);
  }
}
