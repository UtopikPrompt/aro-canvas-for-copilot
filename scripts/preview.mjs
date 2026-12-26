import { pathToFileURL } from 'node:url';
import path from 'node:path';
import {
  AgentMonitor,
  TERMINAL_RETENTION_MS,
} from '../com.github.copilot/extensions/aro-agent-monitor/monitor.js';
import { MonitorServer } from '../com.github.copilot/extensions/aro-agent-monitor/server.js';

export const DEFAULT_PREVIEW_PORT = 4173;
export const DEFAULT_PREVIEW_FALLBACK_PORT = 4174;
export const DEFAULT_PREVIEW_DURATION_MS = 24000;
export const DEFAULT_PREVIEW_INTERVAL_MS = 1000;

const planner = {
  agentId: 'planner-01',
  agentDisplayName: 'Aro · Project Planner',
  agentDescription: 'Turns the request into an implementation and validation plan',
  model: 'GPT-5.2',
  domain: 'Architecture',
};
const implementer = {
  agentId: 'implementer-01',
  agentDisplayName: 'Aro · Implementation Specialist',
  agentDescription: 'Implements the planned preview behavior',
  model: 'GPT-5.2-Codex',
  domain: 'Code',
};
const validator = {
  agentId: 'validator-01',
  agentDisplayName: 'Aro · Validation Specialist',
  agentDescription: 'Runs lint, validation, and API smoke checks',
  model: 'Claude Sonnet 4.5',
  domain: 'Research',
};
const securityAuditor = {
  agentId: 'security-auditor-01',
  agentDisplayName: 'Aro · Security Auditor',
  agentDescription: 'Checks the simulated change for unsafe behavior',
  model: 'Gemini 3 Pro',
  domain: 'Security',
};
const judge = {
  agentId: 'quality-judge-01',
  agentDisplayName: 'Quality Judge',
  agentDescription: 'Reviews the completed work and the failed audit',
  model: 'GPT-5.2',
  domain: 'Business',
};

function statusStep(agent, extra = {}) {
  return {
    type: 'agent.status',
    weight: 1,
    data: {
      agentId: agent.agentId,
      parentAgentId: 'aro-coordinator',
      name: agent.agentDisplayName,
      status: 'running',
      role: 'specialist',
      task: agent.agentDescription,
      model: agent.model,
      domain: agent.domain,
      detail: agent.agentDescription,
      ...extra,
    },
  };
}

function toolActivityPair(agent, {
  toolName,
  toolCallId,
  description,
  weight = 1,
  success = true,
  durationMs,
  ...input
}) {
  const startData = {
    agentId: agent.agentId,
    toolName,
    toolCallId,
    description,
    model: agent.model,
    ...input,
  };
  const completeData = {
    ...startData,
    success,
    ...(durationMs !== undefined ? { durationMs } : {}),
  };
  return [
    {
      type: 'tool.execution_start',
      weight,
      agentId: agent.agentId,
      data: startData,
    },
    {
      type: 'tool.execution_complete',
      weight,
      agentId: agent.agentId,
      data: completeData,
    },
  ];
}

