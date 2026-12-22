// Two small pieces of app.js's bookkeeping, moved out (#1785) so tests/app-wiring.test.js runs them.

// Everything the person or the camera does goes to the run log and the activity log; a camera or AI step also marks the
// memory log (an error as an error, the rest as a boundary). memory() is read at the call (it is made later in app.js).
export function createRecordActivity({ runtimeLog, activityLog, memory }) {
  return (type, data) => {
    runtimeLog.record(type, data); activityLog.record(type, data);
    if (type === 'camera' || type === 'camera-fps' || type === 'ai-context') {
      const error = type === 'camera' && data?.phase === 'error';
      memory().mark(error ? 'error' : 'boundary', { module: type.startsWith('camera') ? 'camera' : 'ai', phase: data?.phase, code: error ? 'CAMERA_PIPELINE_ERROR' : undefined });
    }
  };
}

// The AI's model on the graphics card's ledger (the browser's own model only: an app's runs outside the page): the web's AI
// by what it fetched, the app's by its model file (issue 1189); held while loading, ready or busy, let go otherwise.
export function aiOnLedger(ledger, status) {
  const bytes = Number(status?.downloadedShardBytes) || Number(status?.modelBytes) || 0;
  if (bytes && ['loading', 'ready', 'busy'].includes(status.phase)) { if (ledger.holders.ai !== bytes) ledger.reserve('ai', bytes); }
  else if (ledger.holders.ai != null) ledger.release('ai');
}
