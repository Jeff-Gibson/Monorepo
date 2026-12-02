import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export interface WorkoutSqliteEnv {
  readonly WORKOUT_SQLITE_PATH?: string;
  readonly WORKOUT_E2E_RESET_ON_BOOT?: string;
}

export function resolveDefaultWorkoutSqlitePath(workspaceRoot: string): string {
  return resolve(workspaceRoot, 'apps/workout-mobile/.workout-local.sqlite');
}

export function resolveWorkoutSqlitePath(
  workspaceRoot: string,
  env: WorkoutSqliteEnv = process.env
): string {
  const configured = env.WORKOUT_SQLITE_PATH?.trim();
  if (!configured) {
    return resolveDefaultWorkoutSqlitePath(workspaceRoot);
  }
  return resolve(workspaceRoot, configured);
}

export class WorkoutRpcBadRequestError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'WorkoutRpcBadRequestError';
  }
}

export interface WorkoutRpcPayload {
  readonly repository?: string;
  readonly method?: string;
  readonly args?: unknown[];
}

export interface RuntimeWorkoutDatabase {
  reset(): Promise<void>;
  close(): Promise<void>;
}

export type RuntimeRepositoryMap = Record<
  string,
  Record<string, (...args: unknown[]) => Promise<unknown>>
>;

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
  readonly defaultSqliteFilePath?: string;
  readonly resetOnBoot?: boolean;
  readonly loadDataAccessModule: () => Promise<RuntimeDataAccessModule>;
}

export interface WorkoutSqliteRpcManager {
  readonly sqliteFilePath: string;
  dispatch(payload: WorkoutRpcPayload): Promise<unknown>;
  resetDatabase(): Promise<{ reset: true; sqliteFilePath: string }>;
  close(): Promise<void>;
}

function createRepositories(
  mod: RuntimeDataAccessModule,
  db: RuntimeWorkoutDatabase
): RuntimeRepositoryMap {
  return {
    exercise: new mod.SqliteExerciseRepository(db),
    equipmentProfile: new mod.SqliteEquipmentProfileRepository(db),
    mesocycle: new mod.SqliteMesocycleRepository(db),
  };
}

export function createWorkoutSqliteRpcManager(
  options: WorkoutSqliteRpcManagerOptions
): WorkoutSqliteRpcManager {
  const {
    sqliteFilePath,
    defaultSqliteFilePath,
    resetOnBoot = false,
    loadDataAccessModule,
  } = options;

  const isResetAllowed =
    !defaultSqliteFilePath || sqliteFilePath !== defaultSqliteFilePath;

  let hasBooted = false;
  let activeDb: RuntimeWorkoutDatabase | null = null;
  let statePromise: Promise<{
    db: RuntimeWorkoutDatabase;
    repos: RuntimeRepositoryMap;
  }> | null = null;

  const assertResetAllowed = () => {
    if (!isResetAllowed) {
      throw new WorkoutRpcBadRequestError(
        `Refusing to reset default local development SQLite database (${sqliteFilePath}). Configure WORKOUT_SQLITE_PATH to reset an isolated database.`
      );
    }
  };

  const getState = () => {
    if (!statePromise) {
      statePromise = (async () => {
        mkdirSync(dirname(sqliteFilePath), { recursive: true });
        const mod = await loadDataAccessModule();
        const db = await mod.createSqliteWorkoutDatabase(sqliteFilePath);
        if (!hasBooted && resetOnBoot && isResetAllowed) {
          await db.reset();
        }
        activeDb = db;
        hasBooted = true;
        return {
          db,
          repos: createRepositories(mod, db),
        };
      })();
    }
    return statePromise;
  };

  const resetDatabase = async (): Promise<{
    reset: true;
    sqliteFilePath: string;
  }> => {
    assertResetAllowed();
    const current = await getState();
    await current.db.reset();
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
      throw new WorkoutRpcBadRequestError(
        `Unknown method: __admin.${String(methodName)}`
      );
    }

    const { repos } = await getState();
    if (!repoName || !(repoName in repos)) {
      throw new WorkoutRpcBadRequestError(
        `Unknown repository: ${String(repoName)}`
      );
    }

    const targetRepo = repos[repoName];
    const fn = methodName ? targetRepo[methodName] : undefined;
    if (typeof fn !== 'function') {
      throw new WorkoutRpcBadRequestError(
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
