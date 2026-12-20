import { AgentMonitor, MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';

function previewPort() {
  const fromArg = process.argv.indexOf('--port');
  const value = fromArg >= 0 ? process.argv[fromArg + 1] : process.env.PREVIEW_PORT;
  const port = value === undefined ? 4173 : Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Preview port must be an integer from 1 through 65535.');
  }
  return port;
}

const monitor = new AgentMonitor();
monitor.seedCoordinator();
const server = new MonitorServer(monitor, previewPort(), { liveReload: true });

async function shutdown(signal) {
  await server.close();
  monitor.close();
  console.log(`Aro preview stopped (${signal}).`);
  process.exit(0);
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

try {
  const url = await server.start();
  console.log(`Aro live preview ready at ${url}`);
  console.log('Watching aro-agent-monitor assets for HTML/CSS/JS changes.');
} catch (error) {
  await server.close();
  monitor.close();
  console.error(error.message);
  process.exit(1);
}
