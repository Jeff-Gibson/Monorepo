import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@monorepo/workout-domain': path.resolve(
        import.meta.dirname,
        'packages/workout-domain/src/index.ts'
      ),
      '@monorepo/workout-data-access/core': path.resolve(
        import.meta.dirname,
        'packages/workout-data-access/src/core.ts'
      ),
      '@monorepo/workout-data-access': path.resolve(
        import.meta.dirname,
        'packages/workout-data-access/src/index.ts'
      ),
      '@monorepo/workout-mobile': path.resolve(
        import.meta.dirname,
        'apps/workout-mobile/src/index.ts'
      ),
    },
  },
  test: {
    environment: 'node',
    include: [
      'packages/**/*.spec.ts',
      'apps/**/*.spec.ts',
      'apps/**/*.spec.tsx',
      'tools/**/*.spec.ts',
    ],
  },
});
