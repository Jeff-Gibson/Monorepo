import { DatabaseSync } from 'node:sqlite';
import {
  createDefaultEquipmentProfile,
  DEFAULT_EQUIPMENT_PROFILE_ID,
  SEEDED_EXERCISES,
} from '@monorepo/workout-domain';

/**
 * Minimal sync SQLite surface the repositories actually use. Both bundled
 * drivers implement it: node:sqlite (web dev harness + tests) and the
 * on-device expo-sqlite adapter living in apps/workout-native.
 */
export interface SqliteStatement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): unknown;
}

export interface SqliteDriver {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

export interface WorkoutDatabase {
  readonly sqlite: SqliteDriver;
  reset(): Promise<void>;
  close(): Promise<void>;
}

export function createNodeSqliteDriver(filename: string): SqliteDriver {
  const sqlite = new DatabaseSync(filename);
  return {
    exec: (sql) => sqlite.exec(sql),
    prepare: (sql) => sqlite.prepare(sql),
    close: () => sqlite.close(),
  };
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

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS exercises (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    primary_muscle_group TEXT NOT NULL,
    secondary_muscle_groups_json TEXT NOT NULL,
    equipment_type TEXT NOT NULL,
    min_load_increment REAL NOT NULL,
    is_custom INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS equipment_profiles (
    id TEXT PRIMARY KEY,
    available_equipment_types_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS mesocycles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    workouts_per_week INTEGER NOT NULL,
    microcycle_count INTEGER NOT NULL,
    load_unit TEXT NOT NULL,
    start_method TEXT NOT NULL,
    template_id TEXT,
    source_mesocycle_id TEXT,
    muscle_priorities_json TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS microcycles (
    id TEXT PRIMARY KEY,
    mesocycle_id TEXT NOT NULL,
    week_number INTEGER NOT NULL,
    target_rir INTEGER NOT NULL,
    is_deload INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS workouts (
    id TEXT PRIMARY KEY,
    microcycle_id TEXT NOT NULL,
    day_number INTEGER NOT NULL,
    label TEXT NOT NULL,
    status TEXT NOT NULL,
    soreness_ratings_json TEXT NOT NULL DEFAULT '{}',
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS exercise_slots (
    id TEXT PRIMARY KEY,
    workout_id TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    muscle_group TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    biofeedback_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE IF NOT EXISTS set_rows (
    id TEXT PRIMARY KEY,
    exercise_slot_id TEXT NOT NULL,
    set_number INTEGER NOT NULL,
    target_rir INTEGER NOT NULL,
    target_load REAL,
    target_reps INTEGER,
    logged_load REAL,
    logged_reps INTEGER,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
`;

function seedDefaultWorkoutCatalog(sqlite: SqliteDriver): void {
  // Idempotent per-row seed: INSERT OR IGNORE on every boot, so app updates can
  // add catalog Exercises later while existing rows (including soft-deleted
  // ones) are left untouched.
  const insertStmt = sqlite.prepare(`
    INSERT OR IGNORE INTO exercises (
      id,
      name,
      primary_muscle_group,
      secondary_muscle_groups_json,
      equipment_type,
      min_load_increment,
      is_custom,
      created_at,
      updated_at,
      deleted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  sqlite.exec('BEGIN TRANSACTION');
  try {
    for (const ex of SEEDED_EXERCISES) {
      insertStmt.run(
        ex.id,
        ex.name,
        ex.primaryMuscleGroup,
        JSON.stringify(ex.secondaryMuscleGroups),
        ex.equipmentType,
        ex.minLoadIncrement,
        ex.isCustom ? 1 : 0,
        ex.createdAt,
        ex.updatedAt,
        ex.deletedAt
      );
    }
    sqlite.exec('COMMIT');
  } catch (err) {
    sqlite.exec('ROLLBACK');
    throw err;
  }

  // Ensure default EquipmentProfile exists
  const profileRow = sqlite
    .prepare('SELECT id FROM equipment_profiles WHERE id = ?')
    .get(DEFAULT_EQUIPMENT_PROFILE_ID) as { id: string } | undefined;

  if (!profileRow) {
    const defaultProfile = createDefaultEquipmentProfile({
      id: DEFAULT_EQUIPMENT_PROFILE_ID,
      now: '2026-01-01T00:00:00.000Z',
    });
    sqlite
      .prepare(
        `
      INSERT INTO equipment_profiles (
        id,
        available_equipment_types_json,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?)
    `
      )
      .run(
        defaultProfile.id,
        JSON.stringify(defaultProfile.availableEquipmentTypes),
        defaultProfile.createdAt,
        defaultProfile.updatedAt,
        defaultProfile.deletedAt
      );
  }
}

export async function resetSqliteWorkoutDatabase(
  db: Pick<WorkoutDatabase, 'sqlite'>
): Promise<void> {
  db.sqlite.exec(RESET_TABLES_SQL);
  seedDefaultWorkoutCatalog(db.sqlite);
}

export async function createSqliteWorkoutDatabaseFromDriver(
  sqlite: SqliteDriver
): Promise<WorkoutDatabase> {
  sqlite.exec(SCHEMA_SQL);
  seedDefaultWorkoutCatalog(sqlite);

  return {
    sqlite,
    async reset() {
      await resetSqliteWorkoutDatabase({ sqlite });
    },
    async close() {
      sqlite.close();
    },
  };
}

export async function createSqliteWorkoutDatabase(
  filename = ':memory:'
): Promise<WorkoutDatabase> {
  return createSqliteWorkoutDatabaseFromDriver(
    createNodeSqliteDriver(filename)
  );
}
