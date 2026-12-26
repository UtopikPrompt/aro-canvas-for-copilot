# Development

This guide covers working on the repository locally: installing the canvas into
the workspace, running the UI simulator, launch and task configurations, and
repository scripts. To install the canvas for normal use, follow the
[Marketplace instructions](../README.md#install-from-the-aro-marketplace)
instead. The local workspace and simulator tools do not install the Marketplace
package.

For how the monitor observes sessions and renders agent activity, see
[Agent workflow](agent-workflow.md).

## Test the workspace canvas

Run the **Aro: Install canvas** launch configuration, or the
**Aro: Install Workspace Canvas** task. It copies the current plugin
implementation from `com.github.copilot/extensions` into
`.github/extensions/aro-agent-monitor`, replacing the previous workspace copy.
This makes the same production canvas code available to Copilot in the current
workspace. The `.github/extensions` directory is generated and ignored by Git;
the plugin source under `com.github.copilot/extensions` remains authoritative.

After a source change is installed, both the launch configuration and the
**Aro: Install Workspace Canvas** task restart the VS Code extension host so
Copilot provider code reloads. Reopen **Aro Agent Monitor** from the canvas
catalog if VS Code does not restore the canvas view automatically.

To update the workspace copy without using the debugger, run:

```shell
npm run install-workspace
```

The installer does nothing when the workspace copy is already current.
Otherwise it holds the lock directory
`.task-temp/workspace-canvas-install.lock` while copying, so two installations
cannot overlap. An interrupted run can leave that lock behind. The next run
recovers it only when it is safe to:

- the lock was created on this host and its owner process has exited; or
- the owner cannot be checked (no readable owner record, or another host) and
  the lock is at least 10 minutes old.

A lock owned by a running process is never taken. If a reused process ID keeps a
leftover lock looking active, or a `.lock.recovery` directory was left behind,
confirm that no installer is running and delete the directory named in the error
message.

## Run the UI simulator

Run the **Aro: UI simulator** launch configuration or the **Aro: Preview** task,
or run:

```shell
npm run preview
```

The preview server starts on port `4173`, falling back to `4174` if that port is
busy.

The simulator uses a `SimulatedAroSession` with hard-coded events. Its agent
identities, models, tasks, tool names, durations, results, and failures are
synthetic. It does not attach to Copilot, invoke agents, or execute the displayed
tool commands.

Available scenarios demonstrate:

- **happy-path**: routing, specialist work, a failed security audit, judge
  review, and successful coordination.
- **failure-path**: an implementation failure followed by validation and a
  failed coordinator outcome.
- **all-idle**: the coordinator and specialists waiting for work.

Use the simulator only to develop and inspect the browser UI. Use the installed
workspace canvas to observe a real Copilot session.

## Launch configurations

| Configuration | Purpose |
| --- | --- |
| **Aro: Install canvas** | Copies the production canvas implementation into `.github/extensions` |
| **Aro: UI simulator** | Runs the synthetic browser-only workflow scenarios |
| **Debug validation** | Runs repository validation under the debugger |

## npm scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `install-workspace` | `node scripts/install-workspace.mjs` | Installs the canvas into `.github/extensions` |
| `preview` | `node scripts/preview.mjs --port 4173 --fallback-port 4174` | Runs the UI simulator |
| `test` | `node --test` | Runs the test suite |
| `lint` | `node scripts/validate.mjs` | Runs repository validation |
| `validate` | `node scripts/validate.mjs` | Runs repository validation |
| `sync-release` | `node scripts/sync-release-version.mjs` | Synchronizes the release version across manifests |
| `sync:robot-sprites` | `node scripts/sync-robot-sprites.mjs` | Regenerates the robot sprite sheets |
| `sync:robot-sprites:check` | `node scripts/sync-robot-sprites.mjs --check` | Checks that the sprite sheets are up to date |

## Tests

Run the test suite with:

```shell
npm test
```

The suite runs on the Node.js test runner and covers the monitor, its local
HTTP, event-stream, and asset server, the extension's canvas bindings, the
browser UI-state helpers, the shared agent contract, and the workspace
installer. The Copilot SDK is supplied by the host, so the binding tests replace
only that module.

Statuses, roles, stages, domains, and hierarchy rules live in
`assets/contract.js`, which the monitor and the browser canvas both import.
`npm run validate` fails when the action enums in `extension.json` differ from
it.

There is no browser test. Nothing loads the canvas page in a browser, so
rendering, animation, DOM updates, preview controls, and Content Security Policy
enforcement still need a manual check with the UI simulator.

## Developer setup

1. Clone `UtopikPrompt/aro-canvas-for-copilot` and open it in VS Code.
2. Install Node.js with npm.
3. Run `npm run validate` to check the plugin manifest, package versions, and
   canvas declarations.
