const STATUSES = new Set(['running', 'idle', 'completed', 'failed', 'cancelled']);

export const STATUS_PRESENTATION = Object.freeze({
  running: { label: 'Running', color: '#50f6d1', action: 'working' },
  idle: { label: 'Idle', color: '#7da2ff', action: 'thinking' },
  completed: { label: 'Completed', color: '#72ff9d', action: 'approved' },
  failed: { label: 'Failed', color: '#ff668c', action: 'attention needed' },
  cancelled: { label: 'Cancelled', color: '#ffc766', action: 'departing' },
});

export const OFFICE_DESK_GEOMETRY = Object.freeze([
  Object.freeze([280, 190]),
  Object.freeze([350, 150]),
  Object.freeze([430, 128]),
  Object.freeze([530, 128]),
  Object.freeze([610, 150]),
  Object.freeze([680, 190]),
  Object.freeze([700, 270]),
  Object.freeze([620, 334]),
  Object.freeze([530, 370]),
  Object.freeze([430, 370]),
  Object.freeze([340, 334]),
  Object.freeze([260, 270]),
]);
const DESKS = OFFICE_DESK_GEOMETRY;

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
const ROBOT_ROLE_ROWS = Object.freeze({
  coordinator: 0,
  judge: 1,
  specialist: 2,
});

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
  return ROBOT_ROLE_ROWS[role] ?? ROBOT_ROLE_ROWS.specialist;
}

export function robotRoleScaleFor(role) {
  return role === 'coordinator' ? 1.08 : 1;
}

export function perspectiveScaleForY(y, role) {
  if (role === 'coordinator') return robotRoleScaleFor(role);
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
    .sort((a, b) => a.record.y - b.record.y || a.index - b.index)
    .map(({ record }) => record);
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
  if (status === 'failed' || status === 'cancelled') {
    return Object.freeze({ x: 92, y: 414, slot });
  }
  if (role === 'coordinator') {
    const offset = Math.floor(Math.max(0, slot) / 8) % 2;
    if (stage === 'route') return Object.freeze({ x: 92, y: 414, slot });
    return Object.freeze({ x: 480 + offset * 18, y: 330 - offset * 8, slot });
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
    const capacity = Math.max(DESKS.length, agents.length);
    const slots = assignDeskSlots(agents.map((agent) => agent.agentId), capacity);
    const currentIds = new Set(agents.map((agent) => agent.agentId));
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
      if (previous) {
        previous.agent = agent;
        previous.target = target;
        if (previous.status !== agent.status && this.reducedMotion) {
          previous.x = target.x;
          previous.y = target.y;
        }
        previous.status = agent.status;
      } else {
        this.agents.set(agent.agentId, {
          agent,
          status: agent.status,
          target,
          x: this.reducedMotion ? target.x : 92,
          y: this.reducedMotion ? target.y : 414,
          accent: `hsl(${hashAgentId(agent.agentId) % 360} 72% 62%)`,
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
    for (const record of depthSortedAgents([...this.agents.values()])) {
      this.#advanceAndDraw(record, now);
    }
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
      record.x = record.status === 'cancelled' ? 92 : record.target.x;
      record.y = record.status === 'cancelled' ? 414 : record.target.y;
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
    const terminalExit = record.status === 'cancelled' || record.status === 'failed';
    const targetX = terminalExit ? 92 : record.target.x;
    const targetY = terminalExit ? 414 : record.target.y;
    if (!this.reducedMotion) {
      const distance = Math.hypot(targetX - record.x, targetY - record.y);
      if (distance > 0.5) {
        const step = Math.min(distance, 2.5);
        record.x += ((targetX - record.x) / distance) * step;
        record.y += ((targetY - record.y) / distance) * step;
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
    const calmStatus = record.status === 'idle' || record.status === 'completed';
    const bob =
      this.reducedMotion || calmStatus
        ? 0
        : Math.round(Math.sin(now / 220 + hashAgentId(record.agent.agentId)) * 2);
    if (!this.#drawRobotSprite(record, x, y, now, moving, bob, presentation, renderScale)) {
      this.#drawProceduralRobot(x, y, bob, presentation, renderScale);
    }
    context.save();
    context.translate(x, y);
    context.scale(renderScale, renderScale);
    this.#drawStateGlyph(record, 0, 0, now, moving);
    context.restore();
    rect(context, x - 57 * labelScale, y + 20 * labelScale, 114 * labelScale, 30 * labelScale, '#07121adf', 5);
    rect(context, x - 57 * labelScale, y + 20 * labelScale, 4 * labelScale, 30 * labelScale, presentation.color);
    text(context, truncate(record.agent.name || record.agent.agentId, 17), x + 3 * labelScale, y + 31 * labelScale, {
      size: Math.round(9 * labelScale),
      bold: true,
      color: '#effcff',
    });
    text(context, truncate(record.agent.task || presentation.action, 21), x + 3 * labelScale, y + 43 * labelScale, {
      size: Math.round(7 * labelScale),
      color: presentation.color,
    });
    this.hitAreas.push({ id: record.agent.agentId, ...agentHitAreaFor(x, y, record.agent.role) });
  }

  #drawProceduralRobot(x, y, bob, presentation, scale) {
    const context = this.context;
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    rect(context, -11, -35 + bob, 22, 21, '#a8d9dc', 6);
    rect(context, -7, -29 + bob, 14, 8, '#102630', 3);
    rect(context, -5, -27 + bob, 4, 3, presentation.color, 1);
    rect(context, 1, -27 + bob, 4, 3, presentation.color, 1);
    line(context, [[0, -36 + bob], [0, -44 + bob]], '#6fd9d1', 2);
    rect(context, -2, -47 + bob, 4, 4, presentation.color, 2);
    line(context, [[-10, -13], [-22, 1], [-31, -5]], '#83bdc5', 5);
    line(context, [[10, -13], [22, 1], [31, -6]], '#83bdc5', 5);
    context.restore();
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
    const cellLeft = Math.floor(frame * this.robotSprite.width / ROBOT_FRAME_COUNT);
    const cellTop = Math.floor(row * this.robotSprite.height / ROBOT_ROW_COUNT);
    context.save();
    context.imageSmoothingEnabled = false;
    context.shadowColor = presentation.color;
    context.shadowBlur = record.agent.agentId === this.selectedId ? 18 : 8;
    context.drawImage(
      this.robotSprite.image,
      cellLeft,
      cellTop,
      cellWidth,
      cellHeight,
      x - width / 2,
      y + 14 * perspectiveScale - height + bob * perspectiveScale,
      width,
      height,
    );
    context.restore();
    return true;
  }

  #loadBackground() {
    if (typeof Image === 'undefined') return;
    const image = new Image();
    image.onload = () => {
      this.backgroundImage = image;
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
        const bounds = visibleSpriteBounds(
          analysisContext.getImageData(0, 0, analysisCanvas.width, analysisCanvas.height),
          ROBOT_FRAME_COUNT,
          ROBOT_ROW_COUNT,
        );
        if (bounds.every((bound) => bound === null)) return;
        this.robotSprite = { image, bounds, width, height };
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
