import { describe, expect, it, vi } from 'vitest';
import {
  createMaterializedMesocycle,
  getDefaultMusclePriorities,
  SEEDED_EXERCISES,
} from '@monorepo/workout-domain';
import {
  openWorkoutRepositories,
  WORKOUT_DATABASE_NAME,
} from './workout-repositories';

// Same test-driver pattern as expo-sqlite-driver.spec.ts: the native
// module only runs on a device, so vitest replaces expo-sqlite entirely
// and nothing here needs React Native. This fake is stateful, though —
// backed by node:sqlite, the same engine the web dev harness uses — so
// openWorkoutRepositories runs its real boot (schema exec and the
// idempotent boot seeds) and the real SqliteMesocycleRepository executes real SQL
// through the real adapter. Only the native module itself is a stand-in,
// and node:sqlite never leaves this spec: vitest runs it in Node, never
// in a Metro bundle.
const fake = vi.hoisted(() => ({
  openedNames: [] as string[],
}));

// The app's tsconfig (expo/tsconfig.base) deliberately keeps @types/node —
// and with it every Node global — out of the React Native program, so the
// node:sqlite specifier cannot resolve here. Import it untyped and pin the
// exact surface the fake drives; the test itself proves those calls behave.
interface FakeNodeSqliteStatement {
  all(...params: never[]): unknown[];
  run(...params: never[]): unknown;
  close(): void;
}

interface FakeNodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): FakeNodeSqliteStatement;
  close(): void;
}

vi.mock('expo-sqlite', async () => {
  const { DatabaseSync } = (await import(
    'node:sqlite' as string
  )) as unknown as {
    DatabaseSync: new (path: string) => FakeNodeSqliteDatabase;
  };

  return {
    openDatabaseSync: (name: string) => {
      fake.openedNames.push(name);
      const db = new DatabaseSync(':memory:');

      return {
        execSync: (sql: string) => db.exec(sql),
        prepareSync: (sql: string) => {
          const stmt = db.prepare(sql);
          const isRead = /^\s*SELECT\b/i.test(sql);

          return {
            executeSync: (params: unknown[] = []) => {
              const bound = params as never[];
              const rows = isRead ? stmt.all(...bound) : [];
              if (!isRead) {
                stmt.run(...bound);
              }
              // expo-sqlite's execute result borrows the statement's
              // cursor; the adapter consumes it synchronously before
              // finalizeSync, so buffering SELECT rows at execute time
              // is equivalent. Writes carry no rows — the adapter's
              // run() never reads the result.
              return {
                getAllSync: () => rows,
                getFirstSync: () => rows[0] ?? null,
              };
            },
            finalizeSync: () => stmt.close(),
          };
        },
        closeSync: () => db.close(),
      };
    },
  };
});

describe('workout repository wiring (MesocycleRepository through the expo-sqlite driver)', () => {
  it('hands out a working MesocycleRepository on the same single workout.sqlite database — save, then findById / findActive / findAll round-trips', async () => {
    const repositories = await openWorkoutRepositories();

    // One database serves the whole seam: boot seeded the Exercise
    // catalog there. The wiring contract is seed-agnostic — whatever
    // Mesocycles boot leaves behind, the repository must serve them and
    // one save must add exactly one more.
    expect(fake.openedNames).toEqual([WORKOUT_DATABASE_NAME]);
    expect((await repositories.exerciseRepository.listAll()).length).toBe(90);
    const beforeSave = await repositories.mesocycleRepository.findAll();

    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const mesocycle = createMaterializedMesocycle({
      name: 'On-Device Upper / Lower Block #1',
      workoutsPerWeek: 4,
      microcycleCount: 5,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      exercises: SEEDED_EXERCISES,
      now: new Date().toISOString(),
    });

    const saved = await repositories.mesocycleRepository.save(mesocycle);
    expect(saved).toEqual(mesocycle);

    const loaded = await repositories.mesocycleRepository.findById(
      mesocycle.id
    );
    // Full graph round-trip: Microcycles → Workouts → ExerciseSlots →
    // SetRows all survive the same driver port the catalog uses.
    expect(loaded).toEqual(mesocycle);

    // The saved plan is the most recently created Active Mesocycle, so
    // findActive resolves to it regardless of what boot seeded.
    expect(await repositories.mesocycleRepository.findActive()).toEqual(
      mesocycle
    );
    const all = await repositories.mesocycleRepository.findAll();
    expect(all).toHaveLength(beforeSave.length + 1);
    expect(all).toContainEqual(mesocycle);
  });

  it('boots a fresh install with zero Mesocycles — the example seed is retired and Today stays empty until the user builds one', async () => {
    const repositories = await openWorkoutRepositories();

    expect(await repositories.mesocycleRepository.findAll()).toEqual([]);
    expect(await repositories.mesocycleRepository.findActive()).toBeNull();
  });
});
