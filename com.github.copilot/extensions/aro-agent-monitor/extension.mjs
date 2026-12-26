import { CanvasError, createCanvas, joinSession } from '@github/copilot-sdk/extension';
import declaration from './extension.json' with { type: 'json' };
import { AgentMonitor } from './monitor.js';
import { bindCanvasDeclarations, createCanvasRuntime } from './runtime.js';
import { MonitorServer } from './server.js';

const runtime = createCanvasRuntime({ AgentMonitor, MonitorServer, CanvasError });

await joinSession({
  canvases: bindCanvasDeclarations({
    canvases: declaration.canvases,
    createCanvas,
    runtime,
  }),
});
