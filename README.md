# aro-canvas-for-copilot

## Aro Agent Monitor

**Aro Agent Monitor** is the `aro-agent-monitor` Copilot canvas. It turns
live session events and validated agent status reports into an animated
isometric workflow office, with a running count and agent cards showing each
agent's task, details, role, stage, model, and status. The monitor shows Aro as
the local coordinator and tracks specialist and judge activity in the current
session. Idle agents can be hidden, and completed, failed, or cancelled agents
remain visible briefly after they finish.

## Get the canvas from the Aro Marketplace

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

Installing from the Marketplace is the recommended way to obtain the canvas;
the local preview instructions below are for development and do not install
the Marketplace package.
