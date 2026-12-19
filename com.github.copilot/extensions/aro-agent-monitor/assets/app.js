import { WorkflowOffice, statusPresentation } from './office.js';
import {
  advanceUpdateOrder,
  EMPTY_UPDATE_ORDER,
  focusScrollBehavior,
} from './ui-state.js';

const list = document.querySelector('#agent-list');
const emptyState = document.querySelector('#empty-state');
const runningCount = document.querySelector('#running-count');
const limitation = document.querySelector('#limitation');
const updatedAt = document.querySelector('#updated-at');
const officeSummary = document.querySelector('#office-summary');
const officeControls = document.querySelector('#office-agent-controls');
const canvas = document.querySelector('#office-canvas');
const form = document.querySelector('#status-form');
const formMessage = document.querySelector('#form-message');
let selectedAgentId = '';
let localUpdateSequence = 0;
let appliedUpdateOrder = EMPTY_UPDATE_ORDER;

function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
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
    card.classList.toggle('is-selected', selected);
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
    card.querySelector('.agent-focus')?.focus({ preventScroll: true });
  }
}

function renderOfficeControls(agents) {
  officeControls.replaceChildren();
  for (const agent of agents) {
    const presentation = statusPresentation(agent.status);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'office-agent-button';
    button.dataset.status = agent.status;
    button.dataset.agentId = agent.agentId;
    button.setAttribute('aria-pressed', String(agent.agentId === selectedAgentId));
    button.setAttribute(
      'aria-label',
      `${agent.name || agent.agentId}, ${presentation.label}. ${agent.task || presentation.action}`,
    );
    const dot = document.createElement('span');
    dot.className = 'status-dot';
    dot.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span');
    copy.textContent = `${agent.name || agent.agentId} — ${presentation.label}`;
    button.append(dot, copy);
    button.addEventListener('click', () => selectAgent(agent.agentId, { focus: true }));
    officeControls.append(button);
  }
}

function render(snapshot) {
  runningCount.textContent = String(snapshot.runningCount || 0);
  limitation.textContent = snapshot.limitation || '';
  updatedAt.textContent = snapshot.updatedAt ? `Updated ${timeLabel(snapshot.updatedAt)}` : '';
  const stateCounts = snapshot.agents.reduce((counts, agent) => {
    counts[agent.status] = (counts[agent.status] || 0) + 1;
    return counts;
  }, {});
  const countLabel = Object.entries(stateCounts)
    .map(([status, count]) => `${count} ${status}`)
    .join(' · ');
  officeSummary.textContent = snapshot.agents.length
    ? `${snapshot.agents.length} agents · ${countLabel}`
    : '0 agents · office ready';
  list.replaceChildren();
  emptyState.hidden = snapshot.agents.length > 0;

  for (const agent of snapshot.agents) {
    const card = document.createElement('li');
    card.className = 'agent-card';
    card.dataset.status = agent.status;
    card.dataset.agentId = agent.agentId;
    card.classList.toggle('is-selected', agent.agentId === selectedAgentId);

    const title = document.createElement('div');
    title.className = 'agent-title';
    const heading = document.createElement('h3');
    const focusButton = document.createElement('button');
    focusButton.type = 'button';
    focusButton.className = 'agent-focus';
    focusButton.textContent = agent.name || agent.agentId;
    focusButton.setAttribute('aria-pressed', String(agent.agentId === selectedAgentId));
    focusButton.addEventListener('click', () => selectAgent(agent.agentId));
    heading.append(focusButton);
    title.append(heading);
    appendText(title, 'span', agent.status, 'status');
    card.append(title);

    appendText(card, 'p', agent.task, 'agent-detail');
    appendText(card, 'p', agent.detail, 'agent-detail');

    const metadata = [agent.model, `Source: ${agent.source}`, `ID: ${agent.agentId}`]
      .filter(Boolean)
      .join(' · ');
    appendText(card, 'p', metadata, 'agent-meta');
    list.append(card);
  }
  office.update(snapshot.agents);
  renderOfficeControls(snapshot.agents);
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

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formMessage.textContent = 'Saving…';
  const data = Object.fromEntries(new FormData(form));
  for (const key of ['task', 'model', 'detail']) {
    if (!data[key]) delete data[key];
  }

  try {
    const response = await fetch('/api/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Update failed.');
    applySnapshot(result);
    formMessage.textContent = 'Updated.';
  } catch (error) {
    formMessage.textContent = error instanceof Error ? error.message : 'Update failed.';
  }
});
