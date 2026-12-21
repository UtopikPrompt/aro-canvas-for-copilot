import { CanvasError, createCanvas, joinSession } from '@github/copilot-sdk/extension';
import declaration from './extension.json' with { type: 'json' };
import { AgentMonitor, MonitorServer } from './monitor.js';
import { bindCanvasDeclarations, createCanvasRuntime } from './runtime.js';

const runtime = createCanvasRuntime({ AgentMonitor, MonitorServer, CanvasError });

await joinSession({
  canvases: bindCanvasDeclarations({
    canvases: declaration.canvases,
    createCanvas,
    runtime,
  }),
});
