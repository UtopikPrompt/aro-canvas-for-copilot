import { normalizeAgentHierarchy } from './contract.js';
import { agentCardSummary, normalizeOfficeAgentName, WorkflowOffice } from './office.js';
import {
  advanceConnection,
  advanceUpdateOrder,
  agentElapsed,
  agentHierarchy,
  agentListViewportHeight,
  connectionNotice,
  EMPTY_UPDATE_ORDER,
  explicitAgentModel,
  focusScrollBehavior,
  focusTargetAgentId,
  formatElapsed,
  INITIAL_CONNECTION,
  isMonitorSnapshot,
  truncateCardText,
  visibleSelection,
} from './ui-state.js';

const list = document.querySelector('#agent-list');
const emptyState = document.querySelector('#empty-state');
const limitation = document.querySelector('#limitation');
const updatedAt = document.querySelector('#updated-at');
const officeSummary = document.querySelector('#office-summary');
const canvas = document.querySelector('#office-canvas');
const officePanel = document.querySelector('.office-panel');
const connectionStatus = document.querySelector('#connection-status');
const pluginVersion = document.querySelector('#plugin-version');
const openDetails = new Set();
let selectedAgentId = '';
let localUpdateSequence = 0;
let appliedUpdateOrder = EMPTY_UPDATE_ORDER;
let connection = INITIAL_CONNECTION;

function updateAgentListHeight() {
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const listTop = list.getBoundingClientRect().top;
  list.style.setProperty(
    '--agent-list-max-height',
    `${agentListViewportHeight(viewportHeight, listTop)}px`,
  );
}

function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function agentIdentityLabel(agent) {
  return normalizeOfficeAgentName(agent?.name);
}

function appendRuntimeMetadata(parent, agent, renderedAt) {
  const relation = document.createElement('span');
  relation.className = 'agent-relation';

  appendText(relation, 'span', `Model: ${explicitAgentModel(agent) || 'Unknown'}`);

  const elapsed = agentElapsed(agent, renderedAt);
  if (elapsed) {
    const elapsedLabel = document.createElement('span');
    elapsedLabel.className = 'agent-elapsed';
    elapsedLabel.textContent = `Elapsed ${formatElapsed(elapsed.milliseconds)}`;
    if (elapsed.live) elapsedLabel.dataset.elapsedSince = String(elapsed.since);
    relation.append(elapsedLabel);
  }

  const lastUpdate = timeLabel(agent.updatedAt);
  if (lastUpdate) appendText(relation, 'span', `Updated ${lastUpdate}`);

  if (relation.childElementCount) parent.append(relation);
}

function appendText(parent, tag, text, className) {
  if (!text) return;
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
}

function markSelected(card, selected) {
  card.dataset.selected = String(selected);
  card.querySelector('.agent-select').setAttribute('aria-pressed', String(selected));
}