export const previewScenario = Object.freeze([
  {
    type: 'agent.status',
    weight: 0,
    data: {
      agentId: 'aro-coordinator',
      name: 'Aro',
      status: 'running',
      role: 'coordinator',
      stage: 'route',
      task: 'Starting the simulated project',
      model: 'GPT-5.2',
      detail: 'Routing the request to specialist agents',
    },
  },
  statusStep(planner, {
    stage: 'dispatch',
    task: 'Dispatching project planning',
    detail: 'Inspecting the existing preview, monitor API, and UI contract',
  }),
  { type: 'subagent.started', weight: 1, agentId: planner.agentId, data: planner },
  {
    type: 'tool.execution_start',
    weight: 2,
    agentId: planner.agentId,
    data: {
      agentId: planner.agentId,
      toolName: 'rg',
      toolCallId: 'planner-search-preview',
      path: 'scripts/preview.mjs',
      description: 'Mapping the current preview lifecycle and monitor APIs',
      model: planner.model,
    },
  },
  {
    type: 'tool.execution_complete',
    weight: 1,
    agentId: planner.agentId,
    data: {
      agentId: planner.agentId,
      toolName: 'rg',
      toolCallId: 'planner-search-preview',
      path: 'scripts/preview.mjs',
      description: 'Mapped preview lifecycle, scenario weights, and monitor event handling',
      model: planner.model,
      success: true,
      durationMs: 520,
    },
  },
  ...toolActivityPair(planner, {
    toolName: 'view',
    toolCallId: 'planner-review-contract',
    description: 'Reading monitor activity history and card rendering contract',
    weight: 1,
    path: 'com.github.copilot/extensions/aro-agent-monitor/monitor.js',
    durationMs: 680,
  }),
  {
    type: 'subagent.completed',
    weight: 1,
    agentId: planner.agentId,
    data: { ...planner, durationMs: 4800, result: 'Implementation plan ready' },
  },
  statusStep(implementer, {
    stage: 'dispatch',
    task: 'Dispatching implementation',
    detail: 'Preparing a preview-only simulation driver',
  }),
  { type: 'subagent.started', weight: 1, agentId: implementer.agentId, data: implementer },
  {
    type: 'tool.execution_start',
    weight: 2,
    agentId: implementer.agentId,
    data: {
      agentId: implementer.agentId,
      toolName: 'apply_patch',
      toolCallId: 'implementer-edit-preview',
      path: 'scripts/preview.mjs',
      description: 'Building the deterministic preview scenario',
      model: implementer.model,
    },
  },
  {
    type: 'tool.execution_complete',
    weight: 1,
    agentId: implementer.agentId,
    data: {
      agentId: implementer.agentId,
      toolName: 'apply_patch',
      toolCallId: 'implementer-edit-preview',
      path: 'scripts/preview.mjs',
      description: 'Added the preview-only scenario steps and simulator helper',
      model: implementer.model,
      success: true,
      durationMs: 740,
    },
  },
  ...toolActivityPair(implementer, {
    toolName: 'rg',
    toolCallId: 'implementer-search-events',
    description: 'Searching established read, edit, search, and terminal activity formats',
    weight: 1,
    pattern: 'activityKindFromEvent|appendActivityHistory',
    path: 'com.github.copilot/extensions/aro-agent-monitor',
    durationMs: 610,
  }),
  statusStep(validator, {
    stage: 'dispatch',
    task: 'Dispatching validation',
    detail: 'Preparing validation and API transition checks',
  }),
  { type: 'subagent.started', weight: 1, agentId: validator.agentId, data: validator },
  statusStep(securityAuditor, {
    stage: 'review',
    task: 'Auditing preview isolation',
    detail: 'Confirming simulation behavior cannot reach the production canvas',
  }),
  { type: 'subagent.started', weight: 1, agentId: securityAuditor.agentId, data: securityAuditor },
  ...toolActivityPair(securityAuditor, {
    toolName: 'rg',
    toolCallId: 'security-audit-isolation',
    description: 'Analyzing production and preview event boundaries for isolation risks',
    weight: 1,
    pattern: 'preview|production|attachSession',
    path: 'scripts/preview.mjs com.github.copilot/extensions/aro-agent-monitor',
    durationMs: 820,
  }),
  ...toolActivityPair(securityAuditor, {
    toolName: 'view',
    toolCallId: 'security-review-boundary',
    description: 'Reviewing the preview server event boundary and simulator-only reset path',
    weight: 1,
    path: 'scripts/preview.mjs',
    durationMs: 640,
  }),
  {
    type: 'subagent.completed',
    weight: 1,
    agentId: implementer.agentId,
    data: { ...implementer, durationMs: 6200, result: 'Preview simulator implemented' },
  },
  {
    type: 'subagent.failed',
    weight: 1,
    agentId: securityAuditor.agentId,
    data: {
      ...securityAuditor,
      durationMs: 3900,
      error: 'Synthetic dependency audit failed; isolation still requires judge review',
    },
  },
  {
    type: 'tool.execution_start',
    weight: 2,
    agentId: validator.agentId,
    data: {
      agentId: validator.agentId,
      toolName: 'powershell',
      toolCallId: 'validator-run-checks',
      command: 'npm run lint && npm run validate',
      description: 'Running lint, validation, and state smoke checks',
      model: validator.model,
    },
  },
  {
    type: 'tool.execution_complete',
    weight: 1,
    agentId: validator.agentId,
    data: {
      agentId: validator.agentId,
      toolName: 'powershell',
      toolCallId: 'validator-run-checks',
      command: 'npm run lint && npm run validate',
      description: 'Running lint, validation, and state smoke checks',
      model: validator.model,
      success: true,
      durationMs: 4300,
    },
  },
  ...toolActivityPair(validator, {
    toolName: 'rg',
    toolCallId: 'validator-inspect-tests',
    description: 'Checking preview scenario assertions and monitor history tests',
    weight: 1,
    pattern: 'previewScenario|ACTIVITY_HISTORY_LIMIT',
    path: 'test scripts',
    durationMs: 560,
  }),
  {
    type: 'subagent.completed',
    weight: 1,
    agentId: validator.agentId,
    data: { ...validator, durationMs: 5400, result: 'Validation checks passed' },
  },
  {
    type: 'agent.status',
    weight: 1,
    data: {
      agentId: judge.agentId,
      parentAgentId: 'aro-coordinator',
      name: judge.agentDisplayName,
      status: 'running',
      role: 'judge',
      stage: 'review',
      task: 'Reviewing project outcome',
      model: judge.model,
      detail: 'Inspecting successful checks and the simulated failed audit',
    },
  },
  { type: 'subagent.started', weight: 1, agentId: judge.agentId, data: judge },
  {
    type: 'tool.execution_start',
    weight: 2,
    agentId: judge.agentId,
    data: {
      agentId: judge.agentId,
      toolName: 'view',
      toolCallId: 'judge-review-evidence',
      path: 'scripts/preview.mjs',
      description: 'Reviewing the final preview-only changes and evidence',
      model: judge.model,
    },
  },
  {
    type: 'tool.execution_complete',
    weight: 1,
    agentId: judge.agentId,
    data: {
      agentId: judge.agentId,
      toolName: 'view',
      toolCallId: 'judge-review-evidence',
      path: 'scripts/preview.mjs',
      description: 'Reviewed preview-only changes, scenario outcomes, and validation evidence',
      model: judge.model,
      success: true,
      durationMs: 480,
    },
  },
  ...toolActivityPair(judge, {
    toolName: 'rg',
    toolCallId: 'judge-review-acceptance',
    description: 'Checking the requested three-line display against preview assertions and limits',
    weight: 1,
    pattern: 'agentCardSummary|entries.slice|ACTIVITY_HISTORY_LIMIT',
    path: 'test com.github.copilot/extensions/aro-agent-monitor',
    durationMs: 590,
  }),
  {
    type: 'subagent.completed',
    weight: 1,
    agentId: judge.agentId,
    data: { ...judge, durationMs: 4100, result: 'Approved with the simulated audit noted' },
  },
  {
    type: 'agent.status',
    weight: 1,
    data: {
      agentId: 'aro-coordinator',
      name: 'Aro',
      status: 'running',
      role: 'coordinator',
      stage: 'review',
      task: 'Reviewing specialist outcomes',
      model: 'GPT-5.2',
      detail: 'Consolidating successful delivery, validation, and audit evidence',
    },
  },
  {
    type: 'subagent.completed',
    weight: 1,
    agentId: 'aro-coordinator',
    data: {
      agentDisplayName: 'Aro',
      agentDescription: 'Coordinated the simulated project',
      model: 'GPT-5.2',
      durationMs: 24000,
      result: 'Simulated Aro project completed',
    },
  },
]);

