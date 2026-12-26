import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { register } from 'node:module';

import declaration from '../com.github.copilot/extensions/aro-agent-monitor/extension.json' with { type: 'json' };
import {
  AGENT_DOMAINS,
} from '../com.github.copilot/extensions/aro-agent-monitor/assets/contract.js';
import {
  AgentMonitor,
  ValidationError,
  validateStatusInput,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import {
  bindCanvasDeclarations,
  createCanvasRuntime,
} from '../com.github.copilot/extensions/aro-agent-monitor/runtime.js';
import { MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/server.js';
import { SimulatedAroSession } from '../scripts/preview.mjs';

// The Copilot host supplies @github/copilot-sdk and it is not installed here.
// Only that boundary is replaced; everything behind it is production code.
const sdkUrl = `data:text/javascript,${encodeURIComponent(`
  export const joined = [];
  export class CanvasError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  export const createCanvas = (canvas) => canvas;
  export async function joinSession(options) { joined.push(options); }
`)}`;
register(`data:text/javascript,${encodeURIComponent(`
  export async function resolve(specifier, context, nextResolve) {
    return specifier === '@github/copilot-sdk/extension'
      ? { url: ${JSON.stringify(sdkUrl)}, shortCircuit: true }
      : nextResolve(specifier, context);
  }
`)}`);

const sdk = await import('@github/copilot-sdk/extension');
await import('../com.github.copilot/extensions/aro-agent-monitor/extension.mjs');

// The runtime owns its servers, so one that onClose fails to stop cannot be closed
// from here. Fail instead of hanging; the unref'ed timer never delays a clean exit.
after(() => {
  setTimeout(() => process.exit(1), 5000).unref();
});

function get(url, requestPath, onResponse) {
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest(new URL(requestPath, url), { agent: false }, (response) => {
      response.setEncoding('utf8');
      onResponse(response, resolve);
      response.on('error', reject);
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
}

const getJson = (url, requestPath) => get(url, requestPath, (response, resolve) => {
  let text = '';
  response.on('data', (chunk) => { text += chunk; });
  response.on('end', () => resolve(JSON.parse(text)));
});

// Resolves once the stream is connected; `ended` settles when the server ends it.
const watchStream = (url, requestPath) => get(url, requestPath, (response, resolve) => {
  const ended = new Promise((done) => response.on('end', done));
  response.once('data', () => resolve({ ended }));
});

test('extension joins the session once with every declared canvas bound', () => {
  assert.equal(sdk.joined.length, 1);
  const { canvases } = sdk.joined[0];
  assert.equal(canvases.length, declaration.canvases.length);

  for (const [index, declared] of declaration.canvases.entries()) {
    const { actions, open, onClose, ...metadata } = canvases[index];
    const { actions: declaredActions, ...declaredMetadata } = declared;
    assert.deepEqual(metadata, declaredMetadata);
    assert.equal(typeof open, 'function');
    assert.equal(typeof onClose, 'function');
    assert.deepEqual(actions.map(({ handler, ...action }) => action), declaredActions);
    for (const action of actions) assert.equal(typeof action.handler, 'function', action.name);
  }
});

test('bound canvas serves session activity and actions from open to close', { timeout: 10_000 }, async (t) => {
  const [canvas] = sdk.joined[0].canvases;
  const handler = (name) => canvas.actions.find((action) => action.name === name).handler;
  const update = handler('update_agent_status');
  const refresh = handler('refresh_status');
  const session = new SimulatedAroSession({ loop: false });
  const instanceId = 'extension-test';
  t.after(async () => {
    await canvas.onClose({ instanceId });
    session.close();
  });
  const notOpen = (error) =>
    error instanceof sdk.CanvasError && error.code === 'monitor_not_open';
  const agentIds = (snapshot) => snapshot.agents.map(({ agentId }) => agentId).sort();

  assert.throws(() => refresh({ instanceId }), notOpen);
  const opened = await canvas.open({ instanceId, session });
  assert.equal(opened.title, 'Aro Agent Monitor');
  assert.match(opened.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.deepEqual(await canvas.open({ instanceId, session }), opened);

  session.emit('subagent.started', {
    data: { agentId: 'from-session', agentDisplayName: 'Session agent' },
  });
  update({ instanceId, input: { agentId: 'from-action', name: 'Reported', status: 'running' } });

  const expected = ['aro', 'from-action', 'from-session'];
  assert.deepEqual(agentIds(refresh({ instanceId })), expected);
  assert.deepEqual(agentIds(await getJson(opened.url, '/api/state')), expected);
  assert.throws(
    () => update({ instanceId, input: {} }),
    (error) => error instanceof sdk.CanvasError
      && error.code === 'invalid_status'
      && error.cause instanceof ValidationError,
  );

  const stream = await watchStream(opened.url, '/api/events');
  await canvas.onClose({ instanceId });
  await stream.ended;
  assert.equal(session.listeners.size, 0);
  assert.throws(() => refresh({ instanceId }), notOpen);
});

test('declared status schema matches what the monitor accepts', () => {
  const { inputSchema } = declaration.canvases[0].actions
    .find((action) => action.name === 'update_agent_status');
  const valid = { agentId: 'agent-1', name: 'Agent', status: 'running' };

  assert.deepEqual(inputSchema.required, Object.keys(valid));
  for (const field of inputSchema.required) {
    const input = { ...valid };
    delete input[field];
    assert.throws(() => validateStatusInput(input), ValidationError, field);
  }
  assert.equal(inputSchema.additionalProperties, false);
  assert.throws(() => validateStatusInput({ ...valid, undeclared: 'x' }), /Unknown field/);

  for (const [field, rule] of Object.entries(inputSchema.properties)) {
    const validate = (value) => validateStatusInput({ ...valid, [field]: value });
    if (rule.enum) {
      for (const value of rule.enum) assert.doesNotThrow(() => validate(value), `${field}=${value}`);
      assert.throws(() => validate('undeclared'), ValidationError, field);
      continue;
    }
    assert.doesNotThrow(() => validate('x'.repeat(rule.maxLength)), field);
    assert.throws(() => validate('x'.repeat(rule.maxLength + 1)), ValidationError, field);
    if (rule.minLength) assert.throws(() => validate(''), ValidationError, field);
  }
  assert.deepEqual(inputSchema.properties.domain.enum, [...AGENT_DOMAINS]);
});

test('binding rejects a declared action that has no runtime handler', () => {
  const runtime = createCanvasRuntime({
    AgentMonitor,
    MonitorServer,
    CanvasError: sdk.CanvasError,
  });
  assert.throws(
    () => bindCanvasDeclarations({
      canvases: [{ id: 'canvas', actions: [{ name: 'missing_action' }] }],
      createCanvas: (canvas) => canvas,
      runtime,
    }),
    /No action handler for canvas action: missing_action/,
  );
});
