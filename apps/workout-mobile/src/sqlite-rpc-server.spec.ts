import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import {
  resolveWorkoutSqlitePath,
  createWorkoutSqliteRpcManager,
  type RuntimeDataAccessModule,
} from './sqlite-rpc-server';
import * as workoutDataAccess from '@monorepo/workout-data-access';

describe('Seam 2: Workout SQLite RPC Server & Isolated Database Lifecycle', () => {
  const workspaceRoot = resolve(import.meta.dirname, '../../..');

  it('defaults to apps/workout-mobile/.workout-local.sqlite when WORKOUT_SQLITE_PATH and WORKOUT_DB_PATH are unset, and honors environment variable overrides', () => {
    const defaultPath = resolveWorkoutSqlitePath(workspaceRoot, {});
    expect(defaultPath).toBe(
      resolve(workspaceRoot, 'apps/workout-mobile/.workout-local.sqlite')
    );

    const customSqlitePath = resolveWorkoutSqlitePath(workspaceRoot, {
      WORKOUT_SQLITE_PATH: 'tmp/e2e-workout.sqlite',
    });
    expect(customSqlitePath).toBe(
      resolve(workspaceRoot, 'tmp/e2e-workout.sqlite')
    );

    const customDbPath = resolveWorkoutSqlitePath(workspaceRoot, {
      WORKOUT_DB_PATH: 'tmp/alt-e2e-workout.sqlite',
    });
    expect(customDbPath).toBe(
      resolve(workspaceRoot, 'tmp/alt-e2e-workout.sqlite')
    );
  });

  it('boots against an isolated SQLite file, executes repository RPC calls, and resets the SQLite database to a clean seeded state via __admin.resetDatabase', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'workout-rpc-spec-'));
    const isolatedDbPath = join(tempDir, 'isolated-e2e.sqlite');

    const manager = createWorkoutSqliteRpcManager({
      sqliteFilePath: isolatedDbPath,
      resetOnBoot: true,
      loadDataAccessModule: async () =>
        workoutDataAccess as unknown as RuntimeDataAccessModule,
    });

    try {
      // 1. Verify initial seeded catalog has 90 exercises
      const initialExercises = (await manager.dispatch({
        repository: 'exercise',
        method: 'listAll',
        args: [],
      })) as unknown[];
      expect(existsSync(isolatedDbPath)).toBe(true);
      expect(initialExercises.length).toBe(90);

      // 2. Create a custom Exercise and toggle an Equipment Type in the isolated SQLite DB
      await manager.dispatch({
        repository: 'exercise',
        method: 'createCustom',
        args: [
          {
            name: 'Viking Press',
            primaryMuscleGroup: 'Front Delts',
            secondaryMuscleGroups: ['Triceps'],
            equipmentType: 'Machine',
            minLoadIncrement: 5,
          },
        ],
      });
      await manager.dispatch({
        repository: 'equipmentProfile',
        method: 'toggleEquipmentType',
        args: ['Cable'],
      });

      const afterMutations = (await manager.dispatch({
        repository: 'exercise',
        method: 'listAll',
        args: [],
      })) as unknown[];
      expect(afterMutations.length).toBe(91);

      // 3. Reset the SQLite database via __admin.resetDatabase and verify clean seeded state
      const resetResult = (await manager.dispatch({
        repository: '__admin',
        method: 'resetDatabase',
        args: [],
      })) as { reset: boolean; sqliteFilePath: string };
      expect(resetResult).toEqual({
        reset: true,
        sqliteFilePath: isolatedDbPath,
      });

      const afterResetExercises = (await manager.dispatch({
        repository: 'exercise',
        method: 'listAll',
        args: [],
      })) as unknown[];
      expect(afterResetExercises.length).toBe(90);

      const afterResetProfile = (await manager.dispatch({
        repository: 'equipmentProfile',
        method: 'getActiveProfile',
        args: [],
      })) as { availableEquipmentTypes: string[] };
      expect(afterResetProfile.availableEquipmentTypes).toEqual([
        'Barbell',
        'Dumbbell',
        'Machine',
        'Cable',
        'Bodyweight',
      ]);

      const afterResetMesos = (await manager.dispatch({
        repository: 'mesocycle',
        method: 'findAll',
        args: [],
      })) as unknown[];
      expect(afterResetMesos).toEqual([]);
    } finally {
      await manager.close();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
