# Aro Agent Monitor Workflow

**Aro Agent Monitor** is the `aro-agent-monitor` Copilot canvas. It turns
observed session events and explicitly reported agent statuses into an animated
isometric workflow office. The office shows a running count and agent cards. Each
card shows the agent's name, status, task, current activity, model, elapsed time,
and last update; task and activity text is shown once rather than repeated. A
collapsible **Details** section holds the domain, role, stage, source, and ID.
Elapsed time runs live for running agents and shows the final duration for
finished ones. Missing names and models display as **Unknown**.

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

Agent identity is intentionally evidence-backed:

- Production event handlers preserve `event.data.agentDisplayName`, then
  `event.data.agentName`, exactly when supplied.
- Production event handlers preserve `event.data.model` exactly when supplied.
- Missing names and models remain unknown. The monitor does not derive them
  from agent or tool-call IDs, roles, stages, task/detail text, `agent_type`,
  tool arguments, or the locally seeded Aro coordinator.
- Aro is a local coordinator seed and is not treated as a detected root-session
  agent identity.
- No production custom-agent identity field is currently available. The
  monitor therefore does not guess or expose a custom-agent name.

Role, stage, task, and domain values may use display inference from available
event metadata. These inferred presentation values describe how the office
renders activity; they do not establish agent, model, or custom-agent identity.

## Connection state

The canvas receives snapshots over a local event stream. When that stream fails,
the last valid snapshot stays on screen and is marked as stale: the office is
greyed out, agent cards get dashed borders, and elapsed times stop advancing.

| Notice | Meaning |
| --- | --- |
| **Reconnecting…** | The stream failed and the browser is retrying |
| **Disconnected.** | Three consecutive attempts failed, or the stream was closed |

The notice adds **Showing last known state.** while old data is displayed. The
stale marking clears when a snapshot arrives over a restored connection.

## Visibility and retention

- The production monitor represents the current Copilot session and events
  observed after the canvas attaches.
- There is no authoritative root-session agent, model, or custom-agent schema
  in the subscribed production events. This limitation cannot be removed by
  inferring identity from preview metadata or textual clues.
- The Copilot host does not expose an authoritative registry for older or
  cross-session agents.
- Idle agents can be hidden in the UI.
- Completed, failed, and cancelled agents remain visible for 30 seconds, then
  are removed from the snapshot.
- Closing the canvas unsubscribes the session listeners and stops its local
  HTTP/SSE server.
