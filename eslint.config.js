import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {
    ignores: [
      'dist/**',
      'build/**',
      'test-results/**',
      'playwright-report/**',
      'node_modules/**',
      'public/**',
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    rules: {
      'no-irregular-whitespace': [
        'error',
        { skipStrings: true, skipJSXText: true },
      ],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        Buffer: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
  },
)
