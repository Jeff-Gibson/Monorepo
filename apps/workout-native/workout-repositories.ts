import {
  createSqliteWorkoutDatabaseFromDriver,
  SqliteEquipmentProfileRepository,
  SqliteExerciseRepository,
  WorkoutDatabase,
} from '@monorepo/workout-data-access';
import { createExpoSqliteDriver } from './expo-sqlite-driver';

export interface WorkoutRepositories {
  readonly database: WorkoutDatabase;
  readonly exerciseRepository: SqliteExerciseRepository;
  readonly equipmentProfileRepository: SqliteEquipmentProfileRepository;
}

export const WORKOUT_DATABASE_NAME = 'workout.sqlite';

/**
 * Opens the on-device SQLite database and hands out repositories behind the
 * ADR 0001 async seam. First launch seeds the 90-Exercise catalog and the
 * default Equipment Profile; every later boot re-runs the idempotent
 * per-row seed. Fresh start: nothing migrates from the web dev harness.
 *
 * MesocycleRepository is intentionally unwired in this slice; it arrives with
 * the Today screen ticket.
 */
export async function openWorkoutRepositories(): Promise<WorkoutRepositories> {
  const database = await createSqliteWorkoutDatabaseFromDriver(
    createExpoSqliteDriver(WORKOUT_DATABASE_NAME)
  );

  return {
    database,
    exerciseRepository: new SqliteExerciseRepository(database),
    equipmentProfileRepository: new SqliteEquipmentProfileRepository(database),
  };
}