export const previewScenarios = Object.freeze({
  'happy-path': previewScenario,
  'failure-path': Object.freeze([
    {
      type: 'agent.status',
      weight: 1,
      data: {
        agentId: 'aro-coordinator',
        name: 'Aro',
        status: 'running',
        role: 'coordinator',
        stage: 'route',
        task: 'Starting failure-path simulation',
        model: 'GPT-5.2',
        detail: 'Routing a dependency failure for preview',
      },
    },
    statusStep(implementer, {
      task: 'Dispatching risky implementation',
      detail: 'Simulating an implementation that fails validation',
    }),
    { type: 'subagent.started', weight: 1, agentId: implementer.agentId, data: implementer },
    {
      type: 'tool.execution_start',
      weight: 2,
      agentId: implementer.agentId,
      data: {
        agentId: implementer.agentId,
        toolName: 'apply_patch',
        toolCallId: 'failure-implementer-edit',
        path: 'scripts/failing-example.mjs',
        description: 'Applying a deliberately failing preview change',
        model: implementer.model,
      },
    },
    {
      type: 'tool.execution_complete',
      weight: 1,
      agentId: implementer.agentId,
      data: {
        agentId: implementer.agentId,
        toolName: 'apply_patch',
        toolCallId: 'failure-implementer-edit',
        path: 'scripts/failing-example.mjs',
        description: 'The simulated change failed validation',
        model: implementer.model,
        success: false,
        durationMs: 430,
      },
    },
    ...toolActivityPair(implementer, {
      toolName: 'view',
      toolCallId: 'failure-implementer-inspect',
      description: 'Inspecting the simulated failing change and dependency boundary',
      weight: 1,
      path: 'scripts/failing-example.mjs',
      durationMs: 390,
    }),
    {
      type: 'subagent.failed',
      weight: 1,
      agentId: implementer.agentId,
      data: {
        ...implementer,
        durationMs: 2500,
        error: 'Preview validation intentionally failed',
      },
    },
    statusStep(validator, {
      stage: 'review',
      task: 'Confirming failure path',
      detail: 'Capturing the simulated validation failure',
    }),
    { type: 'subagent.started', weight: 1, agentId: validator.agentId, data: validator },
    ...toolActivityPair(validator, {
      toolName: 'powershell',
      toolCallId: 'failure-validator-confirm',
      description: 'Running the simulated validation command and capturing failure evidence',
      weight: 1,
      command: 'npm test -- scripts/failing-example.mjs',
      durationMs: 900,
      success: false,
    }),
    {
      type: 'subagent.completed',
      weight: 1,
      agentId: validator.agentId,
      data: { ...validator, durationMs: 1200, result: 'Failure path confirmed' },
    },
    {
      type: 'subagent.failed',
      weight: 1,
      agentId: 'aro-coordinator',
      data: {
        agentDisplayName: 'Aro',
        durationMs: 6000,
        error: 'Project stopped after the simulated failure',
      },
    },
  ]),
  'all-idle': Object.freeze([
    ...[
      ['aro-coordinator', 'Aro'],
      ['planner-01', 'Architecture'],
      ['implementer-01', 'Code'],
      ['validator-01', 'Research'],
    ]
      .map(([agentId, domain], index) => ({
        type: 'agent.status',
        weight: 1,
        data: {
          agentId,
          ...(agentId === 'aro-coordinator'
            ? {}
            : { parentAgentId: 'aro-coordinator' }),
          name: agentId === 'aro-coordinator' ? 'Aro' : `Idle Agent ${index}`,
          status: 'idle',
          role: agentId === 'aro-coordinator' ? 'coordinator' : 'specialist',
          stage: 'dispatch',
          task: 'Waiting for work',
          detail: 'All-idle preview scenario',
          domain: index === 0 ? 'General' : domain,
        },
      })),
  ]),
});

