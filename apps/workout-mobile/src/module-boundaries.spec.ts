import { describe, it, expect } from 'vitest';
import { resolve } from 'node:path';
import { checkModuleBoundaries } from '../../../tools/check-module-boundaries.mts';

describe('Seam 1: Workspace Module Boundaries for E2E Projects', () => {
  const workspaceRoot = resolve(import.meta.dirname, '../../..');

  it('validates workout-mobile-e2e as a type:e2e project under scope:workout cleanly', () => {
    const singleResult = checkModuleBoundaries(
      workspaceRoot,
      'workout-mobile-e2e'
    );
    expect(singleResult.valid).toBe(true);
    expect(singleResult.errors).toEqual([]);
    expect(singleResult.checkedProjects).toContain('workout-mobile-e2e');

    const allResult = checkModuleBoundaries(workspaceRoot);
    expect(allResult.valid).toBe(true);
    expect(allResult.errors).toEqual([]);
    expect(allResult.checkedProjects).toEqual([
      'workout-domain',
      'workout-data-access',
      'workout-mobile',
      'workout-mobile-e2e',
    ]);
  });
});
