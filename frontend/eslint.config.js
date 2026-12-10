// ESLint = a tool that reads the code (without running it) and reports likely bugs.
// Run with: npm run lint
//
// "Flat config" (ESLint 9+): an array of config objects, applied in order.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

export default tseslint.config(
  // Never lint the build output
  { ignores: ['dist'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,          // core JavaScript mistakes (unreachable code, typos in names…)
      ...tseslint.configs.recommended, // TypeScript-aware versions of those rules
      // The React hooks rules — the main reason for adding ESLint:
      //   rules-of-hooks  → hooks only at the top level, never after an early return / in an if
      //   exhaustive-deps → useMemo / useCallback / useEffect dependency lists are complete
      //   + the React Compiler checks in v7 (e.g. no side effects during render)
      reactHooks.configs.flat.recommended,
    ],
    languageOptions: {
      globals: globals.browser, // window, document, … exist
    },
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      // Fast Refresh (instant updates on save) only works for files that export
      // components; warn if a component file also exports something else.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
);
