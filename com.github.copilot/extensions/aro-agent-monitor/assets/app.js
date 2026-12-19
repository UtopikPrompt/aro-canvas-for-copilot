const list = document.querySelector('#agent-list');
const emptyState = document.querySelector('#empty-state');
const runningCount = document.querySelector('#running-count');
const limitation = document.querySelector('#limitation');
const updatedAt = document.querySelector('#updated-at');
const form = document.querySelector('#status-form');
const formMessage = document.querySelector('#form-message');

function timeLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function appendText(parent, tag, text, className) {
  if (!text) return;
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
}

function render(snapshot) {
  runningCount.textContent = String(snapshot.runningCount || 0);
  limitation.textContent = snapshot.limitation || '';
  updatedAt.textContent = snapshot.updatedAt ? `Updated ${timeLabel(snapshot.updatedAt)}` : '';
  list.replaceChildren();
  emptyState.hidden = snapshot.agents.length > 0;

  for (const agent of snapshot.agents) {
    const card = document.createElement('li');
    card.className = 'agent-card';
    card.dataset.status = agent.status;

    const title = document.createElement('div');
    title.className = 'agent-title';
    appendText(title, 'h3', agent.name || agent.agentId);
    appendText(title, 'span', agent.status, 'status');
    card.append(title);

    appendText(card, 'p', agent.task, 'agent-detail');
    appendText(card, 'p', agent.detail, 'agent-detail');

    const metadata = [agent.model, `Source: ${agent.source}`, `ID: ${agent.agentId}`]
      .filter(Boolean)
      .join(' · ');
    appendText(card, 'p', metadata, 'agent-meta');
    list.append(card);
  }
}

async function fetchState() {
  const response = await fetch('/api/state', { cache: 'no-store' });
  if (!response.ok) throw new Error('Unable to load monitor state.');
  return response.json();
}

fetchState()
  .then(render)
  .catch(() => {
    emptyState.textContent = 'Unable to load monitor state.';
    emptyState.hidden = false;
  });

const events = new EventSource('/api/events');
events.addEventListener('message', (event) => {
  try {
    render(JSON.parse(event.data));
  } catch {
    // Keep the last valid state if an update is malformed.
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formMessage.textContent = 'Saving…';
  const data = Object.fromEntries(new FormData(form));
  for (const key of ['task', 'model', 'detail']) {
    if (!data[key]) delete data[key];
  }

  try {
    const response = await fetch('/api/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Update failed.');
    render(result);
    formMessage.textContent = 'Updated.';
  } catch (error) {
    formMessage.textContent = error instanceof Error ? error.message : 'Update failed.';
  }
});
