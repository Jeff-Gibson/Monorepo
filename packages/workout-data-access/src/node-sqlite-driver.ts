import { DatabaseSync } from 'node:sqlite';
import {
  createSqliteWorkoutDatabaseFromDriver,
  type SqliteDriver,
  type WorkoutDatabase,
} from './sqlite-database';

/**
 * The node:sqlite driver: default storage backend for the web dev harness
 * and the vitest suites. This is the only data-access source that touches a
 * Node built-in — React Native's Metro bundler has no `node:` resolver, so
 * it stays behind the package's main entry and out of the `./core` entry
 * that on-device apps bundle (apps/workout-native injects the expo-sqlite
 * adapter instead; JEF-17's first EAS build failed bundling on exactly this
 * boundary).
 */
export function createNodeSqliteDriver(filename: string): SqliteDriver {
  const sqlite = new DatabaseSync(filename);
  return {
    exec: (sql) => sqlite.exec(sql),
    prepare: (sql) => sqlite.prepare(sql),
    close: () => sqlite.close(),
  };
}

/**
 * Node convenience: opens the SQLite file (in-memory by default) on the
 * node:sqlite driver and runs the boot-time schema and idempotent catalog
 * seed.
 */
export async function createSqliteWorkoutDatabase(
  filename = ':memory:'
): Promise<WorkoutDatabase> {
  return createSqliteWorkoutDatabaseFromDriver(
    createNodeSqliteDriver(filename)
  );
}
