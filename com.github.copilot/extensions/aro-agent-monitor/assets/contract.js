// The agent contract shared by the Node monitor and the browser canvas. It stays
// dependency-free so both runtimes can import this one file. The action schema in
// ../extension.json must declare the same values; scripts/validate.mjs checks it.

export const AGENT_STATUSES = Object.freeze([
  'running',
  'idle',
  'completed',
  'failed',
  'cancelled',
]);

export const AGENT_ROLES = Object.freeze(['coordinator', 'judge', 'specialist']);

export const AGENT_STAGES = Object.freeze(['route', 'dispatch', 'running', 'review', 'done']);

// Order matters: the office draws one domain pad for each of the leading entries.
export const AGENT_DOMAINS = Object.freeze([
  'Code',
  'Research',
  'Architecture',
  'Infrastructure',
  'Security',
  'Business',
  'General',
  'Data',
  'AI',
  'Content',
]);

export function isTerminalAgentStatus(status) {
  return status === 'completed' || status === 'failed' || status === 'cancelled';
}

export function normalizeAgentHierarchy(agents, { subagentIds = new Set() } = {}) {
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

    const isSubagent =
      subagentIds.has(agent?.agentId)
      || agent?.role === 'specialist'
      || agent?.role === 'judge';
    return isSubagent
      ? { ...agent, parentAgentId: coordinatorId }
      : agent;
  });
}
