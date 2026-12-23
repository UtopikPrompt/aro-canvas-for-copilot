import { agentCardSummary, normalizeOfficeAgentName, WorkflowOffice } from './office.js';
import {
  advanceUpdateOrder,
  agentElapsed,
  agentHierarchy,
  EMPTY_UPDATE_ORDER,
  explicitAgentModel,
  focusScrollBehavior,
  formatElapsed,
  normalizeAgentHierarchy,
  visibleSelection,
} from './ui-state.js';

const list = document.querySelector('#agent-list');
const emptyState = document.querySelector('#empty-state');
const limitation = document.querySelector('#limitation');
const updatedAt = document.querySelector('#updated-at');
const officeSummary = document.querySelector('#office-summary');
const canvas = document.querySelector('#office-canvas');
const openDetails = new Set();
const safetyProjection = document.querySelector('#operational-safety');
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

function agentIdentityLabel(agent) {
  return normalizeOfficeAgentName(agent?.name);
}

function agentRelationLabel(node) {
  const childCount = node.children.length;
  const childLabel = `${childCount} ${childCount === 1 ? 'child' : 'children'}`;
  if (node.parent) {
    const relation = `Child of ${agentIdentityLabel(node.parent.agent)}`;
    return childCount ? `${relation} · ${childLabel}` : relation;
  }
  if (node.orphan) {
    return childCount ? `Unlinked child · ${childLabel}` : 'Unlinked child';
  }
  return childCount ? `Parent · ${childLabel}` : 'Root';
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
  const allAgents = normalizeAgentHierarchy(snapshot.agents);
  const activeElement = document.activeElement;
  const focusWasInAgentList = list.contains(activeElement);
  const focusedAgentId =
    activeElement?.closest?.('[data-agent-id]')?.dataset.agentId || selectedAgentId;
  const focusWasOnDetailsToggle = Boolean(
    activeElement?.matches?.('.agent-details > summary'),
  );
  const renderedAt = Date.now();
  for (const agentId of openDetails) {
    if (!allAgents.some((agent) => agent.agentId === agentId)) openDetails.delete(agentId);
  }

  selectedAgentId = visibleSelection(selectedAgentId, allAgents);
  office.select(selectedAgentId);
  renderOperationalSafety(snapshot.operationalSafety);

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

  function appendAgentNode(parent, node) {
    const { agent } = node;
    const item = document.createElement('li');
    item.className = `agent-tree-node agent-tree-${
      node.level > 0 ? 'child' : 'root'
    }`;
    item.dataset.treeLevel = String(node.level);
    if (node.parent?.agent?.agentId) {
      item.dataset.parentAgentId = node.parent.agent.agentId;
    }
    if (node.children.length) item.classList.add('agent-tree-parent');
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
      if (event.target !== card) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectAgent(agent.agentId);
    });
    const title = document.createElement('div');
    title.className = 'agent-title';
    const heading = document.createElement('h3');
    heading.textContent = agentIdentityLabel(agent);
    title.append(heading);
    appendText(title, 'span', agent.status, 'status');
    card.append(title);
    appendText(card, 'p', agentRelationLabel(node), 'agent-relation');

    const { task, detail, entries } = agentCardSummary(agent);
    appendText(card, 'p', compactCardActivity(task, 100), 'agent-detail');
    appendText(card, 'p', compactCardActivity(detail, 180), 'agent-detail');
    const activities = document.createElement('ol');
    activities.className = 'agent-activity-list';
    for (const entry of entries) {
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

    const meta = document.createElement('p');
    meta.className = 'agent-meta';
    const model = explicitAgentModel(agent);
    if (model) appendText(meta, 'span', `Model: ${model}`);
    const elapsed = agentElapsed(agent, renderedAt);
    if (elapsed) {
      const elapsedLabel = document.createElement('span');
      elapsedLabel.className = 'agent-elapsed';
      elapsedLabel.setAttribute('aria-live', 'off');
      elapsedLabel.textContent = `Elapsed ${formatElapsed(elapsed.milliseconds)}`;
      if (elapsed.live) elapsedLabel.dataset.elapsedSince = String(elapsed.since);
      meta.append(elapsedLabel);
    }
    const lastUpdate = timeLabel(agent.updatedAt);
    if (lastUpdate) appendText(meta, 'span', `Updated ${lastUpdate}`);
    card.append(meta);

    const details = document.createElement('details');
    details.className = 'agent-details';
    details.open = openDetails.has(agent.agentId);
    details.addEventListener('toggle', () => {
      if (details.open) openDetails.add(agent.agentId);
      else openDetails.delete(agent.agentId);
    });
    appendText(details, 'summary', 'Details');
    const diagnostics = document.createElement('dl');
    diagnostics.className = 'agent-diagnostics';
    for (const [label, value] of [
      ['Domain', agent.domain || 'General'],
      ['Role', agent.role || 'specialist'],
      ['Stage', agent.stage || 'dispatch'],
      ['Source', agent.source],
      ['ID', agent.agentId],
    ]) {
      if (!value) continue;
      appendText(diagnostics, 'dt', label);
      appendText(diagnostics, 'dd', value);
    }
    details.append(diagnostics);
    card.append(details);
    item.append(card);
    if (node.children.length) {
      const children = document.createElement('ul');
      children.className = 'agent-children';
      children.setAttribute('aria-label', `Child agents for ${agentIdentityLabel(agent)}`);
      for (const child of node.children) appendAgentNode(children, child);
      item.append(children);
    }
    parent.append(item);
  }

  const hierarchy = agentHierarchy(allAgents);
  for (const root of hierarchy.roots) appendAgentNode(list, root);
  if (hierarchy.unlinked.length) {
    const unlinkedItem = document.createElement('li');
    unlinkedItem.className = 'agent-tree-node agent-tree-root agent-tree-unlinked-root';
    unlinkedItem.dataset.treeLevel = '0';
    const heading = document.createElement('h3');
    heading.id = 'unlinked-agents-heading';
    heading.className = 'agent-tree-root-label';
    heading.textContent = 'Unlinked agents';
    unlinkedItem.append(heading);
    const children = document.createElement('ul');
    children.className = 'agent-children';
    children.setAttribute('aria-labelledby', heading.id);
    for (const node of hierarchy.unlinked) appendAgentNode(children, node);
    unlinkedItem.append(children);
    list.append(unlinkedItem);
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
    if (matching) {
      const toggle = focusWasOnDetailsToggle
        ? matching.querySelector('.agent-details > summary')
        : null;
      (toggle || matching).focus();
    }
  }
}

function refreshElapsed() {
  const now = Date.now();
  for (const element of list.querySelectorAll('[data-elapsed-since]')) {
    element.textContent = `Elapsed ${formatElapsed(now - Number(element.dataset.elapsedSince))}`;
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

setInterval(refreshElapsed, 1000);

