# aro-canvas-for-copilot

## Preview the canvas

Run `npm run preview` and open the URL printed by the command. The preview tries
`http://127.0.0.1:4173/` first and, if that port is occupied, uses the configured
fallback `http://127.0.0.1:4174/`. Set `ARO_PREVIEW_PORT` and
`ARO_PREVIEW_FALLBACK_PORT`, or pass `--port` and `--fallback-port`, to override
them. If both ports are occupied, the preview asks the operating system for an
available temporary port.

In VS Code, select **Aro: F5 preview** and press F5. This launches the Node
preview under the debugger, waits for the selected URL to become ready, and
opens that exact URL in VS Code's embedded browser. Node breakpoints work; this
workflow does not provide browser-source debugging.

The F5 preview injects a preview-only EventSource reload client into the served
HTML. Changes under the canvas `assets` directory (HTML, CSS, JavaScript, and
supported image formats) automatically reload the browser. The production
canvas does not receive the injection or reload endpoint. Node preview/server
source changes are not watched; restart the server debug configuration for
those changes.
