// Which local AI to run: the order lives here, the apps only carry it out.
// Native apps: Gemma 4 E2B; the web: Qwen3.5 0.8B, 487 MB (issue 328: the 2 GB Gemma 4 killed the iPhone page) (src/devices/ai/llm-models.json); where it cannot run there is no AI, and the
// fixed voice phrases still work. In every app: NPU (the file made for this chip), then GPU, then CPU.
// A model file put in the app's model folder by hand (adb push) comes before everything else;
// then the phone's or Mac's own AI when it has one (Apple Intelligence, Android Gemini Nano):
// nothing to download, so it goes before Gemma 4.

// Device facts come from the app (bridge.probe):
//   soc        Android Build.SOC_MODEL ('' elsewhere)
//   ramMB      total memory
//   freeBytes  free space in the model folder
//   present    file names already in the model folder
//   failed     'file|backend' pairs that failed (or crashed the app) on this app version
//   remembered {file, backend} that worked last time on this app version
//   system     the system's own AI: {available, name, status, reason} (null: the app has none)
// backends: what this app can run, from its probe (Mac, iPhone, Windows: gpu, cpu; Android: npu, gpu, cpu;
// an app that does not say: all three). Every app tries NPU, then GPU, then CPU (the person, 2026-12-11).
export function nativeCandidates(manifest, { soc = '', ramMB = 0, freeBytes = Infinity, present = [], failed = [], remembered = null, backends = ['npu', 'gpu', 'cpu'], system = null } = {}) {
  // The web files (for LiteRT-LM.js) are known too: one put in the same folder is not a native model.
  const have = new Set(present), bad = new Set(failed), can = new Set(backends), known = new Set((manifest.web || []).map(e => e.file)), list = [];
  for (const model of manifest.native || []) {
    for (const file of model.files || []) known.add(file.file);
    if (ramMB && ramMB < (model.minRamMB || 0)) continue;
    for (const file of model.files || []) {
      if (file.soc && !file.soc.includes(soc)) continue;
      const here = have.has(file.file);
      // A file that is not here must be downloaded: skip it when it cannot fit (10% spare).
      if (!here && freeBytes < file.bytes * 1.1) continue;
      for (const backend of file.backends || []) {
        if (!can.has(backend) || bad.has(`${file.file}|${backend}`)) continue;
        list.push({ model: model.id, label: model.label, template: model.template, file: file.file, url: file.url, bytes: file.bytes, sha256: file.sha256, backend, present: here });
      }
    }
  }
  // Unknown .litertlm files put in the folder by hand: run with the file's own chat template.
  const own = [...have].filter(name => name.endsWith('.litertlm') && !known.has(name)).sort()
    .flatMap(name => ['gpu', 'cpu'].filter(backend => can.has(backend) && !bad.has(`${name}|${backend}`))
      .map(backend => ({ model: name.replace(/\.litertlm$/, ''), label: name.replace(/\.litertlm$/, ''), template: null, file: name, url: null, bytes: null, sha256: null, backend, present: true })));
  // The system's own AI: candidate file and backend are both 'system'. One the system is still
  // getting ready (Apple: notReady) is tried too: the app waits for it before offering a download.
  const builtIn = (system?.available || system?.status === 'notReady') && !bad.has('system|system')
    ? [{ model: 'system', label: String(system.name || '系統內建 AI'), template: null, file: 'system', url: null, bytes: null, sha256: null, backend: 'system', present: true }] : [];
  // What worked last time goes first within its own group: a remembered Gemma never moves ahead of
  // the system AI (it may have been used only while the system AI was still getting ready).
  const first = group => { const at = remembered ? group.findIndex(c => c.file === remembered.file && c.backend === remembered.backend) : -1; if (at > 0) group.unshift(...group.splice(at, 1)); return group; };
  // NPU, then GPU, then CPU in every app; files already here before files to download.
  const rank = c => ['npu', 'gpu', 'cpu'].indexOf(c.backend), byBackend = group => group.sort((a, b) => rank(a) - rank(b));
  return [...first(own), ...builtIn, ...first([...byBackend(list.filter(c => c.present)), ...byBackend(list.filter(c => !c.present))])];
}

// The page in a browser (no app): Gemma 4 through LiteRT-LM.js needs WebGPU with 16-bit math.
// Without it, or once it has failed in this browser, the list is empty: no AI.
// local: model files put in the app's models folder by hand, [{file, url}]. A web model file
// there is used first, read from the app instead of downloaded (and not copied to the cache).
export function webCandidates(manifest, { features = [], failed = [], local = [] } = {}) {
  const have = new Set(features), bad = new Set(failed), web = manifest.web || [];
  const fromApp = (local || []).filter(item => /\.litertlm$/i.test(item?.file || '')).flatMap(item => {
    const known = web.find(entry => entry.file === item.file);
    if (known) return [{ ...known, id: `local:${item.file}`, url: item.url, local: true }];
    // A web file the list does not know (a newer build): tried with the same needs.
    return /web/i.test(item.file) ? [{ id: `local:${item.file}`, label: item.file.replace(/\.litertlm$/i, ''), engine: 'litert-lm', needs: ['shader-f16'], file: item.file, url: item.url, local: true }] : [];
  });
  return [...fromApp, ...web].filter(entry => !bad.has(entry.id) && (entry.needs || []).every(feature => have.has(feature)));
}

// The chat messages the page builds, in one model's own chat format.
// prefix: everything before the last message (the same for every command, so the app can keep it read);
// prompt: the last message plus the start of the model's answer.
export function renderMessages(template, messages) {
  const turn = m => (template[m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user'] || '{}').replace('{}', () => String(m.content ?? ''));
  const all = Array.isArray(messages) ? messages : [];
  const last = all.length ? all[all.length - 1] : { role: 'user', content: '' };
  return { prefix: all.slice(0, -1).map(turn).join(''), prompt: turn(last) + (template.generation || '') };
}
