// For offline measurements only. Inject the same C5 entry point as the
// studio without rewriting the rig, the metric functions, or the baseline.
const rig = new URL('../../../../src/coach/lesson/rig.js', import.meta.url).href;
const preview = rig + '?body-lab-c5';
export async function resolve(specifier, context, next) {
  const result = await next(specifier, context);
  return result.url === rig && context.parentURL !== preview ? { ...result, url: preview } : result;
}
export async function load(url, context, next) {
  if (url !== preview) return next(url, context);
  const driver = new URL('./c5.mjs', import.meta.url).href;
  return { format: 'module', shortCircuit: true, source: `
    export * from "${rig}";
    import {prepareStandingCoach as original} from "${rig}";
    import {prepareC5} from "${driver}";
    export function prepareStandingCoach(model, options) {
      return prepareC5(model, instance => original(instance, options));
    }
  ` };
}
