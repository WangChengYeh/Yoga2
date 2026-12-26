import { setupUpdater } from './update.js?v=0.20.115';
import { inApp } from './devices/platform/index.js?v=0.20.115'; // imports nothing itself
// Independent of the renderer, camera and speech modules so recovery remains
// available even when one of those features fails during startup.
setupUpdater({ document, location: window.location, fetch: window.fetch.bind(window), app: inApp() });
