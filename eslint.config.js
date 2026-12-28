import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  {
    files: ['js/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: {
      eqeqeq: 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      'no-implicit-coercion': ['error', { allow: ['!!'] }],
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-implied-eval': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]',
          message: 'Use textContent and explicit DOM construction.',
        },
        {
          selector: 'AssignmentExpression[left.property.value=/^(innerHTML|outerHTML)$/]',
          message: 'Use textContent and explicit DOM construction.',
        },
        {
          selector: 'CallExpression[callee.property.name=/^(insertAdjacentHTML|write|writeln)$/]',
          message: 'Avoid HTML interpretation/document writes.',
        },
        {
          selector:
            "CallExpression[callee.name='fetch'], NewExpression[callee.name=/^(XMLHttpRequest|WebSocket|EventSource)$/]",
          message: 'The browser app must remain local-only.',
        },
        {
          selector:
            'CallExpression[callee.property.name=/^(fetch|sendBeacon|insertAdjacentHTML|write|writeln)$/], CallExpression[callee.property.value=/^(fetch|sendBeacon|insertAdjacentHTML|write|writeln)$/], NewExpression[callee.property.name=/^(XMLHttpRequest|WebSocket|EventSource)$/], NewExpression[callee.property.value=/^(XMLHttpRequest|WebSocket|EventSource)$/]',
          message: 'Avoid network APIs and HTML interpretation.',
        },
      ],
    },
  },
  { files: ['tests/**/*.js', 'eslint.config.js'], languageOptions: { globals: globals.node } },
];