function selectAgent(agentId, { focus = false } = {}) {
  selectedAgentId = agentId;
  office.select(agentId);
  for (const card of list.querySelectorAll('.agent-card')) {
    markSelected(card, card.dataset.agentId === agentId);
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
  const allAgents = normalizeAgentHierarchy(snapshot.agents);
  const activeElement = document.activeElement;
  const version = typeof snapshot.version === 'string' ? snapshot.version.trim() : '';
  pluginVersion.textContent = version ? `v${version}` : '';
  pluginVersion.hidden = !version;
  const focusedAgentId = list.contains(activeElement)
    ? activeElement.closest('[data-agent-id]')?.dataset.agentId
    : undefined;
  const previousAgentIds = [...list.querySelectorAll('.agent-card')].map(
    (card) => card.dataset.agentId,
  );
  const focusWasOnDetailsToggle = Boolean(
    activeElement?.matches?.('.agent-details > summary'),
  );
  const renderedAt = Date.now();
  for (const agentId of openDetails) {
    if (!allAgents.some((agent) => agent.agentId === agentId)) openDetails.delete(agentId);
  }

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
  const summary = allAgents.length
    ? `${totalLabel} · ${countLabel}`
    : '0 agents · office ready';
  // Rewriting an unchanged live region can announce it again.
  if (officeSummary.textContent !== summary) officeSummary.textContent = summary;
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
    card.dataset.status = agent.status;
    card.dataset.role = agent.role || 'specialist';
    card.dataset.agentId = agent.agentId;
    // The whole card stays clickable, but keyboard and assistive technology use
    // the name button so the Details toggle is not nested inside a control.
    card.addEventListener('click', () => selectAgent(agent.agentId));
    const header = document.createElement('div');
    header.className = 'agent-header';
    const heading = document.createElement('h3');
    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'agent-select';
    select.textContent = agentIdentityLabel(agent);
    heading.append(select);
    header.append(heading);
    appendRuntimeMetadata(header, agent, renderedAt);
    appendText(header, 'span', agent.status, 'status');
    card.append(header);

    const { task, entries } = agentCardSummary(agent);
    appendText(card, 'p', truncateCardText(task), 'agent-detail');
    const activities = document.createElement('ol');
    activities.className = 'agent-activity-list';
    for (const entry of entries.slice(-3)) {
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

    const footer = document.createElement('div');
    footer.className = 'agent-footer';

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
    footer.append(details);
    card.append(footer);
    markSelected(card, agent.agentId === selectedAgentId);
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

  if (focusedAgentId) {
    const cards = [...list.querySelectorAll('.agent-card')];
    const targetId = focusTargetAgentId(
      previousAgentIds,
      focusedAgentId,
      cards.map((card) => card.dataset.agentId),
    );
    const matching = cards.find((card) => card.dataset.agentId === targetId);
    if (matching) {
      const sameAgent = targetId === focusedAgentId;
      const toggle = sameAgent && focusWasOnDetailsToggle
        ? matching.querySelector('.agent-details > summary')
        : null;
      // Restoring focus must not undo the reader's own scrolling.
      (toggle || matching.querySelector('.agent-select')).focus({ preventScroll: sameAgent });
    }
  }
}

function refreshElapsed() {
  // Timers hold their last known values while the data is stale.
  if (connection.stale) return;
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

const agentListResizeObserver = new ResizeObserver(updateAgentListHeight);
agentListResizeObserver.observe(officePanel);
window.addEventListener('resize', updateAgentListHeight);
window.visualViewport?.addEventListener('resize', updateAgentListHeight);
updateAgentListHeight();

async function fetchState() {
  const response = await fetch('/api/state', { cache: 'no-store' });
  if (!response.ok) throw new Error('Unable to load monitor state.');
  return response.json();
}

function updateConnection(event) {
  connection = advanceConnection(connection, event);
  document.body.dataset.connection = connection.state;
  document.body.dataset.stale = String(connection.stale);
  const notice = connectionNotice(connection);
  if (connectionStatus.textContent === notice) return;
  connectionStatus.textContent = notice;
  updateAgentListHeight();
}

// Anything that is not a snapshot is ignored so the last valid one stays visible.
function receiveSnapshot(snapshot, sequence) {
  if (!isMonitorSnapshot(snapshot)) return false;
  applySnapshot(snapshot, sequence);
  updateConnection({ type: 'snapshot' });
  return true;
}

function showLoadFailure() {
  if (connection.hasSnapshot) return;
  emptyState.textContent = 'Unable to load monitor state.';
  emptyState.hidden = false;
}

const initialUpdateSequence = ++localUpdateSequence;
fetchState()
  .then((snapshot) => {
    if (!receiveSnapshot(snapshot, initialUpdateSequence)) showLoadFailure();
  })
  .catch(showLoadFailure);

const events = new EventSource('/api/events');
events.addEventListener('open', () => updateConnection({ type: 'open' }));
events.addEventListener('error', () => {
  updateConnection({ type: 'error', closed: events.readyState === EventSource.CLOSED });
});
events.addEventListener('message', (event) => {
  try {
    receiveSnapshot(JSON.parse(event.data));
  } catch {
    // Keep the last valid state if an update is malformed.
  }
});

setInterval(refreshElapsed, 1000);

