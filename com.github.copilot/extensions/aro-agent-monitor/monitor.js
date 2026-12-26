import {
  AGENT_DOMAINS,
  AGENT_ROLES,
  AGENT_STAGES,
  AGENT_STATUSES,
  isTerminalAgentStatus,
  normalizeAgentHierarchy,
} from './assets/contract.js';

const allowedStatuses = new Set(AGENT_STATUSES);
const allowedRoles = new Set(AGENT_ROLES);
const allowedStages = new Set(AGENT_STAGES);
const allowedDomains = new Set(AGENT_DOMAINS);
const stageRanks = new Map([...allowedStages].map((stage, index) => [stage, index]));
const limitation =
  'Aro is the locally seeded coordinator, not a detected root-session identity. Agent names and models are shown only from explicit event fields; otherwise they are unknown. The host exposes no authoritative root-session custom-agent identity and no authoritative live-agent registry for older or cross-session agents.';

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

export function normalizeSessionState(value) {
  const candidate = typeof value === 'string'
    ? value
    : value?.status ?? value?.state;
  const normalized = String(candidate || '').trim().toLowerCase();
  if (normalized === 'stopped' || normalized === 'stop') return 'cancelled';
  if (normalized === 'canceled') return 'cancelled';
  if (['running', 'active', 'started', 'working'].includes(normalized)) return 'running';
  if (['idle', 'completed', 'cancelled'].includes(normalized)) return normalized;
  return '';
}

export function terminalAgentExpired(agent, now = Date.now()) {
  if (
    !agent
    || !isTerminalAgentStatus(agent.status)
    || (agent.role === 'coordinator' && !agent.parentAgentId)
    || isCoordinatorIdentity(agent)
  ) return false;
  const completedAt = Date.parse(agent.completedAt || agent.updatedAt || '');
  return Number.isFinite(completedAt)
    && now - completedAt >= TERMINAL_RETENTION_MS;
}

function isCoordinatorIdentity({ agentId, name, parentAgentId } = {}) {
  if (typeof parentAgentId === 'string' && parentAgentId.trim()) return false;
  const normalizedId = typeof agentId === 'string' ? agentId.trim().toLowerCase() : '';
  const normalizedName = normalizeAgentName(name, '').toLowerCase();
  return (
    /^(?:aro|(?:local[\s._:-]+)?coordinator|aro[\s._:-]+coordinator)$/.test(normalizedId)
    || /^(?:aro|(?:local[\s._:-]+)?coordinator|aro[\s._:-]+coordinator)$/.test(normalizedName)
  );
}

export function inferAgentRole({ agentId, name, parentAgentId } = {}) {
  if (isCoordinatorIdentity({ agentId, name, parentAgentId })) {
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
    typeof data.command === 'string' ? data.command : undefined,
    typeof data.arguments?.command === 'string' ? data.arguments.command : undefined,
    data.toolName,
    data.tool,
    data.name,
    event?.detail,
    event?.task,
  ];
  const text = candidates.find((value) => typeof value === 'string' && value.trim());
  // Redact before truncating so the cut cannot strand part of a credential.
  return redactSensitiveActivity(text ? text.trim().slice(0, 4096) : fallback)
    .slice(0, 500)
    .trimEnd();
}

// Matched as identifier suffixes when a value is assigned, so names such as
// GITHUB_TOKEN, _authToken, PGPASSWORD, or client_secret also qualify.
const assignedSecretKey = [
  'api[_-]?key',
  'access[_-]?key',
  'account[_-]?key',
  'private[_-]?key',
  'secret[_-]?key',
  'authorization',
  'credentials?',
  'passwd',
  'password',
  'secret',
  'token',
  '(?<=[_-])pwd',
  '(?<![A-Za-z0-9])_auth',
].join('|');
const authScheme = '(?:bearer|basic|token|api-?key)';
const notYetRedacted =
  String.raw`(?![=>]?\s*\\*["']?(?:${authScheme}\s+){0,2}\[redacted\])`;
// Backslash runs are consumed whole to keep matching linear.
const escapedQuotedValue = String.raw`\\+["'](?:[^\\]|\\+(?![\\"']))*(?:\\+["'])?`;
// A quote followed by a delimiter closes surrounding text; it does not open a value.
const quotedValue = (quote, end) =>
  String.raw`${quote}(?![\s,;)\]}]|$)[^${quote}\\]*(?:\\[\s\S][^${quote}\\]*)*${end}`;
