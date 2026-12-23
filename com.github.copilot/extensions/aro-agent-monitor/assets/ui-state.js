export const EMPTY_UPDATE_ORDER = Object.freeze({
  updatedAt: Number.NEGATIVE_INFINITY,
  sequence: -1,
});

export function advanceUpdateOrder(current, snapshot, sequence) {
  const parsedUpdatedAt = Date.parse(snapshot?.updatedAt);
  const updatedAt = Number.isNaN(parsedUpdatedAt)
    ? Number.NEGATIVE_INFINITY
    : parsedUpdatedAt;
  if (
    updatedAt < current.updatedAt ||
    (updatedAt === current.updatedAt && sequence <= current.sequence)
  ) {
    return current;
  }
  return { updatedAt, sequence };
}

export function focusScrollBehavior(prefersReducedMotion) {
  return prefersReducedMotion ? 'auto' : 'smooth';
}

export function agentListViewportHeight(viewportHeight, listTop, bottomInset = 16) {
  return Math.max(0, Math.floor(viewportHeight - listTop - bottomInset));
}

export function visibleSelection(selectedAgentId, visibleAgents) {
  return visibleAgents.some((agent) => agent.agentId === selectedAgentId)
    ? selectedAgentId
    : '';
}

export function normalizeAgentHierarchy(agents) {
  const records = Array.isArray(agents) ? agents : [];
  const coordinator = records.find((agent) =>
    typeof agent?.agentId === 'string'
    && agent.agentId.trim().toLowerCase() === 'aro');
  const coordinatorId = coordinator?.agentId;
  if (!coordinatorId) return records;

  return records.map((agent) => {
    if (agent === coordinator || agent?.agentId === coordinatorId) {
      const normalized = { ...agent, role: 'coordinator' };
      delete normalized.parentAgentId;
      return normalized;
    }

    return agent?.role === 'specialist' || agent?.role === 'judge'
      ? { ...agent, parentAgentId: coordinatorId }
      : agent;
  });
}

export function agentHierarchy(agents) {
  const nodes = normalizeAgentHierarchy(agents).map((agent) => ({
    agent,
    children: [],
    level: 0,
    orphan: false,
    parent: null,
    unlinked: false,
  }));
  const nodesById = new Map();
  for (const node of nodes) {
    const agentId = typeof node.agent?.agentId === 'string' ? node.agent.agentId : '';
    if (agentId && !nodesById.has(agentId)) nodesById.set(agentId, node);
  }

  const roots = [];
  const orphanRoots = [];
  for (const node of nodes) {
    const parentAgentId =
      typeof node.agent?.parentAgentId === 'string' ? node.agent.parentAgentId.trim() : '';
    if (!parentAgentId) {
      roots.push(node);
      continue;
    }
    const parent = nodesById.get(parentAgentId);
    if (parent && parent !== node) {
      node.parent = parent;
      parent.children.push(node);
    } else {
      node.orphan = true;
      orphanRoots.push(node);
    }
  }

  const assigned = new Set();
  function assign(node, level, unlinked) {
    if (assigned.has(node)) return false;
    assigned.add(node);
    node.level = level;
    node.unlinked = unlinked;
    const children = [];
    for (const child of node.children) {
      if (assign(child, level + 1, unlinked)) children.push(child);
    }
    node.children = children;
    return true;
  }

  const linkedRoots = roots.filter((root) => assign(root, 0, false));
  const unlinkedRoots = [];
  for (const node of [...orphanRoots, ...nodes]) {
    if (assign(node, 1, true)) {
      if (!node.orphan) node.orphan = true;
      unlinkedRoots.push(node);
    }
  }
  return { roots: linkedRoots, unlinked: unlinkedRoots };
}

export function explicitAgentModel(agent) {
  const model = agent?.model;
  return typeof model === 'string' && model.trim() ? model.trim() : '';
}

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);

export function formatElapsed(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor((Number(milliseconds) || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes) return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  return `${seconds}s`;
}

// Running agents report a live elapsed time from their start; finished agents
// report their fixed duration; idle or unstarted agents have no meaningful one.
export function agentElapsed(agent, now = Date.now()) {
  const startedAt = Date.parse(agent?.startedAt);
  if (Number.isNaN(startedAt)) return null;
  if (agent.status === 'running') {
    return { live: true, since: startedAt, milliseconds: Math.max(0, now - startedAt) };
  }
  if (!TERMINAL_STATUSES.has(agent.status)) return null;
  const endedAt = Date.parse(agent.completedAt || agent.updatedAt);
  if (Number.isNaN(endedAt)) return null;
  return { live: false, since: startedAt, milliseconds: Math.max(0, endedAt - startedAt) };
}
