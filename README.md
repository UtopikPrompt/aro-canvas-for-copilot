# Aro Agent Monitor

**See your Copilot agents at work.** Aro Agent Monitor is a Copilot canvas that
turns live session activity into an animated isometric workflow office, so you
can follow who is working, on what, and how it is going.

![Aro Agent Monitor populated with twelve agents across varied statuses and overflow work positions](docs/media/aro-agent-monitor-capacity.png)

![Animated Aro Agent Monitor capacity and navigation demo](docs/media/aro-agent-monitor-capacity.gif)

The captures use the local, synthetic UI simulator to show twelve agents across
the office's six primary work stations, overflow placement, mixed running,
idle, completed, failed, and cancelled states, and agent-card navigation.

## Highlights

- **Live workflow office** showing Aro as the coordinator, with specialists and
  judges as they become active.
- **Agent cards** showing each agent's name, status, task, current activity,
  model, elapsed time, and last update, with domain, role, stage, source, and ID
  under **Details**. Names and models read **Unknown** when production events
  omit them.
- **Running count** and clear completed, failed, and cancelled states.
- **Focused view**: idle agents can be hidden, and finished agents stay visible
  briefly before they fade.

## Install from the Aro Marketplace

### VS Code

1. Open the **Agent Customizations** editor and select **Browse**.
2. Open the marketplace settings and add `UtopikPrompt/aro-marketplace`.
3. Select **Aro Agent Monitor** from the catalog and install it.

You can also configure the marketplace in VS Code settings:

```json
{
  "chat.plugins.marketplaces": [
    "UtopikPrompt/aro-marketplace"
  ]
}
```

### GitHub Copilot CLI

```shell
copilot plugin marketplace add UtopikPrompt/aro-marketplace
copilot plugin install aro-agent-monitor@aro-marketplace
```

After installation, open **Aro Agent Monitor** from the available canvases in a
Copilot session.

Marketplace installation is the recommended way to get the canvas.

## Quick start

1. Install **Aro Agent Monitor** using one of the methods above.
2. Start a GitHub Copilot session.
3. Open **Aro Agent Monitor** from the available canvases.
4. Watch the workflow office update as agent activity is observed.

> **Observer, not orchestrator:** the canvas visualizes observed session activity
> and never creates, routes, or controls agents.

## Learn more

- [Agent workflow](docs/agent-workflow.md): how the monitor observes sessions
  and what the workflow office displays.
- [Development](docs/development.md): workspace installation, npm scripts, the
  UI simulator, launch configurations, and developer setup.
