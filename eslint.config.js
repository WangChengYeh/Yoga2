// #1602: lint in CI for the web version only (the apps are built at release on the Mac). It starts from ESLint's
// recommended rules with the ones today's code does not pass turned off, so CI is not red on day one; each of those comes
// back on once the code it flags is fixed (the list at the bottom).
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'vendor/**', 'node_modules/**', 'android/**', 'ios/**', 'mac/**', 'windows/**', 'test-results/**', '.cache/**', 'report-server/**', 'tests/fixtures/**' /* player-made content kept as it came */, '**/*.min.js'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, ...globals.worker } },
  },
  {
    files: ['scripts/**/*.{js,mjs}', 'tests/**/*.{js,mjs}', 'tools/**/*.{js,mjs}', '*.js', '*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
  {
    // Not yet: today's code has these (2026-12-22). Turn one on when its findings are fixed.
    rules: {
      'no-unused-vars': 'off',
      'no-empty': 'off',
      'no-irregular-whitespace': 'off',
      'no-useless-escape': 'off',
      'no-regex-spaces': 'off',
    },
  },
];
