import { WorkflowOffice, statusPresentation } from './office.js';
import {
  advanceUpdateOrder,
  EMPTY_UPDATE_ORDER,
  filterAgentVisibility,
  focusScrollBehavior,
  idleFilterLabel,
  visibleSelection,
} from './ui-state.js';

const list = document.querySelector('#agent-list');
const emptyState = document.querySelector('#empty-state');
const runningCount = document.querySelector('#running-count');
const limitation = document.querySelector('#limitation');
const updatedAt = document.querySelector('#updated-at');
const officeSummary = document.querySelector('#office-summary');
const officeControls = document.querySelector('#office-agent-controls');
const showIdleInput = document.querySelector('#show-idle');
const showIdleLabel = document.querySelector('#idle-filter-label');
const canvas = document.querySelector('#office-canvas');
const safetyProjection = document.querySelector('#operational-safety');
let selectedAgentId = '';
let localUpdateSequence = 0;
let appliedUpdateOrder = EMPTY_UPDATE_ORDER;
let latestSnapshot;
let showIdle = true;

function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function compactCardActivity(value, maxLength = 180) {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`[\]#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return text.length > maxLength
    ? `${text.slice(0, maxLength - 1).trim()}…`
    : text;
}

function appendText(parent, tag, text, className) {
  if (!text) return;
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
}

function selectAgent(agentId, { focus = false } = {}) {
  selectedAgentId = agentId;
  office.select(agentId);
  for (const card of list.querySelectorAll('.agent-card')) {
    const selected = card.dataset.agentId === agentId;
    card.querySelector('.agent-focus')?.setAttribute('aria-pressed', String(selected));
  }
  for (const button of officeControls.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.agentId === agentId));
  }
  const card = [...list.querySelectorAll('.agent-card')].find(
    (item) => item.dataset.agentId === agentId,
  );
  if (focus && card) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({
      block: 'nearest',
      behavior: focusScrollBehavior(reducedMotion),
    });
  }
}

function renderOfficeControls(agents) {
  officeControls.replaceChildren();
  const nameCounts = new Map();
  for (const agent of agents) {
    const name = String(agent.name || agent.agentId || 'Agent')
      .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
      .trim();
    nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
  }
  for (const agent of agents) {
    const presentation = statusPresentation(agent.status);
    const baseName = String(agent.name || agent.agentId || 'Agent')
      .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
      .trim();
    const labelName = nameCounts.get(baseName) > 1
      ? `${baseName} · ${String(agent.agentId).slice(-4)}`
      : baseName;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'office-agent-button';
    button.dataset.status = agent.status;
    button.dataset.role = agent.role || 'specialist';
    button.dataset.agentId = agent.agentId;
    button.setAttribute('aria-pressed', String(agent.agentId === selectedAgentId));
    button.setAttribute(
      'aria-label',
      `${labelName}, ${agent.role || 'specialist'}, ${presentation.label}. ${agent.task || presentation.action}`,
    );
    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    copy.textContent = `${labelName} — ${presentation.label}`;
    button.append(dot, copy);
    button.addEventListener('click', () => selectAgent(agent.agentId, { focus: true }));
    officeControls.append(button);
  }
}

function safetyDisplay(value) {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return typeof value === 'string' && value.trim() ? value : 'Not provided';
}

function renderOperationalSafety(projection) {
  const value = projection && typeof projection === 'object' ? projection : {};
  const items = [
    ['Scope', value.scope],
    ['Release', value.release],
    ['Kill switch verified', value.killSwitch?.verified],
    ['Kill switch active', value.killSwitch?.active],
    ['Kill switch revision', value.killSwitch?.revision],
    ['Kill switch fresh', value.killSwitch?.fresh],
    ['Kill switch observed', value.killSwitch?.observed],
    ['Telemetry assessment', value.telemetry?.assessment],
    ['Drift state', value.drift?.state],
    ['Revalidation state', value.revalidation?.state],
    ['Canary state', value.canary?.state],
    ['Canary reason', value.canary?.reason],
    ['Baseline verified', value.baseline?.verified],
    ['Baseline ref', value.baseline?.ref],
  ];
  safetyProjection.replaceChildren(
    ...items.map(([label, content]) => {
      const item = document.createElement('div');
      item.className = 'safety-item';
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = safetyDisplay(content);
      if (description.textContent === 'Not provided') description.className = 'safety-missing';
      item.append(term, description);
      return item;
    }),
  );
}

function render(snapshot) {
  const allAgents = Array.isArray(snapshot.agents) ? snapshot.agents : [];
  const { idleCount, visibleAgents } = filterAgentVisibility(allAgents, showIdle);
  const activeElement = document.activeElement;
  const focusWasInAgentList = list.contains(activeElement);
  const focusWasInOfficeControls = officeControls.contains(activeElement);
  const focusedAgentId =
    activeElement?.closest?.('[data-agent-id]')?.dataset.agentId || selectedAgentId;

  latestSnapshot = snapshot;
  selectedAgentId = visibleSelection(selectedAgentId, visibleAgents);
  office.select(selectedAgentId);
  showIdleInput.checked = showIdle;
  showIdleLabel.textContent = idleFilterLabel(showIdle, idleCount);
  renderOperationalSafety(snapshot.operationalSafety);

  runningCount.textContent = String(snapshot.runningCount || 0);
  limitation.textContent = snapshot.limitation || '';
  updatedAt.textContent = snapshot.updatedAt ? `Updated ${timeLabel(snapshot.updatedAt)}` : '';
  const stateCounts = allAgents.reduce((counts, agent) => {
    counts[agent.status] = (counts[agent.status] || 0) + 1;
    return counts;
  }, {});
  const countLabel = Object.entries(stateCounts)
    .map(([status, count]) => `${count} ${status}`)
    .join(' · ');
  const totalLabel = `${allAgents.length} agent${allAgents.length === 1 ? '' : 's'}`;
  const visibilityLabel =
    visibleAgents.length === allAgents.length
      ? totalLabel
      : `${visibleAgents.length} visible of ${totalLabel}`;
  officeSummary.textContent = allAgents.length
    ? `${visibilityLabel} · ${countLabel}`
    : '0 agents · office ready';
  list.replaceChildren();
  emptyState.hidden = visibleAgents.length > 0;
  emptyState.textContent = allAgents.length
    ? `No visible agents. ${idleCount} idle agent${idleCount === 1 ? ' is' : 's are'} hidden.`
    : 'Waiting for agent events or status reports.';

  const nameCounts = new Map();
  for (const agent of visibleAgents) {
    const name = String(agent.name || agent.agentId || 'Agent')
      .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
      .trim();
    nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
  }

  for (const agent of visibleAgents) {
    const card = document.createElement('li');
    card.className = 'agent-card';
    card.dataset.status = agent.status;
    card.dataset.role = agent.role || 'specialist';
    card.dataset.agentId = agent.agentId;
    const title = document.createElement('div');
    title.className = 'agent-title';
    const heading = document.createElement('h3');
    const focusButton = document.createElement('button');
    focusButton.type = 'button';
    focusButton.className = 'agent-focus';
    const baseName = String(agent.name || agent.agentId || 'Agent')
      .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
      .trim();
    focusButton.textContent = nameCounts.get(baseName) > 1
      ? `${baseName} · ${String(agent.agentId).slice(-4)}`
      : baseName;
    focusButton.setAttribute('aria-pressed', String(agent.agentId === selectedAgentId));
    focusButton.addEventListener('click', () => selectAgent(agent.agentId));
    heading.append(focusButton);
    title.append(heading);
    appendText(title, 'span', agent.status, 'status');
    card.append(title);

    const task = compactCardActivity(agent.task, 100);
    const detail = compactCardActivity(agent.detail, 180);
    appendText(card, 'p', task, 'agent-detail');
    if (detail && detail !== task) {
      appendText(card, 'p', detail, 'agent-detail');
    }

    const metadata = [
      agent.model,
      `Role: ${agent.role || 'specialist'}`,
      `Stage: ${agent.stage || 'dispatch'}`,
      `Source: ${agent.source}`,
      `ID: ${agent.agentId}`,
    ]
      .filter(Boolean)
      .join(' · ');
    appendText(card, 'p', metadata, 'agent-meta');
    list.append(card);
  }
  canvas.setAttribute(
    'aria-label',
    `Animated isometric workflow office showing ${visibleAgents.length} of ${allAgents.length} agents, with coordinator Aro as a cyan hologram on the center stand`,
  );
  office.update(visibleAgents, snapshot.flow);
  renderOfficeControls(visibleAgents);

  if (focusWasInAgentList || focusWasInOfficeControls) {
    const candidates = focusWasInAgentList
      ? list.querySelectorAll('.agent-focus')
      : officeControls.querySelectorAll('.office-agent-button');
    const matching = [...candidates].find(
      (button) => button.closest('[data-agent-id]')?.dataset.agentId === focusedAgentId,
    );
    (matching || showIdleInput).focus();
  }
}

function applySnapshot(snapshot, sequence = ++localUpdateSequence) {
  const nextOrder = advanceUpdateOrder(appliedUpdateOrder, snapshot, sequence);
  if (nextOrder === appliedUpdateOrder) return false;
  render(snapshot);
  appliedUpdateOrder = nextOrder;
  return true;
}

const office = new WorkflowOffice(canvas, {
  onSelect(agentId) {
    selectAgent(agentId, { focus: true });
  },
});

showIdleInput.addEventListener('change', () => {
  showIdle = showIdleInput.checked;
  if (latestSnapshot) render(latestSnapshot);
});

async function fetchState() {
  const response = await fetch('/api/state', { cache: 'no-store' });
  if (!response.ok) throw new Error('Unable to load monitor state.');
  return response.json();
}

const initialUpdateSequence = ++localUpdateSequence;
fetchState()
  .then((snapshot) => applySnapshot(snapshot, initialUpdateSequence))
  .catch(() => {
    emptyState.textContent = 'Unable to load monitor state.';
    emptyState.hidden = false;
  });

const events = new EventSource('/api/events');
events.addEventListener('message', (event) => {
  try {
    applySnapshot(JSON.parse(event.data));
  } catch {
    // Keep the last valid state if an update is malformed.
  }
});

