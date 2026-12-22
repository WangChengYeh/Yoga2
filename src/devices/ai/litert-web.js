// The web page's model in the browser (LiteRT-LM.js, WebGPU; which model: llm-models.json, now Qwen3.5 0.8B). Used by the AI worker when llm-choice.js
// webCandidates() finds a model this GPU can run; otherwise there is no AI.
// The library is inside the build (dist/vendor/litert-lm, so apps load nothing else from the
// network); the GitHub Pages site, which serves the sources, falls back to the same version on
// the CDN. The model (its size in llm-models.json) is read from a file put in the app by hand, or downloaded once
// into the Cache API.
export const LITERT_VENDOR_URL = './vendor/litert-lm/';
export const LITERT_SDK_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1/+esm';
export const LITERT_WASM_URL = 'https://cdn.jsdelivr.net/npm/@litert-lm/core@0.20.1/wasm/';
// The model's file, downloaded, kept and checked: devices/net/model-file.js.
import { cachedModel, localModel } from '../net/model-file.js?v=0.19.159';
import { inApp } from '../platform/index.js?v=0.19.159';
export { keepStorage, PART_BYTES, cachedModel, corruptModel, forgetModel, importModelFile, localModel } from '../net/model-file.js?v=0.19.159';

// step(): which part of the load is running, kept in the bundle's in-flight record, so a page iOS
// kills mid-load still says where (issue 251: killed at stage model after a cache hit).
export async function loadLitert(entry, { contextWindow, progress = () => {}, sdk = null, caches, fetch, base, allowDownload = false, note, step = () => {}, engineRead = () => {}, app = '' /* window.__yoga2App, from the page: a worker has no window */ } = {}) {
  let lib = sdk, wasm = LITERT_WASM_URL;
  step('sdk-import');
  if (!lib) {
    const vendor = new URL(LITERT_VENDOR_URL, base || globalThis.location?.href).href;
    try { lib = await import(/* @vite-ignore */ `${vendor}index.js`); wasm = `${vendor}wasm/`; }
    catch (error) {
      // #1579: an app runs only its own code (App Store 2.5.2, Google Play): no program from the CDN; the web page may.
      if (app || inApp()) throw Object.assign(new Error('the AI library is not in the app'), { code: 'SDK_NOT_IN_APP', cause: error });
      lib = await import(/* @vite-ignore */ LITERT_SDK_URL);
    }
    // In a module worker the library evaluates its Emscripten script with eval, so the script cannot
    // tell where it came from and would look for its .wasm next to the worker: point it at the files.
    globalThis.Module = { locateFile: name => wasm + name };
  }
  step('sdk-init');
  await lib.loadLiteRtLm?.(wasm);
  step('model-read');
  const model = entry.local ? await localModel(entry, { progress, fetch }) : await cachedModel(entry, { progress, caches, fetch, allowDownload, note });
  progress(1, `載入 ${entry.label}…`);
  step('engine-create');
  return lib.Engine.create({ model: model instanceof Blob ? modelInput(model, engineRead) : model, maxNumTokens: contextWindow });
}

// The model goes to the engine as a stream, not as the Blob: the engine keeps what it was given for as long
// as it lives, and the Blob kept the whole model in the page's memory next to the copy on the GPU (iPhone,
// 2026-12-13: the page at 1.46–1.70 GB with the 0.49 GB model loaded, killed at ~1.7 GB). A stream is read
// once and let go. It still says how far the engine has read (issue 313), about every 100 MB.
export function modelInput(blob, report = () => {}, every = 100e6, now = () => Date.now()) {
  const total = blob.size, start = now(); let read = 0, said = 0;
  return blob.stream().pipeThrough(new TransformStream({ transform(chunk, out) {
    read += chunk.byteLength; out.enqueue(chunk);
    if (read - said >= every || read >= total) { said = read; try { report({ read, total, ms: now() - start }); } catch { /* recording must not stop the load */ } }
  } }));
}

// One request: the page's messages become the conversation's opening (system text and
// examples) and the last one is sent. Limits come from generationOptions (native-llm.js), the same on every engine.
// started(conversation): the generation's conversation, so a cancel can stop it at once (#1590: a cancelled answer ran on to
// its end and kept the GPU from the 3D and the camera). LiteRT's cancel() leaves that conversation unusable; each answer has its own.
export async function litertGenerate(engine, messages, { maxTokens, temperature }, { started = () => {} } = {}) {
  const all = (messages || []).map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content ?? '') }));
  const last = all.pop() || { role: 'user', content: '' };
  const conversation = await engine.createConversation({
    // Answers come at once, without a thinking section (Qwen3.5 thinks unless told not to; Gemma 4 ignores it).
    preface: { messages: all, extra_context: { enable_thinking: false } },
    sessionConfig: { maxOutputTokens: maxTokens, samplerParams: temperature > 0 ? { k: 40, p: 0.95, temperature } : { k: 1, temperature: 0 } },
  });
  try {
    started(conversation);
    const reply = await conversation.sendMessage(last);
    const content = reply?.content;
    const text = Array.isArray(content) ? content.filter(part => part?.type === 'text').map(part => part.text).join('') : String(content ?? '');
    return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim();
  } finally {
    try { await (conversation.close ? conversation.close() : conversation.delete?.()); } catch { /* already released */ }
  }
}
