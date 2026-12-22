# Aro Agent Monitor Workflow

**Aro Agent Monitor** is the `aro-agent-monitor` Copilot canvas. It turns
observed session events and explicitly reported agent statuses into an animated
isometric workflow office. The office shows a running count and agent cards with
each agent's task, details, role, stage, model, and status.

> **This canvas observes agent activity; it does not orchestrate agents.**
> It does not create, route, invoke, dispatch, pause, or stop agents. Aro's
> coordinator label and the route, dispatch, review, and done stages are
> visual interpretations of events emitted by Copilot and the current session.

## Production workflow

When a user opens the canvas in a Copilot session:

```mermaid
flowchart TD
  Session["Copilot session"]
  Open["Open agent monitor canvas"]
  Attach["Attach AgentMonitor to session"]
  Observe["Observe session events"]
  State["Build the current in-memory snapshot"]
  Server["Serve the snapshot over loopback HTTP and SSE"]
  UI["Render the workflow office"]

  Session --> Open
  Open --> Attach
  Attach --> Observe
  Observe --> State
  State --> Server
  Server --> UI
```

The monitor subscribes to:

| Event | Displayed result |
| --- | --- |
| `subagent.started` | Adds or updates a running agent |
| `subagent.completed` | Marks the agent completed |
| `subagent.failed` | Marks the agent failed or cancelled |
| `tool.execution_start` | Updates the agent's current activity |
| `tool.execution_complete` | Updates the activity and available result details |

The canvas also exposes `update_agent_status` and `refresh_status` actions.
`update_agent_status` updates the monitor's snapshot; it does not control the
agent. Its reports are **schema-validated** for permitted fields, lengths, and
values. They are not independently verified claims that an agent or tool ran.

Role, stage, model, task, and domain values come from the event when available.
When metadata is incomplete, the monitor infers display values from agent names,
tasks, and details. These inferred values describe how the office renders the
activity, not who owns or controls the workflow.

## Visibility and retention

- The production monitor represents the current Copilot session and events
  observed after the canvas attaches.
- The Copilot host does not expose an authoritative registry for older or
  cross-session agents.
- Idle agents can be hidden in the UI.
- Completed, failed, and cancelled agents remain visible for 30 seconds, then
  are removed from the snapshot.
- Closing the canvas unsubscribes the session listeners and stops its local
  HTTP/SSE server.