function finiteNonNegative(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  return number;
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

export class SimulatedAroSession {
  constructor({
    duration = DEFAULT_PREVIEW_DURATION_MS,
    interval = DEFAULT_PREVIEW_INTERVAL_MS,
    timeScale = 1,
    loop = true,
    speed = 1,
    scenario = 'happy-path',
    log = () => {},
  } = {}) {
    this.duration = finiteNonNegative(duration, 'duration');
    this.interval = finiteNonNegative(interval, 'interval');
    this.timeScale = finiteNonNegative(timeScale, 'timeScale');
    this.loop = Boolean(loop);
    this.speed = this.#validatedSpeed(speed);
    this.scenario = this.#validatedScenario(scenario);
    this.log = log;
    this.listeners = new Map();
    this.waits = new Set();
    this.closed = false;
    this.started = false;
    this.playing = true;
    this.index = 0;
    this.cycles = 0;
    this.timer = undefined;
    this.waitingAfterCycle = false;
    this.firstCompletion = deferred();
    this.completion = this.firstCompletion.promise;
  }

  on(type, listener) {
    if (this.closed) return () => {};
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.listeners.delete(type);
    };
  }

  emit(type, event) {
    if (this.closed) return false;
    const listeners = this.listeners.get(type);
    if (!listeners?.size) return false;
    for (const listener of [...listeners]) listener(event);
    return true;
  }

  start() {
    if (this.started) return this;
    this.started = true;
    if (this.playing) this.#advance();
    return this;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.pause();
    this.waits.clear();
    this.listeners.clear();
  }

  play() {
    if (this.closed || this.playing) return this.state();
    this.playing = true;
    this.started = true;
    if (this.waitingAfterCycle) {
      this.waitingAfterCycle = false;
      this.#beginNextCycle();
    } else {
      this.#schedule(0);
    }
    return this.state();
  }

  pause() {
    this.playing = false;
    this.#clearTimer();
    return this.state();
  }

  step() {
    this.pause();
    this.started = true;
    this.#advance();
    return this.state();
  }

  restart() {
    this.#clearTimer();
    this.#resetPosition();
    this.emit('simulation.reset', {});
    if (this.playing) this.#schedule(0);
    return this.state();
  }

  reset() {
    this.pause();
    this.#resetPosition();
    this.emit('simulation.reset', {});
    return this.state();
  }

  setSpeed(speed) {
    this.speed = this.#validatedSpeed(speed);
    if (this.playing) {
      this.#clearTimer();
      this.#schedule(0);
    }
    return this.state();
  }

  setLoop(loop) {
    if (typeof loop !== 'boolean') throw new Error('loop must be a boolean.');
    this.loop = loop;
    if (!loop && this.waitingAfterCycle) {
      this.#clearTimer();
      this.playing = false;
    }
    return this.state();
  }

  setScenario(scenario) {
    this.scenario = this.#validatedScenario(scenario);
    this.restart();
    return this.state();
  }

  state() {
    return {
      playing: this.playing,
      step: this.index,
      totalSteps: previewScenarios[this.scenario].length,
      speed: this.speed,
      loop: this.loop,
      scenario: this.scenario,
      scenarios: Object.keys(previewScenarios),
      cycles: this.cycles,
    };
  }

  #advance() {
    if (this.closed) return;
    let scenario = previewScenarios[this.scenario];
    if (this.index >= scenario.length) {
      if (this.waitingAfterCycle) {
        this.#beginNextCycle();
      } else {
        this.#completeCycle();
        return;
      }
      const nextScenario = previewScenarios[this.scenario];
      if (!nextScenario.length) return;
      scenario = nextScenario;
    }
    if (this.index === 0) {
      this.cycles += 1;
      this.log(`Aro preview simulation cycle ${this.cycles} started (${this.scenario}).`);
    }
    const step = scenario[this.index];
    this.index += 1;
    this.emit(step.type, {
      ...step,
      timestamp: new Date().toISOString(),
      data: { ...step.data },
    });
    if (this.index >= scenario.length) {
      this.#completeCycle();
      return;
    }
    if (this.playing) {
      const delay = this.#stepDelay(scenario, scenario[this.index]);
      if (delay === 0) this.#advance();
      else this.#schedule(delay);
    }
  }

  #completeCycle() {
    this.firstCompletion.resolve();
    this.log(`Aro preview simulation cycle ${this.cycles} completed.`);
    if (!this.loop) {
      this.playing = false;
      return;
    }
    this.waitingAfterCycle = true;
    if (this.playing) {
      const delay = TERMINAL_RETENTION_MS + (this.interval * this.timeScale / this.speed);
      this.#schedule(delay, () => {
        if (!this.loop || !this.playing || !this.waitingAfterCycle) return;
        this.waitingAfterCycle = false;
        this.#beginNextCycle();
      });
    }
  }

  #beginNextCycle() {
    this.#resetPosition();
    this.emit('simulation.reset', {});
    if (this.playing) this.#schedule(0);
  }

  #resetPosition() {
    this.index = 0;
    this.waitingAfterCycle = false;
  }

  #stepDelay(scenario, step) {
    const totalWeight = scenario.reduce((sum, item) => sum + (item.weight ?? 1), 0);
    return Math.round(
      this.duration * this.timeScale * (step.weight ?? 1) / totalWeight / this.speed,
    );
  }

  #schedule(milliseconds, callback = () => this.#advance()) {
    this.#clearTimer();
    if (this.closed || (!this.playing && !this.started)) return;
    const timer = setTimeout(() => {
      this.waits.delete(timer);
      this.timer = undefined;
      callback();
    }, Math.max(0, milliseconds));
    this.timer = timer;
    this.waits.add(timer);
  }

  #clearTimer() {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.waits.delete(this.timer);
      this.timer = undefined;
    }
  }

  #validatedSpeed(value) {
    const speed = Number(value);
    if (!Number.isFinite(speed) || speed < 0.25 || speed > 4) {
      throw new Error('speed must be a number from 0.25 through 4.');
    }
    return speed;
  }

  #validatedScenario(value) {
    if (typeof value !== 'string' || !Object.hasOwn(previewScenarios, value)) {
      throw new Error(`scenario must be one of: ${Object.keys(previewScenarios).join(', ')}.`);
    }
    return value;
  }
}

