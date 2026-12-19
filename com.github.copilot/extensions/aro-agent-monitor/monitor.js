import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const assetRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets');
const allowedStatuses = new Set(['running', 'idle', 'completed', 'failed', 'cancelled']);
const limitation =
  'Live session events are authoritative only from the moment the monitor opens. This host exposes no authoritative live-agent registry for older or cross-session agents; reported statuses are labelled separately.';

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

export function validateStatusInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ValidationError('Input must be an object.');
  }

  const knownKeys = new Set(['agentId', 'name', 'status', 'task', 'model', 'detail']);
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

  return {
    agentId,
    name: cleanString(input.name, 'name', 120, { required: true }),
    status: input.status,
    task: cleanString(input.task, 'task', 500),
    model: cleanString(input.model, 'model', 160),
    detail: cleanString(input.detail, 'detail', 500),
  };
}

export class AgentMonitor {
  constructor() {
    this.agents = new Map();
    this.listeners = new Set();
    this.updatedAt = new Date().toISOString();
    this.unsubscribeSession = undefined;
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
        this.#setAgent({
          agentId,
          name: data.agentDisplayName || data.agentName || 'Agent',
          status: 'running',
          task: undefined,
          model: data.model,
          detail: data.agentDescription,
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
          this.#setAgent({
            ...existing,
            agentId,
            name: data.agentDisplayName || data.agentName || existing?.name || 'Agent',
            status: data.cancelled ? 'cancelled' : status,
            model: data.model || existing?.model,
            detail:
              data.error ||
              (data.durationMs !== undefined
                ? `Finished in ${data.durationMs} ms.`
                : existing?.detail),
            source: 'session-event',
            completedAt: event.timestamp || new Date().toISOString(),
          });
        });
      }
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
    this.#setAgent(record);
    return this.snapshot();
  }

  snapshot() {
    const rank = (status) => (status === 'running' ? 0 : status === 'idle' ? 1 : 2);
    const agents = [...this.agents.values()].sort(
      (left, right) =>
        rank(left.status) - rank(right.status) ||
        (right.updatedAt || '').localeCompare(left.updatedAt || ''),
    );
    return {
      limitation,
      updatedAt: this.updatedAt,
      runningCount: agents.filter((agent) => agent.status === 'running').length,
      agents,
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  close() {
    this.unsubscribeSession?.();
    this.unsubscribeSession = undefined;
    this.listeners.clear();
  }

  #setAgent(record) {
    const now = new Date().toISOString();
    const next = { ...record, updatedAt: now };
    this.agents.set(next.agentId, next);
    this.updatedAt = now;
    this.#notify();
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
  constructor(monitor) {
    this.monitor = monitor;
    this.server = undefined;
    this.url = undefined;
    this.clients = new Set();
  }

  async start() {
    if (this.server) return this.url;
    const server = createServer((request, response) => this.#handle(request, response));
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Failed to bind monitor server.');
    this.server = server;
    this.url = `http://127.0.0.1:${address.port}/`;
    return this.url;
  }

  async close() {
    for (const client of this.clients) client.end();
    this.clients.clear();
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

  async #serveAsset(pathname, method, response) {
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const files = new Map([
      ['index.html', 'index.html'],
      ['styles.css', 'styles.css'],
      ['app.js', 'app.js'],
      ['office.js', 'office.js'],
      ['ui-state.js', 'ui-state.js'],
    ]);
    const fileName = files.get(relative);
    if (!fileName) {
      sendJson(response, 404, { error: 'Not found.' });
      return;
    }
    const filePath = path.join(assetRoot, fileName);
    const info = await stat(filePath);
    const contentTypes = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
    };
    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(fileName)] || 'application/octet-stream',
      'Content-Length': info.size,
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
    createReadStream(filePath).pipe(response);
  }
}
