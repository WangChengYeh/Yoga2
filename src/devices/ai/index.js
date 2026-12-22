// AI (docs/MODULES.md, issue 584): the thing that runs the language model. Above it one only knows "give it
// words, get words or an action back"; whether that is the system's own AI, the app's native model (LiteRT-LM)
// or a model in the browser is decided and handled here. Nothing else in src/ names WebGPU, the apps' AI bridge
// or the model files.
//   choice.js            which model on this device, and why (the order lives here; llm-models.json is the list)
//   native.js            the apps' native AI, made to look like the browser worker
//   worker.js, litert-web.js   the model in the browser (WebGPU), in a worker
//   context-settings.js  how much the model is given to read
//   diagnostics.js       what went wrong, in words
// local-ai.js (the coach layer's talk) drives it: what to ask, and what to do with the answer.
export { nativeLLM } from './native.js?v=0.19.165';

/** Can this page run a model in the browser at all? (The apps do not need it: they have native.js.) */
export function webGpu({ navigator: n = globalThis.navigator } = {}) { return n?.gpu || null; }

/** The browser's model on the graphics card, bytes (llm-models.json, the web model's file; a test keeps the two equal). */
export const WEB_MODEL_BYTES = 486539264;
