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
  const standing = process.env.LUNA_STANDING === '1';
  const driver = new URL(standing ? './standing.mjs' : './c5.mjs', import.meta.url).href;
  const sweep = new URL('./tree-sweep.json', import.meta.url).href;
  const body = new URL('./body.json', import.meta.url).href;
  return { format: 'module', shortCircuit: true, source: `
    export * from "${rig}";
    import {prepareStandingCoach as original} from "${rig}";
    import {${standing?'prepareStandingC5':'prepareC5'} as previewPose} from "${driver}";
    import {readFileSync} from 'node:fs';
    const rest = ${standing} ? JSON.parse(readFileSync(new URL("${body}"))) : null;
    const sweep = ${standing} ? JSON.parse(readFileSync(new URL("${sweep}"))) : null;
    export function prepareStandingCoach(model, options) {
      return previewPose(model, instance => original(instance, options), rest, sweep);
    }
  ` };
}
