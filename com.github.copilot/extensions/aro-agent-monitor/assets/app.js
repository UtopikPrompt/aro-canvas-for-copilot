import { selectedAgentBubbleEntries, WorkflowOffice } from './office.js';
import {
  advanceUpdateOrder,
  EMPTY_UPDATE_ORDER,
  focusScrollBehavior,
  visibleSelection,
} from './ui-state.js';

const list = document.querySelector('#agent-list');
const emptyState = document.querySelector('#empty-state');
const limitation = document.querySelector('#limitation');
const updatedAt = document.querySelector('#updated-at');
const officeSummary = document.querySelector('#office-summary');
const canvas = document.querySelector('#office-canvas');
let selectedAgentId = '';
let localUpdateSequence = 0;
let appliedUpdateOrder = EMPTY_UPDATE_ORDER;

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
    card.setAttribute('aria-pressed', String(selected));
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

function render(snapshot) {
  const allAgents = Array.isArray(snapshot.agents) ? snapshot.agents : [];
  const activeElement = document.activeElement;
  const focusWasInAgentList = list.contains(activeElement);
  const focusedAgentId =
    activeElement?.closest?.('[data-agent-id]')?.dataset.agentId || selectedAgentId;

  selectedAgentId = visibleSelection(selectedAgentId, allAgents);
  office.select(selectedAgentId);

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
  officeSummary.textContent = allAgents.length
    ? `${totalLabel} · ${countLabel}`
    : '0 agents · office ready';
  list.replaceChildren();
  emptyState.hidden = allAgents.length > 0;
  emptyState.textContent = allAgents.length
    ? ''
    : 'Waiting for agent events or status reports.';

  const nameCounts = new Map();
  for (const agent of allAgents) {
    const name = String(agent.name || agent.agentId || 'Agent')
      .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
      .trim();
    nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
  }

  for (const agent of allAgents) {
    const item = document.createElement('li');
    const card = document.createElement('div');
    card.className = 'agent-card';
    card.tabIndex = 0;
    card.role = 'button';
    card.dataset.status = agent.status;
    card.dataset.role = agent.role || 'specialist';
    card.dataset.agentId = agent.agentId;
    card.setAttribute('aria-pressed', String(agent.agentId === selectedAgentId));
    card.addEventListener('click', () => selectAgent(agent.agentId));
    card.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectAgent(agent.agentId);
    });
    const title = document.createElement('div');
    title.className = 'agent-title';
    const heading = document.createElement('h3');
    const baseName = String(agent.name || agent.agentId || 'Agent')
      .replace(/^\s*Aro\s*[·|:—-]\s*/i, '')
      .trim();
    heading.textContent = nameCounts.get(baseName) > 1
      ? `${baseName} · ${String(agent.agentId).slice(-4)}`
      : baseName;
    title.append(heading);
    appendText(title, 'span', agent.status, 'status');
    card.append(title);

    const task = compactCardActivity(agent.task, 100);
    const detail = compactCardActivity(agent.detail, 180);
    appendText(card, 'p', task, 'agent-detail');
    if (detail && detail !== task) {
      appendText(card, 'p', detail, 'agent-detail');
    }
    const activities = document.createElement('ol');
    activities.className = 'agent-activity-list';
    for (const entry of selectedAgentBubbleEntries(agent)) {
      const row = document.createElement('li');
      row.dataset.icon = entry.icon;
      if (entry.completed) row.dataset.completed = 'true';
      const label = document.createElement('span');
      label.className = 'agent-activity-label';
      label.textContent = entry.text;
      row.append(label);
      if (entry.completed) {
        const checkmark = document.createElement('span');
        checkmark.className = 'agent-activity-checkmark';
        checkmark.textContent = '✓';
        checkmark.setAttribute('aria-label', 'Completed');
        row.append(checkmark);
      }
      activities.append(row);
    }
    if (activities.childElementCount) card.append(activities);

    const metadata = [
      agent.model,
      `Domain: ${agent.domain || 'General'}`,
      `Role: ${agent.role || 'specialist'}`,
      `Stage: ${agent.stage || 'dispatch'}`,
      `Source: ${agent.source}`,
      `ID: ${agent.agentId}`,
    ]
      .filter(Boolean)
      .join(' · ');
    appendText(card, 'p', metadata, 'agent-meta');
    item.append(card);
    list.append(item);
  }
  canvas.setAttribute(
    'aria-label',
    `Animated isometric workflow office showing ${allAgents.length} agents across ten domain work spots, including six floor logos, around the central Aro staging circle`,
  );
  office.update(allAgents, snapshot.flow, snapshot.sessionState);

  if (focusWasInAgentList) {
    const candidates = list.querySelectorAll('.agent-card');
    const matching = [...candidates].find(
      (button) => button.closest('[data-agent-id]')?.dataset.agentId === focusedAgentId,
    );
    if (matching) matching.focus();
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

