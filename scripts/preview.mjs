import { AgentMonitor, MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';

const DEFAULT_PREVIEW_PORT = 4173;
const DEFAULT_PREVIEW_FALLBACK_PORT = 4174;

function configuredPort(argument, environmentVariable, fallback) {
  const fromArg = process.argv.lastIndexOf(argument);
  const value =
    process.env[environmentVariable] ??
    (fromArg >= 0 ? process.argv[fromArg + 1] : undefined);
  const port = value === undefined ? fallback : Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${argument} must be an integer from 1 through 65535.`);
  }
  return port;
}

const preferredPort = configuredPort(
  '--port',
  'ARO_PREVIEW_PORT',
  DEFAULT_PREVIEW_PORT,
);
const fallbackPort = configuredPort(
  '--fallback-port',
  'ARO_PREVIEW_FALLBACK_PORT',
  DEFAULT_PREVIEW_FALLBACK_PORT,
);
const monitor = new AgentMonitor();
monitor.seedCoordinator();
let server;

async function shutdown(signal) {
  await server?.close();
  monitor.close();
  console.log(`Aro preview stopped (${signal}).`);
  process.exit(0);
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

try {
  const attempts = [preferredPort];
  if (fallbackPort !== preferredPort) attempts.push(fallbackPort);
  attempts.push(0);
  for (const [index, port] of attempts.entries()) {
    server = new MonitorServer(monitor, port, { liveReload: true });
    try {
      await server.start();
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || index === attempts.length - 1) throw error;
      await server.close();
      const nextPort = attempts[index + 1] || 0;
      console.log(
        `Aro preview port ${port} is occupied; retrying on ${
          nextPort === 0 ? 'an available temporary port' : `fallback port ${nextPort}`
        }.`,
      );
    }
  }
  const url = server.url;
  console.log(`Aro live preview ready at ${url}`);
  console.log('Watching aro-agent-monitor assets for HTML/CSS/JS changes.');
} catch (error) {
  await server?.close();
  monitor.close();
  console.error(error.message);
  process.exit(1);
}
