// What a building, its place and its show may reach (issue 2440): a short list of what they may use, not a list of what they may not. A list of
// forbidden words missed `self`, `top`, `new Image()`, `import * from`, `//host/…` and three's own loaders. Read from the program's tree, not its text.
import { parse } from 'espree';
import { analyze } from 'eslint-scope';
const WORDS = new Set(['Math', 'Set', 'Map', 'WeakMap', 'Array', 'Object', 'Number', 'String', 'Boolean', 'JSON', 'Symbol', 'Infinity', 'NaN', 'undefined', 'isFinite', 'isNaN', 'parseInt', 'parseFloat',
  'Float32Array', 'Float64Array', 'Uint8Array', 'Uint8ClampedArray', 'Uint16Array', 'Uint32Array', 'Int8Array', 'Int16Array', 'Int32Array']);
const FROM = /^(?:three|three\/addons\/(?!loaders\/|libs\/|webxr\/)[\w/.-]+|\.\/kit\.js|\.\.\/show-kit\/(?:story|play|dance-party|poses|place|dispose|name)\.js)(?:\?v=[\w.]+)?$/;
/** → what it reaches for that is not for a building, each in words; [] is well. */
export function reachesFor(text) {
  const tree = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true }), wrong = [], no = (n, what) => wrong.push(what);
  for (const ref of analyze(tree, { ecmaVersion: 2022, sourceType: 'module' }).globalScope.through) if (!WORDS.has(ref.identifier.name)) no(ref, ref.identifier.name);
  const three = new Set(); // the names `import * as THREE from 'three'` goes by
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk); if (!n || typeof n.type !== 'string') return;
    if (n.type === 'ImportExpression' || n.type === 'MetaProperty') no(n, n.type === 'MetaProperty' ? 'import.meta' : 'import()');
    if (/^(?:Import|ExportNamed|ExportAll)Declaration$/.test(n.type) && n.source) {
      if (!FROM.test(n.source.value)) no(n, `from ${n.source.value}`);
      for (const s of n.specifiers || []) { if (s.type === 'ImportNamespaceSpecifier') three.add(s.local.name); const name = s.imported?.name ?? s.imported?.value; if (/Loader$/.test(name || '')) no(s, name); }
    }
    if (n.type === 'MemberExpression') {
      const key = n.computed ? (n.property.type === 'Literal' ? String(n.property.value) : null) : n.property.name;
      if (/Loader$|^(?:constructor|__proto__|ownerDocument|defaultView)$/.test(key || '')) no(n, `.${key}`);
      if (key === null && n.object.type === 'Identifier' && three.has(n.object.name)) no(n, `${n.object.name}[…]`);
    }
    if (n.type === 'Property' && !n.computed && /Loader$|^constructor$/.test(n.key.name || n.key.value || '')) no(n, n.key.name || n.key.value);
    const words = n.type === 'Literal' ? n.value : n.type === 'TemplateElement' ? n.value.cooked : null; if (typeof words === 'string' && /^\s*(?:https?:|wss?:|data:|blob:|javascript:)?\/\/|https?:|^\s*(?:data|blob|javascript):/i.test(words)) no(n, `「${words.slice(0, 40)}」`);
    for (const [k, v] of Object.entries(n)) if (k !== 'type' && k !== 'range' && v && typeof v === 'object') walk(v);
  };
  walk(tree.body); return wrong;
}
