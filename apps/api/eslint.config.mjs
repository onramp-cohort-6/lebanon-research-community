import { nestJsConfig } from '@repo/eslint-config/nest-js';

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nestJsConfig,
  {
    // The server logs through NestJS's Logger (AGENTS.md); the guide grades
    // "no leftover debug logs".
    files: ['src/**/*.ts'],
    rules: { 'no-console': 'error' },
  },
];