function configuredValue(argument, environmentVariable, fallback) {
  const fromArg = process.argv.lastIndexOf(argument);
  return process.env[environmentVariable]
    ?? (fromArg >= 0 ? process.argv[fromArg + 1] : undefined)
    ?? fallback;
}

function configuredNumber(argument, environmentVariable, fallback) {
  const value = configuredValue(argument, environmentVariable, fallback);
  return finiteNonNegative(value, argument);
}

function configuredPort(argument, environmentVariable, fallback) {
  const value = configuredNumber(argument, environmentVariable, fallback);
  const port = Math.trunc(value);
  if (port !== value || port < 0 || port > 65535) {
    throw new Error(`${argument} must be an integer from 0 through 65535.`);
  }
  return port;
}

function booleanFlag(name, aliases = []) {
  return [name, ...aliases].some((flag) => process.argv.includes(flag));
}

export function previewCliOptions() {
  const oneShot =
    booleanFlag('--one-shot', ['--once'])
    || /^(?:1|true|yes|once|one-shot)$/i.test(
      process.env.ARO_PREVIEW_ONE_SHOT ?? '',
    );
  const loopRequested =
    booleanFlag('--loop')
    || /^(?:1|true|yes|loop)$/i.test(process.env.ARO_PREVIEW_LOOP ?? '');
  const strictPort =
    booleanFlag('--strict-port')
    || /^(?:1|true|yes)$/i.test(process.env.ARO_PREVIEW_STRICT_PORT ?? '');
  return {
    port: configuredPort('--port', 'ARO_PREVIEW_PORT', DEFAULT_PREVIEW_PORT),
    fallbackPort: configuredPort(
      '--fallback-port',
      'ARO_PREVIEW_FALLBACK_PORT',
      DEFAULT_PREVIEW_FALLBACK_PORT,
    ),
    duration: configuredNumber(
      '--duration',
      'ARO_PREVIEW_DURATION_MS',
      process.env.ARO_PREVIEW_DURATION ?? DEFAULT_PREVIEW_DURATION_MS,
    ),
    interval: configuredNumber(
      '--interval',
      'ARO_PREVIEW_INTERVAL_MS',
      process.env.ARO_PREVIEW_INTERVAL ?? DEFAULT_PREVIEW_INTERVAL_MS,
    ),
    strictPort,
    loop: loopRequested || !oneShot,
    oneShot,
  };
}

