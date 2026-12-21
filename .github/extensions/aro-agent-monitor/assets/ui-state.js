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

export function visibleSelection(selectedAgentId, visibleAgents) {
  return visibleAgents.some((agent) => agent.agentId === selectedAgentId)
    ? selectedAgentId
    : '';
}
