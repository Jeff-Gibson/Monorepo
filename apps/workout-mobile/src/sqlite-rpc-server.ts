import { mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface WorkoutSqliteEnv {
  readonly WORKOUT_SQLITE_PATH?: string;
  readonly WORKOUT_DB_PATH?: string;
  readonly WORKOUT_E2E_RESET_ON_BOOT?: string;
}

export function resolveWorkoutSqlitePath(
  workspaceRoot: string,
  env: WorkoutSqliteEnv = process.env
): string {
  const configured =
    env.WORKOUT_SQLITE_PATH?.trim() || env.WORKOUT_DB_PATH?.trim();
  if (!configured) {
    return resolve(workspaceRoot, 'apps/workout-mobile/.workout-local.sqlite');
  }
  if (configured === ':memory:') {
    return ':memory:';
  }
  return resolve(workspaceRoot, configured);
}

export interface WorkoutRpcPayload {
  readonly repository?: string;
  readonly method?: string;
  readonly args?: unknown[];
}

export interface RuntimeWorkoutDatabase {
  readonly sqlite: {
    exec(sql: string): void;
  };
  close(): Promise<void>;
}

export interface RuntimeDataAccessModule {
  createSqliteWorkoutDatabase: (
    filename: string
  ) => Promise<RuntimeWorkoutDatabase>;
  SqliteExerciseRepository: new (
    db: RuntimeWorkoutDatabase
  ) => Record<string, (...args: unknown[]) => Promise<unknown>>;
  SqliteEquipmentProfileRepository: new (
    db: RuntimeWorkoutDatabase
  ) => Record<string, (...args: unknown[]) => Promise<unknown>>;
  SqliteMesocycleRepository: new (
    db: RuntimeWorkoutDatabase
  ) => Record<string, (...args: unknown[]) => Promise<unknown>>;
}

export interface WorkoutSqliteRpcManagerOptions {
  readonly sqliteFilePath: string;
  readonly resetOnBoot?: boolean;
  readonly loadDataAccessModule: () => Promise<RuntimeDataAccessModule>;
}

export interface WorkoutSqliteRpcManager {
  readonly sqliteFilePath: string;
  dispatch(payload: WorkoutRpcPayload): Promise<unknown>;
  resetDatabase(): Promise<{ reset: true; sqliteFilePath: string }>;
  close(): Promise<void>;
}

const RESET_TABLES_SQL = `
  DELETE FROM set_rows;
  DELETE FROM exercise_slots;
  DELETE FROM workouts;
  DELETE FROM microcycles;
  DELETE FROM mesocycles;
  DELETE FROM equipment_profiles;
  DELETE FROM exercises;
`;

export function createWorkoutSqliteRpcManager(
  options: WorkoutSqliteRpcManagerOptions
): WorkoutSqliteRpcManager {
  const { sqliteFilePath, resetOnBoot = false, loadDataAccessModule } = options;

  let hasBooted = false;
  let activeDb: RuntimeWorkoutDatabase | null = null;
  let statePromise: Promise<{
    db: RuntimeWorkoutDatabase;
    repos: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>>;
  }> | null = null;

  const ensureParentDir = () => {
    if (sqliteFilePath !== ':memory:') {
      mkdirSync(dirname(sqliteFilePath), { recursive: true });
    }
  };

  const getState = () => {
    if (!statePromise) {
      statePromise = (async () => {
        ensureParentDir();
        if (!hasBooted && resetOnBoot && sqliteFilePath !== ':memory:') {
          try {
            rmSync(sqliteFilePath, { force: true });
          } catch {
            // If file is already open, in-place table reset below will handle it
          }
        }
        const mod = await loadDataAccessModule();
        const db = await mod.createSqliteWorkoutDatabase(sqliteFilePath);
        if (!hasBooted && resetOnBoot) {
          db.sqlite.exec(RESET_TABLES_SQL);
          await db.close();
          const reseededDb = await mod.createSqliteWorkoutDatabase(sqliteFilePath);
          activeDb = reseededDb;
          hasBooted = true;
          return {
            db: reseededDb,
            repos: {
              exercise: new mod.SqliteExerciseRepository(reseededDb),
              equipmentProfile: new mod.SqliteEquipmentProfileRepository(
                reseededDb
              ),
              mesocycle: new mod.SqliteMesocycleRepository(reseededDb),
            },
          };
        }

        activeDb = db;
        hasBooted = true;
        return {
          db,
          repos: {
            exercise: new mod.SqliteExerciseRepository(db),
            equipmentProfile: new mod.SqliteEquipmentProfileRepository(db),
            mesocycle: new mod.SqliteMesocycleRepository(db),
          },
        };
      })();
    }
    return statePromise;
  };

  const resetDatabase = async (): Promise<{
    reset: true;
    sqliteFilePath: string;
  }> => {
    const current = await getState();
    current.db.sqlite.exec(RESET_TABLES_SQL);
    await current.db.close();
    activeDb = null;
    statePromise = null;
    await getState();
    return {
      reset: true,
      sqliteFilePath,
    };
  };

  const close = async (): Promise<void> => {
    if (statePromise) {
      const current = await statePromise;
      await current.db.close();
      activeDb = null;
      statePromise = null;
    } else if (activeDb) {
      await activeDb.close();
      activeDb = null;
    }
  };

  const dispatch = async (payload: WorkoutRpcPayload): Promise<unknown> => {
    const repoName = payload.repository;
    const methodName = payload.method;
    const args = Array.isArray(payload.args) ? payload.args : [];

    if (repoName === '__admin') {
      if (methodName === 'resetDatabase') {
        return resetDatabase();
      }
      if (methodName === 'getDatabaseInfo') {
        return { sqliteFilePath };
      }
      throw new Error(`Unknown method: __admin.${String(methodName)}`);
    }

    const { repos } = await getState();
    if (!repoName || !(repoName in repos)) {
      throw new Error(`Unknown repository: ${String(repoName)}`);
    }

    const targetRepo = repos[repoName];
    const fn = methodName ? targetRepo[methodName] : undefined;
    if (typeof fn !== 'function') {
      throw new Error(
        `Unknown method: ${String(repoName)}.${String(methodName)}`
      );
    }

    return fn.apply(targetRepo, args);
  };

  return {
    sqliteFilePath,
    dispatch,
    resetDatabase,
    close,
  };
}
