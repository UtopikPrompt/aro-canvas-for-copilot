import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';

import {
  AgentMonitor,
  ValidationError,
  activityTextFromEvent,
  normalizeSessionState,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import { MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/server.js';

function redact(detail) {
  return validateStatusInput({ agentId: 'a', name: 'A', status: 'running', detail }).detail;
}

// node:http rather than fetch, which does not allow overriding Host.
function send(url, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest(new URL(path, url), { method, headers }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

test('redaction covers headers, prefixed and quoted keys, assignments, and URIs', () => {
  const cases = [
    ['Authorization: Bearer abc.def-123', 'Authorization: Bearer [redacted]'],
    ['Authorization Bearer abc123', 'Authorization Bearer [redacted]'],
    ['Authorization: Bearer Bearer abc123', 'Authorization: Bearer Bearer [redacted]'],
    ['authorization bearer "Bearer abc123"', 'authorization [redacted] "Bearer [redacted]'],
    ['-H "authorization: Basic dXNlcjpwYXNz"', '-H "authorization: Basic [redacted]"'],
    ['{"Authorization":"token ghp_abc"}', '{"Authorization":"token [redacted]"}'],
    ['Bearer token abc123', 'Bearer token [redacted]'],
    ['{"Bearer token":"abc123"}', '{"Bearer token":[redacted]}'],
    ['token: Bearer abc123', 'token: Bearer [redacted]'],
    ['GITHUB_TOKEN=ghp_abc run', 'GITHUB_TOKEN=[redacted] run'],
    ['_authToken=npm_abc', '_authToken=[redacted]'],
    ['//registry.example/:_auth=YWJj', '//registry.example/:_auth=[redacted]'],
    ['AWS_SECRET_ACCESS_KEY=abc/def', 'AWS_SECRET_ACCESS_KEY=[redacted]'],
    ['PGPASSWORD=abc MYSQL_PWD=def', 'PGPASSWORD=[redacted] MYSQL_PWD=[redacted]'],
    ['{"password":"two words","user":"sam"}', '{"password":[redacted],"user":"sam"}'],
    ['{"credentials": {"api_key": "abc"}}', '{"credentials": {"api_key": [redacted]}}'],
    [String.raw`{\"client_secret\":\"two words\"}`, String.raw`{\"client_secret\":[redacted]}`],
    ["DB_PASSWORD='two words' next", 'DB_PASSWORD=[redacted] next'],
    ['password="unterminated words', 'password=[redacted]'],
    ['--password "two words" now', '--password [redacted] now'],
    ['password : abc', 'password : [redacted]'],
    ['"password": token abc123', '"password": token [redacted]'],
    ['Authorization: Bearer token abc123', 'Authorization: Bearer token [redacted]'],
    ['postgres://admin:p@ss@db.local/app', 'postgres://admin:[redacted]@db.local/app'],
    ['redis://:abc@cache:6379', 'redis://:[redacted]@cache:6379'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(redact(input), expected, input);
    assert.equal(redact(expected), expected, `not stable: ${input}`);
  }
});

test('redaction covers quoted values that start with a delimiter', () => {
  const cases = [
    ['password=")abc123"', 'password=[redacted]'],
    ["password='}abc123'", 'password=[redacted]'],
    ['{"password":"]abc123"}', '{"password":[redacted]}'],
    ['password=";abc123" next', 'password=[redacted] next'],
    ['password=")abc123', 'password=[redacted]'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(redact(input), expected, input);
    assert.equal(redact(expected), expected, `not stable: ${input}`);
  }
  for (const text of [
    'console.log("password=")',
    'console.log("password=",value)',
    'line.split("password=")[1]',
  ]) {
    assert.equal(redact(text), text);
  }
});

test('redaction preserves sentinels and ordinary text', () => {
  for (const text of [
    'password=[redacted]',
    '{"password":"[redacted]"}',
    'Authorization: Bearer [redacted]',
    'The secretary approved token-utils.js',
    'Run pwd; PWD=/home/sam; max_tokens: 100; skip_auth: true',
    'grep "token:" src/app.js',
    'Open https://example.com:8080/docs?mail=a@b.test',
  ]) {
    assert.equal(redact(text), text);
  }
});

test('redaction stays fast on long adversarial input', () => {
  const started = performance.now();
  for (const prefix of ['token', 'password', 'bearer', 'authorization:', 'password=']) {
    activityTextFromEvent({ data: { detail: `${prefix}${' '.repeat(4000)}:x` } });
  }
  const monitor = new AgentMonitor();
  const handlers = {};
  monitor.attachSession({ on: (type, handler) => { handlers[type] = handler; } });
  // Failure text is redacted without a length limit, so matching must stay linear.
  for (const [index, error] of [
    `token${' '.repeat(100_000)}`,
    `password=\\"${'\\'.repeat(100_000)}`,
    'bearer '.repeat(20_000),
  ].entries()) {
    handlers['subagent.failed']({ data: { subagentId: `slow-${index}`, error } });
  }
  monitor.close();
  assert.ok(performance.now() - started < 2000);
});

test('activity is redacted before it is truncated', () => {
  const detail = `${'x'.repeat(470)} https://user:hunter2hunter2hunter2@example.com/`;
  const text = activityTextFromEvent({ data: { detail } });
  assert.ok(text.length <= 500);
  assert.doesNotMatch(text, /hunter2/);
});

test('follow-up reports keep existing role and domain unless explicitly changed', () => {
  const monitor = new AgentMonitor();
  const report = (extra) => monitor
    .report({ agentId: 'worker-1', name: 'Worker', status: 'running', ...extra })
    .agents.find((agent) => agent.agentId === 'worker-1');

  report({ role: 'judge', domain: 'Security' });
  const followUp = report({ task: 'Implement code changes' });
  assert.equal(followUp.role, 'judge');
  assert.equal(followUp.domain, 'Security');

  const changed = report({ role: 'specialist', domain: 'Data' });
  assert.equal(changed.role, 'specialist');
  assert.equal(changed.domain, 'Data');
  monitor.close();
});

test('MonitorServer rejects foreign Host and Origin on API and asset routes', async (t) => {
  const monitor = new AgentMonitor();
  const server = new MonitorServer(monitor, {
    liveReload: true,
    previewController: { state: () => ({ playing: false }) },
  });
  const url = await server.start();
  t.after(async () => {
    monitor.close();
    await server.close();
  });
  const { origin } = new URL(url);
  const report = JSON.stringify({ agentId: 'local-1', name: 'Local', status: 'running' });
  const post = (headers) => send(url, '/api/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: report,
  });

  for (const path of ['/api/state', '/api/events', '/__preview/events', '/', '/app.js']) {
    const rejected = await send(url, path, { headers: { Host: 'evil.example' } });
    assert.equal(rejected.status, 403, path);
    assert.doesNotMatch(rejected.text, /evil/);
  }
  for (const headers of [
    { Origin: 'http://evil.example' },
    { Origin: 'null' },
    { 'Sec-Fetch-Site': 'cross-site' },
    { 'Sec-Fetch-Site': 'same-site' },
  ]) {
    assert.equal((await send(url, '/api/state', { headers })).status, 403);
    assert.equal((await post(headers)).status, 403);
  }
  assert.equal(monitor.snapshot().agents.length, 0);

  assert.equal((await send(url, '/api/state')).status, 200);
  assert.equal((await send(url, '/api/state', { headers: { Origin: origin } })).status, 200);
  assert.equal((await post({})).status, 200);
  assert.equal(
    (await send(url, '/', { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status,
    200,
  );
  assert.equal((await send(url, '/__preview/api/state')).status, 403);
  assert.equal(
    (await send(url, '/__preview/api/state', {
      headers: { 'Sec-Fetch-Site': 'same-origin' },
    })).status,
    200,
  );
});

test('MonitorServer logs internal failures without secrets or request headers', async (t) => {
  const lines = [];
  const server = new MonitorServer({
    snapshot() {
      throw new Error('load failed', { cause: new Error('GITHUB_TOKEN=ghp_abc\nforged') });
    },
  }, { log: (line) => lines.push(line) });
  const url = await server.start();
  t.after(() => server.close());

  const failed = await send(url, '/api/state', { headers: { 'X-Hostile': 'hostile-value' } });
  assert.equal(failed.status, 500);
  assert.deepEqual(JSON.parse(failed.text), { error: 'Monitor request failed.' });
  assert.deepEqual(lines, [
    '[aro-agent-monitor] Monitor request failed: '
    + 'Error: load failed <- Error: GITHUB_TOKEN=[redacted] forged',
  ]);
});

test('status input validation rejects malformed reports and unknown fields', () => {
  assert.throws(
    () => validateStatusInput(null),
    (error) => error instanceof ValidationError && error.message === 'Input must be an object.',
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'agent/1',
      name: 'Agent',
      status: 'running',
    }),
    /unsupported characters/,
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'agent-1',
      name: 'Agent',
      status: 'paused',
    }),
    /status must be/,
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'agent-1',
      name: 'Agent',
      status: 'running',
      surprise: true,
    }),
    /Unknown field/,
  );
  assert.throws(
    () => validateStatusInput({
      agentId: 'same',
      parentAgentId: 'same',
      name: 'Agent',
      status: 'running',
    }),
    /different agent/,
  );
});

test('status input sanitizes strings, redacts activity, and infers behavior fields', () => {
  const value = validateStatusInput({
    agentId: ' agent-1 ',
    parentAgentId: ' aro ',
    name: '  Agent\u0007One  ',
    status: 'running',
    task: 'Inspect https://user:password@example.com/repo',
    detail: 'Bearer sk-secret-value',
  });

  assert.equal(value.agentId, 'agent-1');
  assert.equal(value.parentAgentId, 'aro');
  assert.equal(value.name, 'Agent One');
  assert.equal(value.status, 'running');
  assert.equal(value.role, 'specialist');
  assert.equal(value.stage, 'running');
  assert.match(value.task, /\[redacted\]/);
  assert.match(value.detail, /\[redacted\]/);
});

test('session state normalization accepts aliases and rejects unknown states', () => {
  assert.equal(normalizeSessionState('active'), 'running');
  assert.equal(normalizeSessionState({ state: 'canceled' }), 'cancelled');
  assert.equal(normalizeSessionState('stopped'), 'cancelled');
  assert.equal(normalizeSessionState('idle'), 'idle');
  assert.equal(normalizeSessionState('unknown'), '');
});

test('AgentMonitor reports, subscribes, snapshots, and closes terminal state', () => {
  const monitor = new AgentMonitor();
  monitor.seedCoordinator();

  const snapshots = [];
  const unsubscribe = monitor.subscribe((snapshot) => snapshots.push(snapshot));

  const running = monitor.report({
    agentId: 'research-1',
    name: 'Research Agent',
    status: 'running',
    task: 'Investigate behavior',
  });
  assert.equal(running.runningCount, 1);
  assert.equal(running.flow.running, 1);
  assert.equal(running.agents.find((agent) => agent.agentId === 'research-1').role, 'specialist');
  assert.equal(Object.hasOwn(running, 'operationalSafety'), false);

  const completed = monitor.report({
    agentId: 'research-1',
    name: 'Research Agent',
    status: 'completed',
  });
  assert.equal(completed.runningCount, 0);
  assert.equal(completed.flow.done, 1);
  assert.equal(completed.agents.find((agent) => agent.agentId === 'research-1').completedAt !== undefined, true);
  assert.ok(snapshots.length >= 3);

  unsubscribe();
  monitor.close();
});
