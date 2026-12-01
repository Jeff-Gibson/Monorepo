import { DatabaseSync } from 'node:sqlite';
import {
  createDefaultEquipmentProfile,
  DEFAULT_EQUIPMENT_PROFILE_ID,
  SEEDED_EXERCISES,
} from '@monorepo/workout-domain';

export interface WorkoutDatabase {
  readonly sqlite: DatabaseSync;
  close(): Promise<void>;
}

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
`;

export async function createSqliteWorkoutDatabase(
  filename: string = ':memory:'
): Promise<WorkoutDatabase> {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec(SCHEMA_SQL);

  // Seed default catalog if exercises table is empty
  const countRow = sqlite
    .prepare('SELECT COUNT(*) as count FROM exercises')
    .get() as { count: number } | undefined;

  if (!countRow || Number(countRow.count) === 0) {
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

  return {
    sqlite,
    async close() {
      sqlite.close();
    },
  };
}
