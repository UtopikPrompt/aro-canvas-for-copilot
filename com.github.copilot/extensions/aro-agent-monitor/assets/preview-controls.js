const panel = document.createElement('section');
panel.id = 'aro-preview-controls';
panel.setAttribute('aria-label', 'Aro simulation controls');
panel.innerHTML = `
  <strong>Preview</strong>
  <button type="button" data-action="play">Play</button>
  <button type="button" data-action="pause">Pause</button>
  <button type="button" data-action="step">Step</button>
  <button type="button" data-action="restart">Restart</button>
  <button type="button" data-action="reset">Reset</button>
  <label>Speed
    <select data-control="speed" aria-label="Simulation speed">
      <option value="0.5">0.5×</option>
      <option value="1" selected>1×</option>
      <option value="2">2×</option>
      <option value="4">4×</option>
    </select>
  </label>
  <label><input data-control="loop" type="checkbox" /> Loop</label>
  <label>Scenario
    <select data-control="scenario" aria-label="Simulation scenario">
      <option value="happy-path">Happy</option>
      <option value="failure-path">Failure</option>
      <option value="all-idle">Idle</option>
    </select>
  </label>
  <output aria-live="polite"></output>
`;

document.body.append(panel);

async function request(action, value) {
  const body = value === undefined ? { action } : { action, value };
  const response = await fetch('/__preview/api/control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Preview control failed (${response.status}).`);
  render(await response.json());
}

function render(state) {
  panel.querySelector('[data-action="play"]').disabled = state.playing;
  panel.querySelector('[data-action="pause"]').disabled = !state.playing;
  panel.querySelector('[data-control="speed"]').value = String(state.speed);
  panel.querySelector('[data-control="loop"]').checked = state.loop;
  panel.querySelector('[data-control="scenario"]').value = state.scenario;
  panel.querySelector('output').textContent =
    `${state.scenario} · ${state.playing ? 'playing' : 'paused'} · ${state.step}/${state.totalSteps}`;
}

panel.addEventListener('click', (event) => {
  const action = event.target.closest?.('[data-action]')?.dataset.action;
  if (action) void request(action).catch(() => {});
});
for (const element of panel.querySelectorAll('[data-control]')) {
  element.addEventListener('change', () => {
    let value = element.value;
    if (element.dataset.control === 'speed') value = Number(value);
    if (element.dataset.control === 'loop') value = element.checked;
    void request(element.dataset.control, value).catch(() => {});
  });
}

async function refresh() {
  const response = await fetch('/__preview/api/state', { cache: 'no-store' });
  if (response.ok) render(await response.json());
}

void refresh();
setInterval(() => void refresh(), 750);
