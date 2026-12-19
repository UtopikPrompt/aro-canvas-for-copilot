const STATUSES = new Set(['running', 'idle', 'completed', 'failed', 'cancelled']);

export const STATUS_PRESENTATION = Object.freeze({
  running: { label: 'Running', color: '#50f6d1', action: 'working' },
  idle: { label: 'Idle', color: '#7da2ff', action: 'thinking' },
  completed: { label: 'Completed', color: '#72ff9d', action: 'approved' },
  failed: { label: 'Failed', color: '#ff668c', action: 'attention needed' },
  cancelled: { label: 'Cancelled', color: '#ffc766', action: 'departing' },
});

const DESKS = [
  [252, 188],
  [388, 235],
  [524, 282],
  [660, 235],
  [796, 188],
  [320, 336],
  [456, 383],
  [592, 336],
  [728, 383],
];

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
    this.#loop();
  }

  update(agents) {
    const capacity = Math.max(DESKS.length, agents.length);
    const slots = assignDeskSlots(agents.map((agent) => agent.agentId), capacity);
    const currentIds = new Set(agents.map((agent) => agent.agentId));
    for (const [id] of this.agents) {
      if (!currentIds.has(id)) this.agents.delete(id);
    }
    for (const agent of agents) {
      const target = deskPosition(slots.get(agent.agentId));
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
    for (const record of this.agents.values()) this.#advanceAndDraw(record, now);
    this.#drawTimeline(now);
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
    const gradient = context.createLinearGradient(0, 0, 960, 576);
    gradient.addColorStop(0, '#09121c');
    gradient.addColorStop(0.55, '#101d29');
    gradient.addColorStop(1, '#071019');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 960, 576);
    for (let x = -40; x < 1000; x += 42) {
      line(context, [[x, 82], [x + 520, 576]], '#17303d', 0.7);
      line(context, [[x + 520, 82], [x, 576]], '#102834', 0.7);
    }

    polygon(context, [[110, 116], [480, 54], [874, 116], [504, 430]], '#142833', '#245160');
    polygon(context, [[110, 116], [504, 430], [504, 448], [110, 132]], '#0b1a23', '#1a3541');
    polygon(context, [[504, 430], [874, 116], [874, 132], [504, 448]], '#0d1721', '#1a3541');
    this.#drawRouting(now);
    this.#drawGlassRoom();
    this.#drawArtifactNode(168, 122, 'DOCS', 'document');
    this.#drawArtifactNode(850, 156, 'CHECKS', 'check');
    this.#drawArtifactNode(112, 310, 'CLOUD', 'cloud');
    this.#drawArtifactNode(858, 318, 'CODE', 'code');
    this.#drawArtifactNode(720, 84, 'INSIGHTS', 'chart');
    for (const desk of DESKS) this.#drawDesk(desk[0], desk[1]);
    this.#drawEntry();
  }

  #drawRouting(now) {
    const context = this.context;
    const routes = DESKS.map(([x, y]) => [[x, y + 18], [x - 38, y + 52], [174, 400], [92, 414]]);
    routes.push(
      [[168, 122], [232, 166], [252, 188]],
      [[850, 156], [796, 188], [660, 235]],
      [[112, 310], [204, 340], [320, 336]],
      [[858, 318], [790, 350], [728, 383]],
      [[720, 84], [704, 140], [796, 188]],
    );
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

  #drawGlassRoom() {
    const context = this.context;
    polygon(context, [[436, 116], [582, 92], [690, 130], [544, 168]], '#153541cc', '#48cbd8');
    polygon(context, [[436, 116], [544, 168], [544, 238], [436, 184]], '#1b657066', '#4ccfdb');
    polygon(context, [[544, 168], [690, 130], [690, 198], [544, 238]], '#163e4d88', '#4ccfdb');
    line(context, [[474, 136], [474, 206]], '#7ceff2aa', 1);
    line(context, [[618, 148], [618, 216]], '#7ceff2aa', 1);
    polygon(context, [[500, 151], [590, 136], [628, 151], [538, 174]], '#264d59', '#7ad8df');
    text(context, 'REVIEW ROOM', 560, 101, { size: 10, bold: true, color: '#b8fbf7' });
    text(context, 'PROTECTED WORKSPACE', 560, 116, { size: 8, color: '#73aeb8' });
  }

  #drawArtifactNode(x, y, label, kind) {
    const context = this.context;
    context.save();
    context.shadowColor = '#38e8d2';
    context.shadowBlur = 14;
    polygon(context, [[x - 34, y], [x, y - 18], [x + 34, y], [x, y + 18]], '#112d37', '#42dfd0');
    context.restore();
    line(context, [[x - 14, y - 5], [x + 2, y - 12], [x + 15, y - 5]], '#8ef8eb', 2);
    if (kind === 'check') {
      line(context, [[x - 10, y + 2], [x - 3, y + 8], [x + 12, y - 5]], '#72ff9d', 3);
    } else if (kind === 'cloud') {
      line(context, [[x - 15, y], [x - 8, y - 9], [x + 2, y - 10], [x + 12, y - 3], [x + 18, y + 3]], '#8adfff', 3);
    } else if (kind === 'chart') {
      line(context, [[x - 14, y + 7], [x - 7, y], [x + 1, y + 4], [x + 14, y - 8]], '#72ff9d', 3);
    } else if (kind === 'code') {
      text(context, '<>', x, y + 1, { size: 12, bold: true, color: '#b3c8ff' });
    } else {
      line(context, [[x - 13, y], [x + 9, y]], '#8ef8eb', 2);
      line(context, [[x - 13, y + 6], [x + 2, y + 6]], '#8ef8eb', 2);
    }
    rect(context, x - 46, y + 24, 92, 18, '#08131bd9', 3);
    text(context, label, x, y + 33, { size: 8, bold: true, color: '#a8d8df' });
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
    const targetX = record.status === 'cancelled' ? 92 : record.target.x;
    const targetY = record.status === 'cancelled' ? 414 : record.target.y;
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
    const selected = record.agent.agentId === this.selectedId;
    context.save();
    context.shadowColor = presentation.color;
    context.shadowBlur = selected ? 18 : 8;
    polygon(context, [[x - 18, y + 2], [x, y - 9], [x + 19, y + 2], [x, y + 14]], '#18333d', presentation.color);
    context.restore();
    const bob = this.reducedMotion ? 0 : Math.round(Math.sin(now / 220 + hashAgentId(record.agent.agentId)) * 2);
    rect(context, x - 11, y - 35 + bob, 22, 21, '#a8d9dc', 6);
    rect(context, x - 7, y - 29 + bob, 14, 8, '#102630', 3);
    rect(context, x - 5, y - 27 + bob, 4, 3, presentation.color, 1);
    rect(context, x + 1, y - 27 + bob, 4, 3, presentation.color, 1);
    line(context, [[x, y - 36 + bob], [x, y - 44 + bob]], '#6fd9d1', 2);
    rect(context, x - 2, y - 47 + bob, 4, 4, presentation.color, 2);
    line(context, [[x - 10, y - 13], [x - 22, y + 1], [x - 31, y - 5]], '#83bdc5', 5);
    line(context, [[x + 10, y - 13], [x + 22, y + 1], [x + 31, y - 6]], '#83bdc5', 5);
    this.#drawStateGlyph(record, x, y, now, moving);
    rect(context, x - 57, y + 20, 114, 30, '#07121adf', 5);
    rect(context, x - 57, y + 20, 4, 30, presentation.color);
    text(context, truncate(record.agent.name || record.agent.agentId, 17), x + 3, y + 31, {
      size: 9,
      bold: true,
      color: '#effcff',
    });
    text(context, truncate(record.agent.task || presentation.action, 21), x + 3, y + 43, {
      size: 7,
      color: presentation.color,
    });
    this.hitAreas.push({ id: record.agent.agentId, x: x - 60, y: y - 55, width: 120, height: 108 });
  }

  #drawStateGlyph(record, x, y, now, moving) {
    const context = this.context;
    const presentation = statusPresentation(record.status);
    if (record.status === 'running' && !moving) {
      const offset = this.reducedMotion ? 0 : Math.floor(now / 180) % 4;
      for (let index = 0; index < 3; index += 1) {
        rect(context, x + 24, y - 20 - index * 7 - offset, 5, 3, '#50f6d1', 1);
      }
    } else if (record.status === 'idle') {
      const dots = this.reducedMotion ? 3 : (Math.floor(now / 430) % 3) + 1;
      text(context, '•'.repeat(dots), x + 28, y - 30, { size: 12, color: '#9cb6ff' });
    } else if (record.status === 'completed') {
      const radius = this.reducedMotion ? 18 : 15 + (Math.floor(now / 700) % 3) * 3;
      context.strokeStyle = presentation.color;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y - 18, radius, 0, Math.PI * 2);
      context.stroke();
      text(context, '✓', x + 31, y - 34, { size: 15, bold: true, color: presentation.color });
    } else if (record.status === 'failed') {
      rect(context, x + 21, y - 51, 22, 22, '#4a1423', 3);
      text(context, '!', x + 32, y - 40, { size: 15, bold: true, color: presentation.color });
    } else if (record.status === 'cancelled') {
      line(context, [[x + 22, y - 28], [x + 38, y - 40], [x + 38, y - 30]], presentation.color, 3);
    }
  }

  #drawTimeline() {
    const context = this.context;
    const counts = [...this.agents.values()].reduce((total, record) => {
      total[record.status] = (total[record.status] || 0) + 1;
      return total;
    }, {});
    const stages = [
      ['EVENT', (counts.idle || 0) + (counts.running || 0), '#55dce9'],
      ['RUN', counts.running || 0, '#50f6d1'],
      ['REVIEW', counts.failed || 0, '#ff668c'],
      ['DONE', counts.completed || 0, '#72ff9d'],
    ];
    rect(context, 82, 472, 796, 62, '#07121ae8', 8);
    line(context, [[130, 502], [814, 502]], '#24434f', 3);
    stages.forEach(([label, count, color], index) => {
      const x = 130 + index * 228;
      context.fillStyle = count > 0 ? color : '#183541';
      context.beginPath();
      context.arc(x, 502, count > 0 ? 8 : 6, 0, Math.PI * 2);
      context.fill();
      text(context, label, x, 521, { size: 8, bold: true, color: '#9bb2bc' });
      text(context, String(count).padStart(2, '0'), x, 486, { size: 8, color });
    });
    text(context, 'EVENT-DRIVEN PROCESS', 790, 486, {
      size: 8,
      align: 'right',
      bold: true,
      color: '#5f8791',
    });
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
