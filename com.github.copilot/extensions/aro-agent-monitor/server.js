// The loopback HTTP server behind the canvas: snapshot API, event stream, static
// assets, and preview tooling. Monitor state and event handling live in monitor.js.
import { createReadStream, readFileSync, watch } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { logInternalError, ValidationError } from './monitor.js';

const assetRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets');
const pluginManifest = JSON.parse(
  readFileSync(new URL('../../../plugin.json', import.meta.url), 'utf8'),
);
const pluginVersion =
  typeof pluginManifest.version === 'string' ? pluginManifest.version.trim() : '';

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
    this.pluginVersion = pluginVersion;
    // stderr by default: extension stdout is reserved for the host protocol.
    this.log = options.log || console.error;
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
      const isApi =
        /^\/(?:api|__preview\/api)\//.test(url.pathname)
        || url.pathname === '/__preview/events';
      // Local non-browser clients send no origin metadata. Assets stay reachable
      // by navigation, so fetch-site rules apply to API routes only.
      if (!this.#isSameOrigin(request, {
        requireMetadata: false,
        fetchSites: isApi ? ['same-origin', 'none'] : null,
      })) {
        sendJson(response, 403, { error: 'Monitor request must be same-origin.' });
        return;
      }
      if (request.method === 'GET' && url.pathname === '/api/state') {
        sendJson(response, 200, this.#snapshotWithVersion(this.monitor.snapshot()));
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
          sendJson(
            response,
            200,
            this.#snapshotWithVersion(this.monitor.report(await readJson(request))),
          );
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
      logInternalError('Monitor request failed', error, this.log);
      if (!response.headersSent) sendJson(response, 500, { error: 'Monitor request failed.' });
      else response.end();
    }
  }

  #snapshotWithVersion(snapshot) {
    return this.pluginVersion
      ? { ...snapshot, version: this.pluginVersion }
      : snapshot;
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
      if (!response.destroyed) {
        response.write(`data: ${JSON.stringify(this.#snapshotWithVersion(value))}\n\n`);
      }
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

  // The Host check blocks DNS rebinding; the rest rejects foreign browser origins.
  #isSameOrigin(request, { requireMetadata = true, fetchSites = ['same-origin'] } = {}) {
    const { origin: expectedOrigin, host: expectedHost } = new URL(this.url);
    if (request.headers.host !== expectedHost) return false;
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSites && fetchSite && !fetchSites.includes(fetchSite)) return false;
    const origin = request.headers.origin;
    if (
      origin !== undefined
      && origin !== expectedOrigin
      // A no-referrer policy can null the origin of a same-origin request.
      && !(origin === 'null' && fetchSite === 'same-origin')
    ) return false;
    if (!requireMetadata) return true;
    const referer = request.headers.referer;
    let refererOrigin;
    if (typeof referer === 'string') {
      try {
        refererOrigin = new URL(referer, expectedOrigin).origin;
      } catch {
        return false;
      }
    }
    return origin === expectedOrigin
      || fetchSite === 'same-origin'
      || refererOrigin === expectedOrigin;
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
      ['contract.js', 'contract.js'],
      ['robot-idle-sprites.png', 'robot-idle-sprites.png'],
      ['robot-task-executing-sprites.png', 'robot-task-executing-sprites.png'],
      ['robot-walking-north-sprites.png', 'robot-walking-north-sprites.png'],
      ['robot-walking-south-sprites.png', 'robot-walking-south-sprites.png'],
      ['robot-walking-east-sprites.png', 'robot-walking-east-sprites.png'],
      ['robot-walking-west-sprites.png', 'robot-walking-west-sprites.png'],
      ['robot-search-sprites.png', 'robot-search-sprites.png'],
      ['robot-read-inspect-sprites.png', 'robot-read-inspect-sprites.png'],
      ['robot-edit-implement-sprites.png', 'robot-edit-implement-sprites.png'],
      ['robot-terminal-command-sprites.png', 'robot-terminal-command-sprites.png'],
      ['robot-review-assess-sprites.png', 'robot-review-assess-sprites.png'],
      ['robot-attention-sprites.png', 'robot-attention-sprites.png'],
      ['robot-completed-sprites.png', 'robot-completed-sprites.png'],
      ['robot-failed-sprites.png', 'robot-failed-sprites.png'],
      ['robot-cancelled-sprites.png', 'robot-cancelled-sprites.png'],
      ['robot-materialize-sprites.png', 'robot-materialize-sprites.png'],
      ['robot-dematerialize-sprites.png', 'robot-dematerialize-sprites.png'],
      ['robot-recover-sprites.png', 'robot-recover-sprites.png'],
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
    // The native Copilot canvas embeds index.html; preview keeps its framing restriction.
    const isNativePage = !this.liveReload && fileName === 'index.html';
    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(fileName)] || 'application/octet-stream',
      'Content-Length': body === undefined ? info.size : Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; "
        + "object-src 'none'; base-uri 'none'"
        + (isNativePage ? '' : "; frame-ancestors 'none'"),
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