export async function startPreview({
  port = DEFAULT_PREVIEW_PORT,
  fallbackPort = DEFAULT_PREVIEW_FALLBACK_PORT,
  duration = DEFAULT_PREVIEW_DURATION_MS,
  interval = DEFAULT_PREVIEW_INTERVAL_MS,
  timeScale = 1,
  loop = false,
  strictPort = false,
  log = console.log,
} = {}) {
  const monitor = new AgentMonitor();
  const session = new SimulatedAroSession({
    duration,
    interval,
    timeScale,
    loop,
    log,
  });
  session.on('agent.status', (event) => monitor.report(event.data));
  session.on('simulation.reset', () => monitor.reset());
  monitor.attachSession(session);

  const attempts = strictPort
    ? [port]
    : port === 0
      ? [0]
      : [port, ...(fallbackPort !== port ? [fallbackPort] : []), 0];
  if (strictPort && port === 0) {
    session.close();
    monitor.close();
    throw new Error('Strict preview port mode requires a nonzero configured port.');
  }
  let server;
  for (const [index, attempt] of attempts.entries()) {
    server = new MonitorServer(monitor, attempt, {
      liveReload: true,
      previewController: session,
    });
    try {
      await server.start();
      break;
    } catch (error) {
      if (error.code === 'EADDRINUSE' && strictPort) {
        await server.close();
        session.close();
        monitor.close();
        throw new Error(
          `Aro preview port ${attempt} is occupied; strict port mode does not select another port.`,
          { cause: error },
        );
      }
      if (error.code !== 'EADDRINUSE' || index === attempts.length - 1) {
        session.close();
        monitor.close();
        throw error;
      }
      await server.close();
      const nextPort = attempts[index + 1] || 0;
      log(
        `Aro preview port ${attempt} is occupied; retrying on ${
          nextPort === 0 ? 'an available temporary port' : `fallback port ${nextPort}`
        }.`,
      );
    }
  }

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    session.close();
    await server?.close();
    monitor.close();
  };

  log(`Aro live preview ready at ${server.url}`);
  log('Watching aro-agent-monitor assets for HTML/CSS/JS changes.');
  log(
    `Simulating a ${Math.round(duration)} ms Aro project ${
      loop ? 'on a repeating loop' : 'once'
    }.`,
  );
  session.start();

  return {
    url: server.url,
    monitor,
    session,
    simulation: session,
    server,
    close,
  };
}

async function main() {
  let preview;
  try {
    const options = previewCliOptions();
    preview = await startPreview(options);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  let stopping = false;
  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    await preview.close();
    console.log(`Aro preview stopped (${signal}).`);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

const directRun =
  process.argv[1]
  && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (directRun) await main();
