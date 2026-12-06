// Lint rules for AI-written code: strict types, exhaustive unions, and hard size/branch limits that push
// logic into small, flat functions (thresholds from typescript-eslint strict-type-checked + common agent guardrails).
import tseslint from 'typescript-eslint';

export default tseslint.config(
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    files: ['src/server/**/*.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }, sourceType: 'script' },
    rules: {
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true }],
      '@typescript-eslint/no-unused-vars': ['error', { vars: 'local', args: 'all', argsIgnorePattern: '^_', ignoreRestSiblings: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/strict-boolean-expressions': ['error', { allowString: false, allowNumber: false, allowNullableObject: true }],
      complexity: ['warn', 10], // size/branch limits warn; `npm run lint` caps the count (ratchet: lower it, never raise it)
      'max-depth': ['error', 3],
      'max-params': ['warn', 4],
      'max-lines-per-function': ['warn', { max: 50, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'no-nested-ternary': 'warn',
      'no-else-return': 'error',
      'no-param-reassign': 'error',
      eqeqeq: 'error',
      'prefer-const': 'error',
      'no-var': 'error'
    }
  }
);