// A value may also start with delimiters, as in ")abc". It must then continue
// unspaced and close before another delimiter, so that code such as ("password=")
// stays intact. A truncated one must continue with a letter or digit.
const delimiterLedValue = (quote) => {
  const body = String.raw`[^${quote}\\]*(?:\\[\s\S][^${quote}\\]*)*`;
  return [
    String.raw`${quote}[,;)\]}]+(?![\s,;)\]}${quote}])${body}${quote}(?=[\s,;)\]}]|$)`,
    String.raw`${quote}[)\]}]+(?=[A-Za-z0-9])${body}\\?$`,
  ].join('|');
};
// "(?!\s)" stops whitespace backtracking before the longer sentinel lookahead runs.
const assignmentPattern = new RegExp(
  String.raw`((?:${assignedSecretKey})(?:\\*["'])?\s*(?:=>|:=|={1,3}|:)\s*(?:${authScheme}\s+){0,2})(?!\s)${notYetRedacted}(?:${[
    escapedQuotedValue,
    quotedValue('"', String.raw`(?:"|\\?$)`),
    quotedValue("'", String.raw`(?:'|\\?$)`),
    delimiterLedValue('"'),
    delimiterLedValue("'"),
    // A lone "{" or "[" opens a structure whose own keys are checked separately.
    String.raw`(?![{\[](?=[\s"'\\}\]]|$))[^\s"',;]+`,
  ].join('|')})`,
  'gi',
);
// Whitespace-separated values keep a narrower key list to spare ordinary text.
const spacedPattern = new RegExp(
  String.raw`\b((?:access[_-]?token|api[_-]?key|authorization|client[_-]?secret|password|secret|token))\b(\s+)(?![\s:=])${notYetRedacted}(?:${[
    escapedQuotedValue,
    quotedValue('"', '"'),
    quotedValue("'", "'"),
    String.raw`["']?[^\s"',;]+["']?`,
  ].join('|')})`,
  'gi',
);

function redactSensitiveActivity(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/(:\/\/[^/\s:"]*:)[^/\s"]+@/g, '$1[redacted]@')
    // A repeated prefix ("Bearer Bearer x") or a key such as "Bearer token":
    // must not be mistaken for the value.
    .replace(
      /\b(bearer\s+(?:["']?bearer\s+){0,2})(?!["']?(?:\[redacted\]|bearer(?=\s)|token(?=\\*["']?(?:\s|[:=]|$))))[^\s,;]+/gi,
      '$1[redacted]',
    )
    .replace(
      /(authorization(?:\\*["'])?\s*[:=]\s*(?:\\*["'])?(?:basic|token|api-?key)\s+(?:\\*["'])?)(?!\[redacted\])[^\s"',;\\]+/gi,
      '$1[redacted]',
    )
    .replace(assignmentPattern, '$1[redacted]')
    .replace(spacedPattern, '$1$2[redacted]')
    .replace(/\b((?:--token|--password|--with-token)(?:=|\s+))\S+/gi, '$1[redacted]')
    .trim();
}

// Internal errors can carry request data or credentials, so only a redacted,
// bounded, single-line description of the error and its causes is logged.
export function logInternalError(context, error, log = console.error) {
  const chain = [];
  for (let current = error; current != null && chain.length < 4; current = current.cause) {
    const message = String(current.message ?? current)
      .slice(0, 4096)
      .replace(/[\u0000-\u001f\u007f]+/g, ' ');
    const code = typeof current.code === 'string' ? ` [${current.code}]` : '';
    chain.push(
      `${current.name || 'Error'}${code}: ${redactSensitiveActivity(message).slice(0, 300)}`,
    );
  }
  log(`[aro-agent-monitor] ${context}: ${chain.join(' <- ') || 'unknown error'}`);
}

function cleanActivityString(value, field, maxLength) {
  const cleaned = cleanString(value, field, maxLength);
  return cleaned === undefined ? undefined : redactSensitiveActivity(cleaned);
}

const activityCorrelationIds = new WeakMap();

function historyEntryWithCorrelation(entry, correlationId) {
  const frozen = Object.freeze(entry);
  if (correlationId) activityCorrelationIds.set(frozen, correlationId);
  return frozen;
}

function failedHistoryText(previous, next) {
  const failurePrefix = 'Failed: Running command';
  if (!String(previous || '').startsWith('Running command') || !next.startsWith(failurePrefix)) {
    return next;
  }
  const failureDetail = next.slice(failurePrefix.length).replace(/^\s*—\s*/, '').trim();
  const previousDetail = previous
    .slice('Running command'.length)
    .replace(/^\s*—\s*/, '')
    .trim();
  if (!failureDetail || failureDetail === previousDetail) return `Failed: ${previous}`;
  return `Failed: ${previous} — ${failureDetail}`;
}

function semanticHistoryText(value) {
  return redactSensitiveActivity(String(value || ''))
    .replace(/^(?:finished|completed)\s*:?\s*/i, '')
    .replace(/^failed\s*:\s*/i, '')
    .trim();
}

function appendActivityHistory(existing, activity) {
  const text = typeof activity === 'string' ? activity : activity?.text;
  const completed = typeof activity === 'object' && activity?.completed === true;
  const replaceActive = typeof activity === 'object' && activity?.replaceActive === true;
  const requireExactMatch = typeof activity === 'object' && activity?.exactMatch === true;
  const correlationId =
    typeof activity === 'object' && typeof activity?.correlationId === 'string'
      ? activity.correlationId
      : '';
  const cleanedText = redactSensitiveActivity(String(text || '')).slice(0, 500);
  const cleaned = completed
    ? cleanedText.replace(/^(?:finished|completed)\s*:?\s*/i, '').trim()
    : cleanedText;
  if (!cleaned) return existing || [];
  const history = Array.isArray(existing) ? [...existing] : [];
  const kind = typeof activity === 'object' && typeof activity?.kind === 'string'
    ? activity.kind
    : 'activity';
  const matchKind =
    typeof activity === 'object' && typeof activity?.matchKind === 'string'
      ? activity.matchKind
      : kind;
  const correlatedIndex = correlationId
    ? history.findLastIndex((entry) =>
      entry && activityCorrelationIds.get(entry) === correlationId)
    : -1;
  const matchingKindAndTextIndex = history.findLastIndex((entry) => {
    if (
      !entry
      || entry.completed
      || entry.kind === 'error'
      || !(
        entry.kind === matchKind
        || (matchKind === 'complete' && entry.kind === 'activity')
      )
      || semanticHistoryText(entry.text) !== semanticHistoryText(cleaned)
    ) {
      return false;
    }
    const entryCorrelationId = activityCorrelationIds.get(entry);
    return !correlationId || !entryCorrelationId || entryCorrelationId === correlationId;
  });
  const matchingKindIndex = history.findLastIndex(
    (entry, index) =>
      index >= 0
      && !entry?.completed
      && entry?.kind !== 'error'
      && (
        entry?.kind === matchKind
        || (matchKind === 'complete' && entry?.kind === 'activity')
      ),
  );
  const matchingIndex = replaceActive || completed
    ? (
      correlatedIndex >= 0
        ? correlatedIndex
        : requireExactMatch
          ? matchingKindAndTextIndex
          : matchingKindIndex
    )
    : -1;
  if (completed || replaceActive) {
    if (matchingIndex >= 0) {
      const match = history[matchingIndex];
      const replacementText = replaceActive
        ? failedHistoryText(match?.text || '', cleaned)
        : cleaned;
      const unchanged =
        match?.completed === completed
        && (replaceActive ? match?.text === replacementText && match?.kind === kind : true);
      if (unchanged) return history.slice(-ACTIVITY_HISTORY_LIMIT);
      history[matchingIndex] = historyEntryWithCorrelation(
        replaceActive
          ? {
            kind,
            text: replacementText,
            ...(completed ? { completed: true } : {}),
          }
          : {
            ...match,
            completed: true,
          },
        correlationId || activityCorrelationIds.get(match),
      );
      return history.slice(-ACTIVITY_HISTORY_LIMIT);
    }
  }
  if (!completed && !replaceActive) {
    if (correlatedIndex >= 0) return history.slice(-ACTIVITY_HISTORY_LIMIT);
    if (matchingKindAndTextIndex >= 0) {
      const match = history[matchingKindAndTextIndex];
      if (
        correlationId
        && !activityCorrelationIds.has(match)
      ) {
        history[matchingKindAndTextIndex] = historyEntryWithCorrelation(
          { ...match },
          correlationId,
        );
      }
      return history.slice(-ACTIVITY_HISTORY_LIMIT);
    }
  }
  history.push(historyEntryWithCorrelation(
    {
      kind,
      text: cleaned,
      ...(completed ? { completed: true } : {}),
    },
    correlationId,
  ));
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
  const managementOperation = aroManagementOperationFromEvent(event);
  if (managementOperation) return managementOperation.kind;
  const toolName = String(data.toolName || data.tool || data.name || '').toLowerCase();
  if (
    /(?:^|[._-])open(?:file)?(?:$|[._-])/.test(toolName)
    && !toolName.includes('browser')
    && !toolName.includes('playwright')
  ) return 'open';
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

function accessibleEventFieldValues(event) {
  const identifierKeys = [
    'type',
    'eventType',
    'eventName',
    'kind',
    'category',
    'operation',
    'action',
    'toolName',
    'tool',
    'toolStartName',
    'name',
  ];
  const descriptionKeys = [
    'title',
    'label',
    'summary',
    'description',
    'detail',
    'task',
    'message',
    'resource',
    'target',
    'path',
  ];
  const identifiers = [];
  const descriptions = [];
  const addFields = (source, argumentFields = false) => {
    if (!source || typeof source !== 'object') return;
    for (const key of identifierKeys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim()) identifiers.push(value);
    }
    for (const key of descriptionKeys) {
      const value = source[key];
      if (typeof value === 'string' && value.trim()) descriptions.push(value);
    }
    if (!argumentFields) return;
    for (const key of ['arguments', 'argumentsJson', 'input']) {
      const value = source[key];
      if (typeof value !== 'string') {
        addFields(value, true);
        continue;
      }
      try {
        const parsed = JSON.parse(value);
        addFields(parsed, true);
      } catch {
        descriptions.push(value);
      }
    }
  };
  addFields(event);
  addFields(event?.data);
  addFields(eventActionArguments(event), true);
  return { identifiers, descriptions };
}

function normalizeManagementOperationText(value) {
  return String(value || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function aroManagementOperationFromEvent(event) {
  const { identifiers, descriptions } = accessibleEventFieldValues(event);
  const identifierText = identifiers
    .map(normalizeManagementOperationText)
    .join(' ');
  const toolText = normalizeManagementOperationText(
    event?.data?.toolName
    || event?.data?.tool
    || event?.toolStartName
    || event?.toolName,
  );
  const descriptionText = descriptions
    .map(normalizeManagementOperationText)
    .join(' ');
  const allText = `${identifierText} ${descriptionText}`.trim();
  const operation = allText.match(/\bmodel(?: selection)? policy\b/)
    || allText.match(/\bpolicy for (?:the )?model\b/)
    ? 'model-policy'
    : allText.match(/\bagent catalog\b/)
      || allText.match(/\bagents? (?:list|registry|directory)\b/)
      || allText.match(/\b(?:available|listed) (?:agents|specialists)\b/)
      || allText.match(/\b(?:list|read|get|load|fetch) (?:available )?(?:agents|specialists)\b/)
      || descriptionText.match(/\b(?:com github copilot|github copilot|copilot) agents\b/)
      ? 'agent-catalog'
      : identifierText.match(/\b(?:route|router|routing|agent routing|select agent|choose agent|agent selection|specialist selection)\b/)
        || descriptionText.match(/^(?:route|routing|select(?:ing)? (?:an? )?(?:agent|specialist)|choos(?:e|ing) (?:an? )?(?:agent|specialist))\b/)
        ? 'routing'
        : identifierText.match(/\b(?:dispatch|dispatcher|dispatching)\b/)
          || /^(?:task|agent|subagent)$/.test(toolText)
          || descriptionText.match(/^(?:dispatch|dispatching|delegate|delegating)\b/)
          ? 'dispatch'
          : '';
  return {
    'model-policy': Object.freeze({
      type: 'model-policy',
      kind: 'read',
      label: 'Read model policy',
    }),
    'agent-catalog': Object.freeze({
      type: 'agent-catalog',
      kind: 'read',
      label: 'Read agent catalog',
    }),
    routing: Object.freeze({
      type: 'routing',
      kind: 'agent',
      label: 'Route request',
    }),
    dispatch: Object.freeze({
      type: 'dispatch',
      kind: 'agent',
      label: 'Dispatch specialist',
    }),
  }[operation] || null;
}

export function actionSummaryFromEvent(event, kind = 'tool-start') {
  const managementOperation = aroManagementOperationFromEvent(event);
  if (managementOperation) return managementOperation.label;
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
  } else if (
    /(?:^|[._-])open(?:file)?(?:$|[._-])/.test(toolKey)
    && !toolKey.includes('browser')
    && !toolKey.includes('playwright')
  ) {
    const file = String(input.path || input.file || input.filePath || target).trim();
    action = file ? `Open ${compactActionTarget(file)}` : 'Open file';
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
      ? redactSensitiveActivity(title.trim().slice(0, 4096)).slice(0, 80)
      : toolName
        ? `Using ${toolName}`
        : 'Working';
  }

  const isTerminalAction = [
    'powershell',
    'terminal',
    'command',
    'run',
  ].some((marker) => toolKey.includes(marker));
  if (isTerminalAction) {
    return data.success === false ? 'Command failed' : 'Running command';
  }

  const normalizedAction = (hasSpecificActivity ? pertinentText : action)
    .replace(/^(?:finished|completed)\s*:?\s*/i, '')
    .trim();
  if (kind === 'tool-complete' && data.success === false) {
    return redactSensitiveActivity(`Failed: ${normalizedAction}`);
  }
  return redactSensitiveActivity(normalizedAction || action);
}

function toolCorrelationIdFromEvent(event) {
  const data = event?.data ?? {};
  const correlationId =
    data.toolCallId
    ?? data.tool_call_id
    ?? data.callId
    ?? data.correlationId
    ?? event?.toolCallId
    ?? event?.tool_call_id;
  if (correlationId === undefined || correlationId === null || correlationId === '') return '';
  return String(correlationId);
}

function subagentIdentityCandidates(event) {
  const data = event?.data ?? {};
  const candidates = [
    data.subagentId,
    data.subagent_id,
    data.childAgentId,
    data.child_agent_id,
    data.agentId,
    data.agent_id,
    event?.subagentId,
    event?.subagent_id,
    event?.childAgentId,
    event?.child_agent_id,
    data.toolCallId,
    data.tool_call_id,
    event?.agentId,
  ];
  return candidates
    .map((value) => typeof value === 'string' ? value.trim() : '')
    .filter(Boolean);
}

function directSubagentIdentity(event) {
  return subagentIdentityCandidates(event)[0];
}

function eventParentAgentId(event, agentId) {
  const data = event?.data ?? {};
  const explicitParentAgentId = [
    data.parentAgentId,
    data.parent_agent_id,
    event?.parentAgentId,
    event?.parent_agent_id,
  ].find((value) => typeof value === 'string' && value.trim());
  if (typeof explicitParentAgentId === 'string') {
    const cleaned = explicitParentAgentId.trim();
    if (cleaned && cleaned !== agentId) return cleaned;
  }
  const eventAgentId =
    typeof event?.agentId === 'string' ? event.agentId.trim() : '';
  return eventAgentId && eventAgentId !== agentId ? eventAgentId : undefined;
}

function eventExplicitlyIdentifiesSubagent(event) {
  const data = event?.data ?? {};
  if (
    data.subagentId
    || data.subagent_id
    || data.childAgentId
    || data.child_agent_id
    || event?.subagentId
    || event?.subagent_id
    || event?.childAgentId
    || event?.child_agent_id
    || data.isSubagent === true
    || event?.isSubagent === true
  ) return true;
  const role = [
    data.agentRole,
    data.role,
    event?.agentRole,
    event?.role,
  ].find((value) => typeof value === 'string' && value.trim());
  if (
    typeof role === 'string'
    && /(?:subagent|specialist|judge)/i.test(role)
  ) return true;
  const eventType = [
    event?.type,
    event?.eventType,
    event?.eventName,
    data.type,
    data.eventType,
    data.eventName,
  ].find((value) => typeof value === 'string' && value.trim());
  if (typeof eventType === 'string' && /subagent/i.test(eventType)) return true;
  const eventAgentId =
    typeof event?.agentId === 'string' ? event.agentId.trim() : '';
  const name = explicitSessionAgentName(event);
  return Boolean(
    eventAgentId
    && typeof name === 'string'
    && name.trim()
    && inferAgentRole({
      agentId: eventAgentId,
      name,
      parentAgentId: eventParentAgentId(event, eventAgentId),
    }) !== 'coordinator',
  );
}

function sessionEventAgentName(
  event,
  { existing } = {},
) {
  return explicitSessionAgentName(event) ?? existing?.name;
}

function explicitSessionAgentName(event) {
  const data = event?.data ?? {};
  return [data.agentDisplayName, data.agentName]
    .find((value) => typeof value === 'string' && value.trim());
}

function explicitSessionAgentModel(event) {
  const value = event?.data?.model;
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function sessionEventHasExplicitIdentity(event) {
  return explicitSessionAgentName(event) !== undefined
    || explicitSessionAgentModel(event) !== undefined;
}

function detailedActivityFromEvent(event, kind, summary) {
  const data = event?.data ?? {};
  const managementOperation = aroManagementOperationFromEvent(event);
  if (managementOperation) {
    return kind === 'tool-complete' && data.success === false
      ? `Failed: ${managementOperation.label}`
      : managementOperation.label;
  }
  const toolName = String(
    data.toolName
    || data.tool
    || data.name
    || event?.toolStartName
    || event?.toolName
    || '',
  );
  const explicit = activityTextFromEvent(event, '').trim();
  const detail = explicit && explicit !== toolName ? explicit : summary;
  const terminalKind = activityKindFromEvent(event, kind) === 'terminal'
    || summary === 'Running command'
    || summary === 'Command failed';
  const failed = kind === 'tool-complete' && data.success === false;
  if (terminalKind) {
    const prefix = failed ? 'Failed: Running command' : 'Running command';
    const terminalDetail =
      detail
      && detail !== toolName
      && detail !== 'Running command'
      && detail !== 'Command failed'
        ? ` — ${detail}`
        : '';
    return redactSensitiveActivity(`${prefix}${terminalDetail}`);
  }
  if (failed && !/^failed\s*:/i.test(detail)) {
    return redactSensitiveActivity(`Failed: ${detail}`);
  }
  return redactSensitiveActivity(
    detail.replace(/^(?:finished|completed)\s*:?\s*/i, '').trim() || summary,
  );
}

export function validateStatusInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Input must be an object.');
  }

  const knownKeys = new Set([
    'agentId',
    'parentAgentId',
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
  const parentAgentId = input.parentAgentId === undefined
    ? undefined
    : cleanString(input.parentAgentId, 'parentAgentId', 128, { required: true });
  if (parentAgentId && !/^[A-Za-z0-9._:-]+$/.test(parentAgentId)) {
    throw new ValidationError('parentAgentId contains unsupported characters.');
  }
  if (parentAgentId === agentId) {
    throw new ValidationError('parentAgentId must identify a different agent.');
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
    ...(parentAgentId ? { parentAgentId } : {}),
    name: cleanString(input.name, 'name', 120, { required: true }),
    status: input.status,
    task: cleanActivityString(input.task, 'task', 500),
    model: cleanString(input.model, 'model', 160),
    detail: cleanActivityString(input.detail, 'detail', 500),
    role: input.role ?? inferAgentRole({ ...input, parentAgentId }),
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
    this.subagentAliases = new Map();
    this.subagentChildren = new Set();
    this.terminalTimers = new Map();
    this.sessionState = '';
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
      const setSessionState = (event) => {
        const nextState = normalizeSessionState(
          event?.data ?? event,
        );
        if (nextState) this.#setSessionState(nextState, event);
      };
      const initialSessionState = normalizeSessionState(
        typeof session?.state === 'string' || typeof session?.state === 'object'
          ? session.state
          : session?.status,
      );
      if (initialSessionState) this.#setSessionState(initialSessionState);

      for (const type of ['session.running', 'session.resumed']) {
        subscribe(type, (event) => this.#setSessionState('running', event));
      }
      subscribe('session.started', (event) => {
        this.#setSessionState('running', event, { newSession: true });
      });
      for (const type of [
        'session.stopped',
        'session.cancelled',
        'session.canceled',
        'session.completed',
        'session.idle',
      ]) {
        subscribe(type, (event) => {
          this.#setSessionState(normalizeSessionState(type.split('.').at(-1)), event);
        });
      }
      for (const type of [
        'session.state',
        'session.status',
        'session.status_changed',
        'session.statusChanged',
      ]) {
        subscribe(type, setSessionState);
      }

      subscribe('subagent.started', (event) => {
        const data = event?.data ?? {};
        const agentId = this.#resolveSubagentIdentity(event, { allowNew: true });
        if (!agentId) return;
        const existing = this.agents.get(agentId);
        const coordinatorEvent =
          !this.subagentChildren.has(agentId)
          && (
            existing?.role === 'coordinator'
            || isCoordinatorIdentity({ agentId })
          )
          && inferAgentRole({
            agentId,
            name: data.agentDisplayName || data.agentName || existing?.name,
            parentAgentId: eventParentAgentId(event, agentId),
          }) === 'coordinator';
        const eventAgentId =
          typeof event?.agentId === 'string' ? event.agentId.trim() : '';
        const hasChildSpecificIdentity = subagentIdentityCandidates(event).length > 1
          || Boolean(
            data.subagentId
            || data.agentId
            || event?.subagentId
            || data.toolCallId,
          );
        if (
          existing
          && !this.subagentChildren.has(agentId)
          && !coordinatorEvent
          && (
            !hasChildSpecificIdentity
            || eventAgentId === agentId
          )
        ) {
          const parentAgentId = coordinatorEvent
            ? undefined
            : this.#rememberSubagent(event, agentId);
          if (parentAgentId && parentAgentId !== existing.parentAgentId) {
            this.#setAgent({ ...existing, parentAgentId });
          }
          return;
        }
        const parentAgentId = coordinatorEvent
          ? undefined
          : this.#rememberSubagent(event, agentId);
        const name = sessionEventAgentName(event, {
          agentId,
          existing,
          coordinatorEvent,
          isSubagent: !coordinatorEvent,
        });
        const action = name === 'Aro'
          ? 'Starting coordination'
          : `Dispatching ${name || 'agent'}`;
        const activity = redactSensitiveActivity(data.agentDescription || action);
        this.#setAgent({
          agentId,
          name,
          status: 'running',
          role: inferAgentRole({
            agentId,
            name: name || 'Agent',
            parentAgentId,
          }),
          domain: inferAgentDomain({
            ...data,
            agentId,
            name: name || 'Agent',
            task: data.agentDescription || activity,
          }),
          stage: coordinatorEvent ? 'running' : 'dispatch',
          task: action,
          model: explicitSessionAgentModel(event) ?? existing?.model,
          detail: activity,
          activityHistory: appendActivityHistory(existing?.activityHistory, {
            kind: 'agent',
            text: activity,
          }),
          source: sessionEventHasExplicitIdentity(event)
            ? 'session-event'
            : existing?.source || 'session-event',
          startedAt: event.timestamp || new Date().toISOString(),
          ...(parentAgentId || existing?.parentAgentId
            ? { parentAgentId: parentAgentId || existing?.parentAgentId }
            : {}),
        });
      });

      for (const [type, status] of [
        ['subagent.completed', 'completed'],
        ['subagent.failed', 'failed'],
        ['subagent.cancelled', 'cancelled'],
      ]) {
        subscribe(type, (event) => {
          const data = event?.data ?? {};
          const agentId = this.#resolveSubagentIdentity(event, { allowNew: true });
          if (!agentId) return;
          const existing = this.agents.get(agentId);
          const coordinatorEvent =
            !this.subagentChildren.has(agentId)
            && (
              existing?.role === 'coordinator'
              || isCoordinatorIdentity({ agentId })
            )
            && inferAgentRole({
              agentId,
              name:
                data.agentDisplayName
                || data.agentName
                || existing?.name,
              parentAgentId: eventParentAgentId(event, agentId),
            }) === 'coordinator';
          const eventAgentId =
            typeof event?.agentId === 'string' ? event.agentId.trim() : '';
          const hasChildSpecificIdentity = subagentIdentityCandidates(event).length > 1
            || Boolean(
              data.subagentId
              || data.agentId
              || event?.subagentId
              || data.toolCallId,
            );
          if (
            existing
            && !this.subagentChildren.has(agentId)
            && !coordinatorEvent
            && (
              !hasChildSpecificIdentity
              || eventAgentId === agentId
            )
          ) return;
          const parentAgentId = coordinatorEvent
            ? undefined
            : this.#rememberSubagent(event, agentId);
          const nextStatus = data.cancelled === true || status === 'cancelled'
            ? 'cancelled'
            : status;
          const name = sessionEventAgentName(event, {
            agentId,
            existing,
            coordinatorEvent,
            isSubagent: !coordinatorEvent,
          });
          this.#setAgent({
            ...existing,
            agentId,
            name,
            status: nextStatus,
            role:
              existing?.role ||
              inferAgentRole({
                agentId,
                name: name || 'Agent',
                parentAgentId,
              }),
            stage: deriveAgentStage(nextStatus),
            model: explicitSessionAgentModel(event) ?? existing?.model,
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
            source: sessionEventHasExplicitIdentity(event)
              ? 'session-event'
              : existing?.source || 'session-event',
            completedAt: event.timestamp || new Date().toISOString(),
            ...(parentAgentId || existing?.parentAgentId
              ? { parentAgentId: parentAgentId || existing?.parentAgentId }
              : {}),
          });
        });
      }

      const updateActivity = (event, kind) => {
        const data = event?.data ?? {};
        const { agentId, parentAgentId, isSubagent } =
          this.#resolveToolAgentIdentity(event);
        if (!agentId) return;
        const existing = this.agents.get(agentId);
        const name = sessionEventAgentName(event, {
          agentId,
          existing,
          isSubagent,
        });
        const activity = actionSummaryFromEvent(event, kind);
        const detailedActivity = detailedActivityFromEvent(event, kind, activity);
        const resultText =
          data.durationMs !== undefined
            ? ` · ${data.durationMs} ms`
            : '';
        const detailText =
          kind === 'assistant'
            ? activity
            : `${activity}${resultText}`;
        const completed = kind === 'tool-complete' && data.success !== false;
        const failed = kind === 'tool-complete' && data.success === false;
        const activityKind = activityKindFromEvent(event, kind);
        const matchKind = failed
          ? activityKindFromEvent({
            ...event,
            data: { ...data, success: undefined },
          }, kind)
          : activityKind;
        this.#setAgent({
          ...existing,
          agentId,
          name,
          status: existing?.status === 'completed' || existing?.status === 'failed'
            ? existing.status
            : 'running',
          role:
            existing?.role
            ?? (
              agentId === 'aro' && !parentAgentId
                ? 'coordinator'
                : inferAgentRole({ agentId, name, parentAgentId })
            ),
          stage: existing?.stage === 'done' ? 'done' : 'running',
          task: existing?.task || activity,
          detail: completed ? existing?.detail || detailText : detailText,
          activityHistory: appendActivityHistory(existing?.activityHistory, {
            completed,
            exactMatch: true,
            kind: activityKind,
            text: detailedActivity,
            correlationId: toolCorrelationIdFromEvent(event),
            matchKind,
            replaceActive: failed,
          }),
          model: explicitSessionAgentModel(event) ?? existing?.model,
          source: sessionEventHasExplicitIdentity(event)
            ? 'session-event'
            : existing?.source || 'session-event',
          startedAt: existing?.startedAt || event?.timestamp || new Date().toISOString(),
          completedAt:
            existing?.status === 'completed' || existing?.status === 'failed'
              ? existing.completedAt
              : undefined,
          ...(isSubagent && (parentAgentId || existing?.parentAgentId)
            ? { parentAgentId: parentAgentId || existing?.parentAgentId }
            : {}),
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
      // Inferred role and domain must not replace what the agent already has.
      ...(input.role === undefined && existing?.role ? { role: existing.role } : {}),
      ...(input.domain === undefined && existing?.domain ? { domain: existing.domain } : {}),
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
    const agents = normalizeAgentHierarchy(
      [...this.agents.values()],
      { subagentIds: this.subagentChildren },
    ).sort(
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
      sessionState: this.sessionState,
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
    this.subagentAliases.clear();
    this.subagentChildren.clear();
    this.sessionState = '';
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

  #resolveSubagentIdentity(event, { allowNew = false } = {}) {
    const knownTargets = this.#knownSubagentTargets(event);
    if (knownTargets.size === 1) return [...knownTargets][0];
    if (knownTargets.size > 1) return undefined;
    if (!allowNew) return undefined;
    const directAgentId = directSubagentIdentity(event);
    if (!directAgentId) return undefined;
    const data = event?.data ?? {};
    if (
      inferAgentRole({
        agentId: directAgentId,
        name: data.agentDisplayName || data.agentName || '',
        parentAgentId: eventParentAgentId(event, directAgentId),
      }) === 'coordinator'
    ) {
      return this.#coordinatorAgentId() || directAgentId;
    }
    return directAgentId;
  }

  #coordinatorAgentId() {
    const coordinators = [...this.agents.values()]
      .filter((agent) =>
        (agent?.role === 'coordinator' && !agent?.parentAgentId)
        || isCoordinatorIdentity(agent));
    return coordinators.find(({ agentId }) => agentId === 'aro')?.agentId
      ?? coordinators[0]?.agentId;
  }

  #knownSubagentTargets(event) {
    const candidates = subagentIdentityCandidates(event);
    const knownTargets = new Set();
    for (const candidate of candidates) {
      const target = this.subagentAliases.get(candidate)
        || (this.subagentChildren.has(candidate) ? candidate : undefined);
      if (target) knownTargets.add(target);
    }
    return knownTargets;
  }

  #rememberSubagent(event, agentId) {
    const explicitParentAgentId = eventParentAgentId(event, agentId);
    const existingParentAgentId =
      typeof this.agents.get(agentId)?.parentAgentId === 'string'
        ? this.agents.get(agentId).parentAgentId.trim()
        : '';
    const coordinatorId = this.#coordinatorAgentId();
    const parentAgentId = [
      explicitParentAgentId,
      existingParentAgentId,
      coordinatorId,
    ].find((candidate) =>
      typeof candidate === 'string'
      && candidate
      && candidate !== agentId);
    this.subagentChildren.add(agentId);
    this.subagentAliases.set(agentId, agentId);
    for (const candidate of subagentIdentityCandidates(event)) {
      if (candidate === parentAgentId) continue;
      if (
        !this.subagentAliases.has(candidate)
        || this.subagentAliases.get(candidate) === agentId
      ) {
        this.subagentAliases.set(candidate, agentId);
      }
    }
    return parentAgentId;
  }

  #resolveToolAgentIdentity(event) {
    const data = event?.data ?? {};
    const managementOperation = aroManagementOperationFromEvent(event);
    const knownTargets = this.#knownSubagentTargets(event);
    if (knownTargets.size > 1) return {};
    const knownSubagentId = this.#resolveSubagentIdentity(event);
    if (knownSubagentId) {
      return {
        agentId: knownSubagentId,
        parentAgentId: this.#rememberSubagent(event, knownSubagentId),
        isSubagent: true,
      };
    }

    const explicitSubagentId = [
      data.subagentId,
      data.subagent_id,
      data.agentId,
      data.agent_id,
      event?.subagentId,
      event?.subagent_id,
      data.childAgentId,
      data.child_agent_id,
      event?.childAgentId,
      event?.child_agent_id,
    ].find((value) => typeof value === 'string' && value.trim());
    const eventAgentId =
      typeof event?.agentId === 'string' ? event.agentId.trim() : '';
    if (explicitSubagentId) {
      const agentId = explicitSubagentId.trim();
      if (
        inferAgentRole({
          agentId,
          name: data.agentDisplayName || data.agentName || '',
          parentAgentId: eventParentAgentId(event, agentId),
        }) === 'coordinator'
      ) {
        return {
          agentId: this.#coordinatorAgentId() || agentId,
          isSubagent: false,
        };
      }
      if (
        agentId === eventAgentId
        && this.agents.has(agentId)
        && !this.subagentChildren.has(agentId)
      ) {
        return { agentId, isSubagent: false };
      }
      return {
        agentId,
        parentAgentId: this.#rememberSubagent(event, agentId),
        isSubagent: true,
      };
    }

    if (eventAgentId && this.agents.has(eventAgentId)) {
      return { agentId: eventAgentId, isSubagent: false };
    }
    if (eventAgentId) {
      if (
        inferAgentRole({
          agentId: eventAgentId,
          name: data.agentDisplayName || data.agentName || '',
          parentAgentId: eventParentAgentId(event, eventAgentId),
        }) === 'coordinator'
      ) {
        const coordinatorId = this.#coordinatorAgentId();
        if (coordinatorId) return { agentId: coordinatorId, isSubagent: false };
      }
      if (
        managementOperation
        && !eventExplicitlyIdentifiesSubagent(event)
      ) {
        return {
          agentId: this.#coordinatorAgentId() || 'aro',
          isSubagent: false,
        };
      }
      return {};
    }
    if (managementOperation) {
      return {
        agentId: this.#coordinatorAgentId() || 'aro',
        isSubagent: false,
      };
    }
    const coordinatorId = this.#coordinatorAgentId();
    return coordinatorId ? { agentId: coordinatorId, isSubagent: false } : {};
  }

  #setAgent(record, { explicitStage = record.source !== 'session-event' } = {}) {
    const previousUpdate = Date.parse(this.updatedAt);
    const now = new Date(Math.max(Date.now(), previousUpdate || 0)).toISOString();
    const existing = this.agents.get(record.agentId);
    if (
      this.sessionState === 'idle'
      && record.source === 'session-event'
      && record.status === 'running'
      && !isTerminalAgentStatus(existing?.status)
    ) {
      this.sessionState = 'running';
    }
    const inferredRole = inferAgentRole({
      agentId: record.agentId,
      name: record.name,
      parentAgentId: record.parentAgentId ?? existing?.parentAgentId,
    });
    const requestedRole =
      record.role ??
      existing?.role ??
      inferredRole;
    const role =
      (record.parentAgentId ?? existing?.parentAgentId) && requestedRole === 'coordinator'
        ? inferredRole
        : requestedRole;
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
    if (
      !isTerminalAgentStatus(next.status)
      && ['idle', 'completed', 'cancelled'].includes(this.sessionState)
    ) {
      next.status = this.sessionState;
      next.stage = deriveAgentStage(this.sessionState);
      next.completedAt = ['completed', 'cancelled'].includes(this.sessionState)
        ? next.completedAt || now
        : next.completedAt;
    }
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

  #synchronizeRootSessionModel(event, { clearIfMissing = false } = {}) {
    const model = explicitSessionAgentModel(event);
    if (model === undefined && !clearIfMissing) return;
    const coordinatorId = this.#coordinatorAgentId();
    if (!coordinatorId) return;
    const coordinator = this.agents.get(coordinatorId);
    if (!coordinator) return;
    if (model !== undefined && coordinator.model === model) return;
    if (model === undefined && !Object.hasOwn(coordinator, 'model')) return;
    const next = { ...coordinator };
    if (model === undefined) delete next.model;
    else next.model = model;
    this.#setAgent(next, { explicitStage: true });
  }

  #setSessionState(state, event, { newSession = false } = {}) {
    const normalized = normalizeSessionState(state);
    if (!normalized) return;
    this.#synchronizeRootSessionModel(event, { clearIfMissing: newSession });
    if (
      ['completed', 'cancelled'].includes(this.sessionState)
      && !['completed', 'cancelled'].includes(normalized)
    ) return;
    const timestamp = event?.timestamp || new Date().toISOString();
    this.sessionState = normalized;
    if (normalized === 'running') {
      this.updatedAt = timestamp;
      this.#notify();
      return;
    }
    for (const agent of [...this.agents.values()]) {
      if (agent.status !== 'running' && agent.status !== 'idle') continue;
      const terminal = normalized === 'completed' || normalized === 'cancelled';
      this.#setAgent({
        ...agent,
        status: normalized,
        stage: deriveAgentStage(normalized),
        task: normalized === 'cancelled'
          ? `Stopped ${agent.name || agent.agentId}`
          : agent.task,
        detail: normalized === 'cancelled'
          ? 'Session stopped'
          : agent.detail,
        source: agent.source || 'session-event',
        completedAt: terminal ? timestamp : undefined,
        updatedAt: timestamp,
      }, { explicitStage: true });
    }
    if (![...this.agents.values()].some((agent) =>
      agent.status === normalized && agent.updatedAt === timestamp)) {
      this.updatedAt = timestamp;
      this.#notify();
    }
  }

  #scheduleTerminalRemoval(agent) {
    const existingTimer = this.terminalTimers.get(agent.agentId);
    if (
      (agent?.role === 'coordinator' && !agent?.parentAgentId)
      || isCoordinatorIdentity(agent)
    ) {
      if (existingTimer) clearTimeout(existingTimer);
      this.terminalTimers.delete(agent.agentId);
      return;
    }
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
