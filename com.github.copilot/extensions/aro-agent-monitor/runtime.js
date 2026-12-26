import { logInternalError } from './monitor.js';

// Non-enumerable, like a native cause, so serializing the error cannot expose it.
function withCause(error, cause) {
  return Object.defineProperty(error, 'cause', {
    configurable: true,
    writable: true,
    value: cause,
  });
}

export function createCanvasRuntime({
  AgentMonitor,
  MonitorServer,
  CanvasError,
  title = 'Aro Agent Monitor',
  log = console.error,
}) {
  const instances = new Map();
  const openings = new Map();

  async function cleanup(opening) {
    opening.monitor.close();
    await opening.server.close();
  }

  function openingError(code, message, opening) {
    return opening.cancelled
      ? new CanvasError('monitor_open_cancelled', 'The local agent monitor was closed while opening.')
      : new CanvasError(code, message);
  }

  function openInstance({ instanceId, session }) {
    const existing = instances.get(instanceId);
    if (existing?.url) return Promise.resolve({ title, url: existing.url });
    const current = openings.get(instanceId);
    if (current) return current.promise;

    const monitor = new AgentMonitor();
    const opening = {
      cancelled: false,
      monitor,
      server: new MonitorServer(monitor),
      promise: undefined,
    };
    openings.set(instanceId, opening);

    opening.promise = (async () => {
      try {
        if (typeof monitor.seedCoordinator === 'function') {
          monitor.seedCoordinator();
        }
        await monitor.attachSession(session);
        if (opening.cancelled) {
          throw openingError('monitor_start_failed', '', opening);
        }

        const url = await opening.server.start();
        if (opening.cancelled) {
          throw openingError('monitor_start_failed', '', opening);
        }

        instances.set(instanceId, { monitor, server: opening.server, url });
        return { title, url };
      } catch (error) {
        await cleanup(opening);
        if (error instanceof CanvasError) throw error;
        if (!opening.cancelled) logInternalError('Monitor start failed', error, log);
        throw withCause(openingError(
          'monitor_start_failed',
          'The local agent monitor could not start.',
          opening,
        ), error);
      } finally {
        if (openings.get(instanceId) === opening) openings.delete(instanceId);
      }
    })();

    return opening.promise;
  }

  function getMonitor(instanceId) {
    const instance = instances.get(instanceId);
    if (!instance) {
      throw new CanvasError('monitor_not_open', 'Open the Aro Agent Monitor canvas first.');
    }
    return instance.monitor;
  }

  const actionHandlers = {
    update_agent_status: ({ instanceId, input }) => {
      try {
        return getMonitor(instanceId).report(input);
      } catch (error) {
        if (error instanceof CanvasError) throw error;
        throw withCause(
          new CanvasError('invalid_status', error.message || 'Invalid agent status.'),
          error,
        );
      }
    },
    refresh_status: ({ instanceId }) => getMonitor(instanceId).snapshot(),
  };

  async function onClose({ instanceId }) {
    const instance = instances.get(instanceId);
    if (instance) {
      instances.delete(instanceId);
      instance.monitor.close();
      await instance.server.close();
      return;
    }

    const opening = openings.get(instanceId);
    if (!opening) return;
    openings.delete(instanceId);
    opening.cancelled = true;
    opening.monitor.close();
    await opening.server.close();
    await opening.promise.catch(() => {});
  }

  return { actionHandlers, onClose, openInstance };
}

export function bindCanvasDeclarations({ canvases, createCanvas, runtime }) {
  return canvases.map((canvas) =>
    createCanvas({
      ...canvas,
      ...(canvas.actions
        ? {
            actions: canvas.actions.map((action) => {
              const handler = runtime.actionHandlers[action.name];
              if (!handler) throw new Error(`No action handler for canvas action: ${action.name}`);
              return { ...action, handler };
            }),
          }
        : {}),
      open: runtime.openInstance,
      onClose: runtime.onClose,
    }),
  );
}
