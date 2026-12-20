const events = new EventSource('/api/preview-events');

events.addEventListener('reload', (event) => {
  try {
    const { fileName } = JSON.parse(event.data);
    console.info(`[Aro preview] Reloading after ${fileName} changed.`);
  } catch {
    // Reload even if the event payload is malformed.
  }
  window.location.reload();
});
