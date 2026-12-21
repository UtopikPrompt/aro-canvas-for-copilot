import { createReadStream, watch } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const assetRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets');
const allowedStatuses = new Set(['running', 'idle', 'completed', 'failed', 'cancelled']);
const allowedRoles = new Set(['coordinator', 'judge', 'specialist']);
const allowedStages = new Set(['route', 'dispatch', 'running', 'review', 'done']);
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
const allowedDomains = new Set(AGENT_DOMAINS);
const stageRanks = new Map([...allowedStages].map((stage, index) => [stage, index]));
const limitation =
  'Aro is shown as the local coordinator. This host exposes no authoritative live-agent registry for older or cross-session agents; live Specialist and Judge events are labelled separately from the moment the monitor opens.';

function cleanString(value, field, maxLength, { required = false } = {}) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} must be a string.`);
  }
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (required && !cleaned) throw new ValidationError(`${field} is required.`);
  if (cleaned.length > maxLength) {
    throw new ValidationError(`${field} must be at most ${maxLength} characters.`);
  }
  return cleaned;
}

export class ValidationError extends Error {}

export const TERMINAL_RETENTION_MS = 30_000;
export const ACTIVITY_HISTORY_LIMIT = 12;

export function isTerminalAgentStatus(status) {
  return status === 'completed' || status === 'failed' || status === 'cancelled';
}

export function terminalAgentExpired(agent, now = Date.now()) {
  if (!agent || !isTerminalAgentStatus(agent.status)) return false;
  const completedAt = Date.parse(agent.completedAt || agent.updatedAt || '');
  return Number.isFinite(completedAt)
    && now - completedAt >= TERMINAL_RETENTION_MS;
}

function isCoordinatorIdentity({ agentId, name } = {}) {
  const normalizedId = typeof agentId === 'string' ? agentId.trim().toLowerCase() : '';
  const normalizedName = normalizeAgentName(name, '').toLowerCase();
  return (
    /^(?:aro|(?:local[\s._:-]+)?coordinator|aro[\s._:-]+coordinator)$/.test(normalizedId)
    || /^(?:aro|(?:local[\s._:-]+)?coordinator|aro[\s._:-]+coordinator)$/.test(normalizedName)
  );
}

export function inferAgentRole({ agentId, name } = {}) {
  if (isCoordinatorIdentity({ agentId, name })) {
    return 'coordinator';
  }
  const identity = `${agentId || ''} ${normalizeAgentName(name, '')}`.trim().toLowerCase();
  if (
    /quality[\s._:-]*judge/.test(identity) ||
    /(?:^|[\s._:-])(?:judge|preflight)(?:$|[\s._:-])/.test(identity) ||
    /final[\s._:-]*review/.test(identity)
  ) {
    return 'judge';
  }
  return 'specialist';
}

export function normalizeAgentName(value, fallback = 'Agent') {
  if (typeof value !== 'string') return fallback;
  return value
    .replace(/^\s*(?:Aro)\s*[·|:—-]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120) || fallback;
}

export function deriveAgentStage(status) {
  if (status === 'running') return 'running';
  if (status === 'completed') return 'done';
  if (status === 'failed' || status === 'cancelled') return 'review';
  return 'dispatch';
}

export function inferAgentDomain({
  agentId,
  name,
  task,
  detail,
  domain,
} = {}) {
  if (allowedDomains.has(domain)) return domain;
  const identity = `${agentId || ''} ${name || ''} ${task || ''} ${detail || ''}`.toLowerCase();
  const matchers = [
    ['Infrastructure', /\b(?:infra(?:structure)?|devops|platform|deploy|cloud|kubernetes|k8s)\b/],
    ['Architecture', /\b(?:architecture|architect|design system|system design)\b/],
    ['Security', /\b(?:security|secure|audit|vulnerability|threat)\b/],
    ['Research', /\b(?:research|investigate|discovery|benchmark|compare)\b/],
    ['Business', /\b(?:business|product|market|finance|pricing|strategy)\b/],
    ['Content', /\b(?:content|copy|writing|documentation|docs)\b/],
    ['Data', /\b(?:data|database|analytics|metrics|sql)\b/],
    ['Code', /\b(?:code|coding|implement\w*|refactor\w*|typescript|javascript|frontend|backend)\b/],
    ['AI', /\b(?:\bai\b|machine learning|ml|model|prompt|llm)\b/],
  ];
  return matchers.find(([, matcher]) => matcher.test(identity))?.[0] ?? 'General';
}

export function activityTextFromEvent(event, fallback = 'Working') {
  const data = event?.data ?? {};
  const candidates = [
    data.detail,
    data.description,
    data.task,
    data.message,
    typeof data.content === 'string' ? data.content : undefined,
    typeof data.result === 'string' ? data.result : undefined,
    typeof data.error === 'string' ? data.error : undefined,
    typeof data.output === 'string' ? data.output : undefined,
    data.toolName,
    data.tool,
    data.name,
    event?.detail,
    event?.task,
  ];
  const text = candidates.find((value) => typeof value === 'string' && value.trim());
  return redactSensitiveActivity(text ? text.trim().slice(0, 500) : fallback);
}

function redactSensitiveActivity(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(
      /\b((?:access[_-]?token|api[_-]?key|authorization|client[_-]?secret|password|secret|token))\b(\s*(?:=|:)\s*|\s+)(?!\[(?:redacted)\])["']?[^\s"',;]+["']?/gi,
      '$1$2[redacted]',
    )
    .replace(/\b(bearer\s+)[^\s,;]+/gi, '$1[redacted]')
    .replace(/\b((?:--token|--password|--with-token)(?:=|\s+))\S+/gi, '$1[redacted]')
    .replace(/(https?:\/\/[^/\s:@]+:)[^@\s/]+@/gi, '$1[redacted]@')
    .trim();
}

function cleanActivityString(value, field, maxLength) {
  const cleaned = cleanString(value, field, maxLength);
  return cleaned === undefined ? undefined : redactSensitiveActivity(cleaned);
}

function appendActivityHistory(existing, activity) {
  const text = typeof activity === 'string' ? activity : activity?.text;
  const completed = typeof activity === 'object' && activity?.completed === true;
  const cleanedText = redactSensitiveActivity(String(text || '')).slice(0, 500);
  const cleaned = completed
    ? cleanedText.replace(/^(?:finished|completed)\s*:?\s*/i, '').trim()
    : cleanedText;
  if (!cleaned) return existing || [];
  const history = Array.isArray(existing) ? [...existing] : [];
  const kind = typeof activity === 'object' && typeof activity?.kind === 'string'
    ? activity.kind
    : 'activity';
  if (completed) {
    const matchingIndex = history.findLastIndex(
      (entry, index) =>
        index >= 0
        && !entry?.completed
        && entry?.kind !== 'error'
        && (entry?.kind === kind || kind === 'complete'),
    );
    const previousIndex = matchingIndex >= 0
      ? matchingIndex
      : history.findLastIndex((entry) => !entry?.completed && entry?.kind !== 'error');
    if (previousIndex >= 0) {
      history[previousIndex] = Object.freeze({
        ...history[previousIndex],
        completed: true,
      });
      return history.slice(-ACTIVITY_HISTORY_LIMIT);
    }
  }
  history.push({
    kind,
    text: cleaned,
    ...(completed ? { completed: true } : {}),
  });
  return history.slice(-ACTIVITY_HISTORY_LIMIT);
}

function compactActionTarget(value) {
  if (typeof value !== 'string') return '';
  const firstLine = value.split(/\r?\n/, 1)[0]?.trim();
  const normalized = firstLine.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  return segments.length > 3
    ? segments.slice(-3).join('/')
    : normalized;
}

function eventActionInput(event) {
  const data = event?.data ?? {};
  for (const value of [
    data.title,
    data.label,
    data.description,
    data.summary,
    data.arguments,
    data.argumentsJson,
    data.input,
    data.path,
    data.file,
  ]) {
    if (typeof value === 'string' && value.trim()) return value;
    if (value && typeof value === 'object') {
      return JSON.stringify(value);
    }
  }
  return '';
}

function eventActionArguments(event) {
  const raw = event?.data?.arguments ?? event?.data?.argumentsJson ?? event?.data?.input;
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function lineRangeFromArguments(input) {
  const start =
    input.lineStart
    ?? input.startLine
    ?? input.start
    ?? input.view_range?.[0];
  const end =
    input.lineEnd
    ?? input.endLine
    ?? input.end
    ?? input.view_range?.[1];
  if (start === undefined && end === undefined) {
    if (input.range === undefined || input.range === null) return '';
    return String(input.range);
  }
  if (start === undefined) return `1 to ${end}`;
  if (end === undefined || end === -1) return `${start} to end`;
  return `${start} to ${end}`;
}

export function activityKindFromEvent(event, kind = 'tool-start') {
  if (kind === 'agent-start') return 'agent';
  if (kind === 'agent-complete') return 'complete';
  if (kind === 'agent-failed') return 'error';
  const data = event?.data ?? {};
  if (data.success === false || kind === 'assistant-error') return 'error';
  const toolName = String(data.toolName || data.tool || data.name || '').toLowerCase();
  if (toolName.includes('search') || /(?:^|[._-])(rg)(?:$|[._-])/.test(toolName)) return 'search';
  if (toolName.includes('read') || toolName.includes('view') || toolName.includes('screenshot')) {
    return 'read';
  }
  if (toolName.includes('edit') || toolName.includes('write') || toolName.includes('patch')) {
    return 'edit';
  }
  if (toolName.includes('task') || toolName.includes('agent') || toolName.includes('dispatch')) {
    return 'agent';
  }
  if (
    toolName.includes('powershell')
    || toolName.includes('terminal')
    || toolName.includes('run')
    || toolName.includes('command')
  ) return 'terminal';
  return kind === 'tool-complete' ? 'complete' : 'activity';
}

export function actionSummaryFromEvent(event, kind = 'tool-start') {
  const data = event?.data ?? {};
  const pertinentText = activityTextFromEvent(event, '');
  const hasSpecificActivity = Boolean(
    pertinentText
    && pertinentText !== String(data.toolName || data.tool || data.name || '').trim(),
  );
  const rawToolName =
    data.toolName
    || data.tool
    || data.name
    || event?.toolStartName
    || event?.toolName
    || '';
  const toolName = String(rawToolName).replace(/^[^.]+\./, '');
  const rawInput = eventActionInput(event);
  const input = eventActionArguments(event);
  let target = '';

  try {
    if (rawInput.startsWith('{') || rawInput.startsWith('[')) {
      const parsed = JSON.parse(rawInput);
      target =
        parsed.pattern
        || parsed.path
        || parsed.file
        || parsed.filePath
        || parsed.command
        || parsed.skill
        || parsed.skillName
        || parsed.agent_type
        || parsed.description
        || parsed.name
        || '';
    } else {
      target = rawInput;
    }
  } catch {
    target = rawInput;
  }
  target = String(target).trim();

  const toolKey = toolName.toLowerCase();
  let action = '';
  if (toolKey.includes('troubleshoot')) {
    action = 'Troubleshooting log inspection';
  } else if (toolKey.includes('upload')) {
    action = target ? `Uploading ${target}` : 'Uploading files';
  } else if (toolKey === 'skill' || toolKey.includes('skill')) {
    action = target ? `Read skill ${target}` : 'Read skill';
  } else if (toolKey.includes('apply_patch') || toolKey.includes('edit') || toolKey.includes('write')) {
    action = target ? `Edit ${compactActionTarget(target)}` : 'Edit files';
  } else if (toolKey.includes('view') || toolKey.includes('read') || toolKey.includes('screenshot')) {
    const path = String(input.path || input.file || input.filePath || target).trim();
    const range = lineRangeFromArguments(input);
    action = path
      ? `Read ${path}${range ? `, lines ${range}` : ''}`
      : 'Read file';
  } else if (toolKey.includes('rg') || toolKey.includes('search')) {
    const query = String(input.pattern || input.query || target).trim();
    action = query ? `Search for ${query}` : 'Search code';
  } else if (toolKey.includes('task') || toolKey.includes('agent')) {
    action = target ? `Dispatching ${target}` : 'Dispatching agent';
  } else if (toolKey.includes('skill')) {
    action = target ? `Loading ${target}` : 'Loading skill';
  } else if (toolKey.includes('powershell') || toolKey.includes('run') || toolKey.includes('task')) {
    action = target ? `Running ${target}` : 'Running command';
  } else if (toolKey.includes('openbrowser') || toolKey.includes('browser') || toolKey.includes('playwright')) {
    action = 'Using browser';
  } else {
    const title = data.title || data.label || data.summary || target;
    action = typeof title === 'string' && title.trim()
      ? title.trim().slice(0, 80)
      : toolName
        ? `Using ${toolName}`
        : 'Working';
  }

  if (kind === 'tool-complete' && hasSpecificActivity) {
    return redactSensitiveActivity(
      data.success === false ? `Failed: ${pertinentText}` : `Finished: ${pertinentText}`,
    );
  }
  if (hasSpecificActivity && kind !== 'tool-complete') {
    return redactSensitiveActivity(pertinentText);
  }
  if (kind === 'tool-complete') {
    return redactSensitiveActivity(
      data.success === false ? `Failed: ${action}` : `Finished: ${action}`,
    );
  }
  return redactSensitiveActivity(action);
}

export function validateStatusInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Input must be an object.');
  }

  const knownKeys = new Set([
    'agentId',
    'name',
    'status',
    'task',
    'model',
    'detail',
    'role',
    'stage',
    'domain',
  ]);
  for (const key of Object.keys(input)) {
    if (!knownKeys.has(key)) throw new ValidationError(`Unknown field: ${key}.`);
  }

  const agentId = cleanString(input.agentId, 'agentId', 128, { required: true });
  if (!/^[A-Za-z0-9._:-]+$/.test(agentId)) {
    throw new ValidationError('agentId contains unsupported characters.');
  }
  if (!allowedStatuses.has(input.status)) {
    throw new ValidationError('status must be running, idle, completed, failed, or cancelled.');
  }
  if (input.role !== undefined && !allowedRoles.has(input.role)) {
    throw new ValidationError('role must be coordinator, judge, or specialist.');
  }
  if (input.stage !== undefined && !allowedStages.has(input.stage)) {
    throw new ValidationError('stage must be route, dispatch, running, review, or done.');
  }
  if (input.domain !== undefined && !allowedDomains.has(input.domain)) {
    throw new ValidationError(`domain must be one of: ${AGENT_DOMAINS.join(', ')}.`);
  }

  return {
    agentId,
    name: cleanString(input.name, 'name', 120, { required: true }),
    status: input.status,
    task: cleanActivityString(input.task, 'task', 500),
    model: cleanString(input.model, 'model', 160),
    detail: cleanActivityString(input.detail, 'detail', 500),
    role: input.role ?? inferAgentRole(input),
    stage: input.stage ?? deriveAgentStage(input.status),
    domain: input.domain ?? inferAgentDomain(input),
  };
}

export class AgentMonitor {
  constructor() {
    this.agents = new Map();
    this.listeners = new Set();
    this.updatedAt = new Date().toISOString();
    this.unsubscribeSession = undefined;
    this.activeSubagentId = undefined;
    this.terminalTimers = new Map();
  }

  seedCoordinator() {
    const now = new Date().toISOString();
    this.#setAgent({
      agentId: 'aro',
      name: 'Aro',
      status: 'idle',
      role: 'coordinator',
      stage: 'dispatch',
      task: 'Coordinate agent workflow',
      detail: 'Local coordinator',
      source: 'local-coordinator',
      startedAt: now,
    });
  }

  attachSession(session) {
    if (this.unsubscribeSession) return;
    const subscriptions = [];
    const unsubscribeSession = () => {
      for (const unsubscribe of subscriptions) {
        if (typeof unsubscribe === 'function') unsubscribe();
      }
      subscriptions.length = 0;
    };
    this.unsubscribeSession = unsubscribeSession;
    const subscribe = (type, handler) => {
      if (typeof session?.on !== 'function') return;
      subscriptions.push(session.on(type, handler));
    };

    try {
      subscribe('subagent.started', (event) => {
        const data = event?.data ?? {};
        const agentId = event?.agentId ?? data.toolCallId;
        if (!agentId) return;
        const name = normalizeAgentName(
          data.agentDisplayName || data.agentName || 'Agent',
        );
        this.activeSubagentId = agentId;
        const action = name === 'Aro'
          ? 'Starting coordination'
          :           `Dispatching ${name}`;
        const activity = redactSensitiveActivity(data.agentDescription || action);
        this.#setAgent({
          agentId,
          name,
          status: 'running',
          role: inferAgentRole({
            agentId,
            name: data.agentDisplayName || data.agentName || 'Agent',
          }),
          domain: inferAgentDomain({
            ...data,
            agentId,
            name: data.agentDisplayName || data.agentName || 'Agent',
            task: data.agentDescription || activity,
          }),
          stage: 'running',
          task: action,
          model: data.model,
          detail: activity,
          activityHistory: appendActivityHistory(undefined, {
            kind: 'agent',
            text: activity,
          }),
          source: 'session-event',
          startedAt: event.timestamp || new Date().toISOString(),
        });
      });

      for (const [type, status] of [
        ['subagent.completed', 'completed'],
        ['subagent.failed', 'failed'],
      ]) {
        subscribe(type, (event) => {
          const data = event?.data ?? {};
          const agentId = event?.agentId ?? data.toolCallId;
          if (!agentId) return;
          const existing = this.agents.get(agentId);
          const nextStatus = data.cancelled ? 'cancelled' : status;
          if (this.activeSubagentId === agentId) this.activeSubagentId = undefined;
          const name = normalizeAgentName(
            data.agentDisplayName
            || data.agentName
            || existing?.name
            || 'Agent',
          );
          this.#setAgent({
            ...existing,
            agentId,
            name,
            status: nextStatus,
            role:
              existing?.role ||
              inferAgentRole({
                agentId,
                name: data.agentDisplayName || data.agentName || existing?.name || 'Agent',
              }),
            stage: deriveAgentStage(nextStatus),
            model: data.model || existing?.model,
            task:
              nextStatus === 'completed'
                ? existing?.task || `Finished ${existing?.name || 'agent'}`
                : `Stopped ${existing?.name || 'agent'}`,
            detail:
              data.error
                ? redactSensitiveActivity(data.error)
                : existing?.detail || (data.durationMs !== undefined
                  ? `Completed in ${data.durationMs} ms`
                  : undefined),
            activityHistory: appendActivityHistory(
              existing?.activityHistory,
              {
                completed: nextStatus === 'completed',
                kind: nextStatus === 'completed' ? 'agent' : 'error',
                text: data.error
                  ? `Failed: ${data.error}`
                  : nextStatus === 'completed'
                    ? `Completed ${existing?.name || 'agent'}`
                    : `Stopped ${existing?.name || 'agent'}`,
              },
            ),
            source: 'session-event',
            completedAt: event.timestamp || new Date().toISOString(),
          });
        });
      }

      const updateActivity = (event, kind) => {
        const data = event?.data ?? {};
        const explicitAgentId =
          event?.agentId
          ?? data.agentId
          ?? data.subagentId;
        const explicitName =
          data.agentDisplayName
          || data.agentName
          || event?.agentDisplayName
          || event?.agentName;
        const agentId =
          (explicitAgentId && this.agents.has(explicitAgentId))
            ? explicitAgentId
            : (this.activeSubagentId
              || (inferAgentRole({
                agentId: explicitAgentId,
                name: explicitName,
              }) === 'coordinator' ? 'aro' : undefined));
        if (!agentId) return;
        const existing = this.agents.get(agentId);
        const name = normalizeAgentName(
          data.agentDisplayName
          || data.agentName
          || existing?.name
          || (agentId === 'aro' ? 'Aro' : 'Agent'),
        );
        const activity = actionSummaryFromEvent(event, kind);
        const resultText =
          data.durationMs !== undefined
            ? ` · ${data.durationMs} ms`
            : '';
        const detailText =
          kind === 'assistant'
            ? activity
            : `${activity}${resultText}`;
        const completed = kind === 'tool-complete' && data.success !== false;
        this.#setAgent({
          ...existing,
          agentId,
          name,
          status: existing?.status === 'completed' || existing?.status === 'failed'
            ? existing.status
            : 'running',
          role:
            existing?.role
            ?? (agentId === 'aro' ? 'coordinator' : inferAgentRole({ agentId, name })),
          stage: existing?.stage === 'done' ? 'done' : 'running',
          task: completed ? existing?.task || activity : activity,
          detail: completed ? existing?.detail || detailText : detailText,
          activityHistory: appendActivityHistory(existing?.activityHistory, {
            completed,
            kind: activityKindFromEvent(event, kind),
            text: detailText,
          }),
          model: data.model || existing?.model,
          source: existing?.source || 'session-event',
          startedAt: existing?.startedAt || event?.timestamp || new Date().toISOString(),
          completedAt:
            existing?.status === 'completed' || existing?.status === 'failed'
              ? existing.completedAt
              : undefined,
        });
      };

      subscribe('tool.execution_start', (event) => updateActivity(event, 'tool-start'));
      subscribe('tool.execution_complete', (event) => updateActivity(event, 'tool-complete'));
    } catch (error) {
      unsubscribeSession();
      this.unsubscribeSession = undefined;
      throw error;
    }
  }

  report(input) {
    const value = validateStatusInput(input);
    const existing = this.agents.get(value.agentId);
    const now = new Date().toISOString();
    const record = {
      ...existing,
      ...Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)),
      source: 'reported',
      updatedAt: now,
    };
    if (value.status === 'running' && !record.startedAt) record.startedAt = now;
    if (['completed', 'failed', 'cancelled'].includes(value.status)) record.completedAt = now;
    this.#setAgent(record, { explicitStage: input.stage !== undefined });
    return this.snapshot();
  }

  snapshot() {
    const now = Date.now();
    for (const [agentId, agent] of this.agents) {
      if (terminalAgentExpired(agent, now)) this.agents.delete(agentId);
    }
    const rank = (status) => (status === 'running' ? 0 : status === 'idle' ? 1 : 2);
    const agents = [...this.agents.values()].sort(
      (left, right) =>
        rank(left.status) - rank(right.status) ||
        (right.updatedAt || '').localeCompare(left.updatedAt || ''),
    );
    const flow = {
      route: 0,
      dispatch: 0,
      running: 0,
      review: 0,
      done: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const agent of agents) {
      const stage = allowedStages.has(agent.stage) ? agent.stage : deriveAgentStage(agent.status);
      flow[stage] += 1;
      if (agent.status === 'failed') flow.failed += 1;
      if (agent.status === 'cancelled') flow.cancelled += 1;
    }
    return {
      limitation,
      updatedAt: this.updatedAt,
      runningCount: agents.filter((agent) => agent.status === 'running').length,
      agents,
      flow,
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  reset() {
    for (const timer of this.terminalTimers.values()) clearTimeout(timer);
    this.terminalTimers.clear();
    this.agents.clear();
    this.activeSubagentId = undefined;
    this.updatedAt = new Date().toISOString();
    this.#notify();
  }

  close() {
    this.unsubscribeSession?.();
    this.unsubscribeSession = undefined;
    for (const timer of this.terminalTimers.values()) clearTimeout(timer);
    this.terminalTimers.clear();
    this.listeners.clear();
  }

  #setAgent(record, { explicitStage = record.source !== 'session-event' } = {}) {
    const previousUpdate = Date.parse(this.updatedAt);
    const now = new Date(Math.max(Date.now(), previousUpdate || 0)).toISOString();
    const existing = this.agents.get(record.agentId);
    const role =
      record.role ??
      existing?.role ??
      inferAgentRole({ agentId: record.agentId, name: record.name });
    const domain =
      record.domain ??
      existing?.domain ??
      inferAgentDomain({
        agentId: record.agentId,
        name: record.name,
        task: record.task,
        detail: record.detail,
      });
    const requestedStage = record.stage ?? deriveAgentStage(record.status);
    const stageRegresses =
      !explicitStage &&
      existing?.stage &&
      (stageRanks.get(existing.stage) ?? -1) > (stageRanks.get(requestedStage) ?? -1);
    const stage = stageRegresses ? existing.stage : requestedStage;
    const status = stageRegresses ? existing.status : record.status;
    const laterTimestamp = (previous, nextValue) => {
      if (!previous || !nextValue) return nextValue || previous;
      const previousTime = Date.parse(previous);
      const nextTime = Date.parse(nextValue);
      if (Number.isNaN(previousTime)) return nextValue;
      if (Number.isNaN(nextTime)) return previous;
      return previousTime > nextTime ? previous : nextValue;
    };
    const next = {
      ...record,
      role,
      domain,
      status,
      stage,
      startedAt: laterTimestamp(existing?.startedAt, record.startedAt),
      completedAt: laterTimestamp(existing?.completedAt, record.completedAt),
      updatedAt: now,
    };
    this.agents.set(next.agentId, next);
    if (isTerminalAgentStatus(next.status)) {
      this.#scheduleTerminalRemoval(next);
    } else if (this.terminalTimers.has(next.agentId)) {
      clearTimeout(this.terminalTimers.get(next.agentId));
      this.terminalTimers.delete(next.agentId);
    }
    this.updatedAt = now;
    this.#notify();
  }

  #scheduleTerminalRemoval(agent) {
    const existingTimer = this.terminalTimers.get(agent.agentId);
    if (existingTimer) clearTimeout(existingTimer);

    const completedAt = Date.parse(agent.completedAt || agent.updatedAt || '');
    const remaining = Number.isFinite(completedAt)
      ? Math.max(0, completedAt + TERMINAL_RETENTION_MS - Date.now())
      : TERMINAL_RETENTION_MS;
    const timer = setTimeout(() => {
      this.terminalTimers.delete(agent.agentId);
      const current = this.agents.get(agent.agentId);
      if (!current || !isTerminalAgentStatus(current.status)) return;
      if (terminalAgentExpired(current)) {
        this.agents.delete(agent.agentId);
        this.updatedAt = new Date().toISOString();
        this.#notify();
        return;
      }
      this.#scheduleTerminalRemoval(current);
    }, remaining);
    this.terminalTimers.set(agent.agentId, timer);
  }

  #notify() {
    const value = this.snapshot();
    for (const listener of this.listeners) listener(value);
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 8192) throw new ValidationError('Request body is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    throw new ValidationError('Request body must be valid JSON.');
  }
}

export class MonitorServer {
  constructor(monitor, port = 0, options = {}) {
    if (port && typeof port === 'object') {
      options = port;
      port = 0;
    }
    this.monitor = monitor;
    this.port = port;
    this.liveReload = options.liveReload === true || options.hotReload === true;
    this.assetRoot = options.assetRoot || assetRoot;
    this.server = undefined;
    this.url = undefined;
    this.clients = new Set();
    this.previewClients = new Set();
    this.assetWatcher = undefined;
    this.reloadTimer = undefined;
    this.previewController = options.previewController;
  }

  async start() {
    if (this.server) return this.url;
    const server = createServer((request, response) => this.#handle(request, response));
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.port, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Failed to bind monitor server.');
    this.server = server;
    this.url = `http://127.0.0.1:${address.port}/`;
    if (this.liveReload) {
      this.assetWatcher = watch(this.assetRoot, { persistent: false }, (_eventType, fileName) => {
        if (!fileName || !/\.(?:html|css|js|png)$/i.test(String(fileName))) return;
        clearTimeout(this.reloadTimer);
        this.reloadTimer = setTimeout(() => this.#notifyPreviewReload(String(fileName)), 30);
      });
    }
    return this.url;
  }

  async close() {
    clearTimeout(this.reloadTimer);
    this.assetWatcher?.close();
    this.assetWatcher = undefined;
    for (const client of this.clients) client.end();
    for (const client of this.previewClients) client.end();
    this.clients.clear();
    this.previewClients.clear();
    if (!this.server) return;
    const server = this.server;
    this.server = undefined;
    this.url = undefined;
    await new Promise((resolve) => server.close(resolve));
  }

  async #handle(request, response) {
    try {
      const url = new URL(request.url || '/', 'http://127.0.0.1');
      if (request.method === 'GET' && url.pathname === '/api/state') {
        sendJson(response, 200, this.monitor.snapshot());
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/events') {
        this.#openEvents(response);
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/preview-events') {
        if (!this.liveReload) {
          sendJson(response, 404, { error: 'Preview reload is not enabled.' });
          return;
        }
        this.#openPreviewEvents(response);
        return;
      }
      if (request.method === 'GET' && url.pathname === '/__preview/events') {
        if (!this.liveReload) {
          sendJson(response, 404, { error: 'Preview reload is not enabled.' });
          return;
        }
        this.#openPreviewEvents(response, true);
        return;
      }
      if (url.pathname === '/__preview/api/state') {
        if (!this.liveReload || !this.previewController) {
          sendJson(response, 404, { error: 'Not found.' });
          return;
        }
        if (request.method !== 'GET') {
          sendJson(response, 405, { error: 'Method not allowed.' });
          return;
        }
        if (!this.#isSameOrigin(request)) {
          sendJson(response, 403, { error: 'Preview control request must be same-origin.' });
          return;
        }
        sendJson(response, 200, this.previewController.state());
        return;
      }
      if (url.pathname === '/__preview/api/control') {
        if (!this.liveReload || !this.previewController) {
          sendJson(response, 404, { error: 'Not found.' });
          return;
        }
        if (request.method !== 'POST') {
          sendJson(response, 405, { error: 'Method not allowed.' });
          return;
        }
        await this.#controlPreview(request, response);
        return;
      }
      if (request.method === 'POST' && url.pathname === '/api/status') {
        const contentType = request.headers['content-type'] || '';
        if (!String(contentType).toLowerCase().startsWith('application/json')) {
          sendJson(response, 415, { error: 'Content-Type must be application/json.' });
          return;
        }
        try {
          sendJson(response, 200, this.monitor.report(await readJson(request)));
        } catch (error) {
          if (error instanceof ValidationError) {
            sendJson(response, 400, { error: error.message });
            return;
          }
          throw error;
        }
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        sendJson(response, 405, { error: 'Method not allowed.' });
        return;
      }
      await this.#serveAsset(url.pathname, request.method, response);
    } catch (error) {
      if (!response.headersSent) sendJson(response, 500, { error: 'Monitor request failed.' });
      else response.end();
    }
  }

  #openEvents(response) {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
    });
    this.clients.add(response);
    const unsubscribe = this.monitor.subscribe((value) => {
      if (!response.destroyed) response.write(`data: ${JSON.stringify(value)}\n\n`);
    });
    const heartbeat = setInterval(() => {
      if (!response.destroyed) response.write(': keep-alive\n\n');
    }, 15000);
    response.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      this.clients.delete(response);
    });
  }

  #openPreviewEvents(response, includePreviewReady = false) {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
    });
    this.previewClients.add(response);
    response.write(
      includePreviewReady
        ? ': preview reload ready\n\n'
        : 'event: connected\ndata: {}\n\n',
    );
    const heartbeat = setInterval(() => {
      if (!response.destroyed) response.write(': keep-alive\n\n');
    }, 15000);
    response.on('close', () => {
      clearInterval(heartbeat);
      this.previewClients.delete(response);
    });
  }

  #notifyPreviewReload(fileName) {
    for (const response of this.previewClients) {
      if (!response.destroyed) {
        response.write(`event: reload\ndata: ${JSON.stringify({ fileName })}\n\n`);
      }
    }
  }

  #isSameOrigin(request) {
    const expectedOrigin = new URL(this.url).origin;
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite && fetchSite !== 'same-origin') return false;
    const origin = request.headers.origin;
    const referer = request.headers.referer;
    let refererOrigin;
    if (typeof referer === 'string') {
      try {
        refererOrigin = new URL(referer, expectedOrigin).origin;
      } catch {
        return false;
      }
    }
    const hasSameOriginMetadata =
      origin === expectedOrigin
      || fetchSite === 'same-origin'
      || refererOrigin === expectedOrigin;
    if (!hasSameOriginMetadata) return false;
    return request.headers.host === new URL(this.url).host;
  }

  async #controlPreview(request, response) {
    if (!this.#isSameOrigin(request)) {
      sendJson(response, 403, { error: 'Preview control request must be same-origin.' });
      return;
    }
    const contentType = String(request.headers['content-type'] || '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      sendJson(response, 415, { error: 'Content-Type must be application/json.' });
      return;
    }
    try {
      const input = await readJson(request);
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new ValidationError('Input must be an object.');
      }
      const knownKeys = new Set(['action', 'value']);
      for (const key of Object.keys(input)) {
        if (!knownKeys.has(key)) throw new ValidationError(`Unknown field: ${key}.`);
      }
      const operations = {
        play: () => this.previewController.play(),
        pause: () => this.previewController.pause(),
        step: () => this.previewController.step(),
        restart: () => this.previewController.restart(),
        reset: () => this.previewController.reset(),
        speed: () => this.#previewValue(input, 'number', 'value')
          && this.previewController.setSpeed(input.value),
        loop: () => this.#previewValue(input, 'boolean', 'value')
          && this.previewController.setLoop(input.value),
        scenario: () => this.#previewValue(input, 'string', 'value')
          && this.previewController.setScenario(input.value),
      };
      if (typeof input.action !== 'string' || !Object.hasOwn(operations, input.action)) {
        throw new ValidationError('action is not supported.');
      }
      if (!['speed', 'loop', 'scenario'].includes(input.action) && 'value' in input) {
        throw new ValidationError(`value is not valid for ${input.action}.`);
      }
      const state = operations[input.action]();
      sendJson(response, 200, state);
    } catch (error) {
      if (error instanceof ValidationError || /^(?:speed|scenario|loop) /.test(error.message)) {
        sendJson(response, 400, { error: error.message });
        return;
      }
      throw error;
    }
  }

  #previewValue(input, type, key) {
    if (typeof input[key] !== type) {
      throw new ValidationError(`${key} must be a ${type}.`);
    }
    return true;
  }

  async #serveAsset(pathname, method, response) {
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const files = new Map([
      ['index.html', 'index.html'],
      ['styles.css', 'styles.css'],
      ['app.js', 'app.js'],
      ['office.js', 'office.js'],
      ['ui-state.js', 'ui-state.js'],
      ['robot-sprites.png', 'robot-sprites.png'],
      ['office-background.png', 'office-background.png'],
      ['live-reload.js', 'live-reload.js'],
    ]);
    const fileName =
      relative === '__preview/reload.js'
        ? 'live-reload.js'
        : relative === '__preview/controls.js' && this.liveReload
          ? 'preview-controls.js'
          : relative === '__preview/controls.css' && this.liveReload
            ? 'preview-controls.css'
          : files.get(relative);
    if (!fileName) {
      if (this.liveReload && this.assetRoot !== assetRoot) {
        const customPath = path.resolve(this.assetRoot, relative);
        const rootPrefix = `${path.resolve(this.assetRoot)}${path.sep}`;
        if (customPath.startsWith(rootPrefix)) {
          try {
            const info = await stat(customPath);
            if (info.isFile()) {
              const contentType = path.extname(customPath) === '.png'
                ? 'image/png'
                : 'application/octet-stream';
              const body = createReadStream(customPath);
              response.writeHead(200, {
                'Content-Type': contentType,
                'Content-Length': info.size,
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
              });
              if (method === 'HEAD') response.end();
              else body.pipe(response);
              return;
            }
          } catch {
            // Fall through to the normal not-found response.
          }
        }
      }
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }
    const filePath = path.join(
      fileName === 'live-reload.js' || fileName === 'preview-controls.js'
        || fileName === 'preview-controls.css'
        ? assetRoot
        : this.assetRoot,
      fileName,
    );
    const info = await stat(filePath);
    const contentTypes = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.png': 'image/png',
    };
    let body;
    if (this.liveReload && fileName === 'index.html' && method === 'GET') {
      body = (await readFile(filePath, 'utf8')).replace(
        '</head>',
        '    <link rel="stylesheet" href="/__preview/controls.css" />\n  </head>',
      ).replace(
        '</body>',
        '    <script src="/__preview/reload.js" type="module"></script>\n'
        + '    <script src="/__preview/controls.js" type="module"></script>\n  </body>',
      );
    }
    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(fileName)] || 'application/octet-stream',
      'Content-Length': body === undefined ? info.size : Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    if (method === 'HEAD') {
      response.end();
      return;
    }
    if (body !== undefined) {
      response.end(body);
      return;
    }
    createReadStream(filePath).pipe(response);
  }
}
