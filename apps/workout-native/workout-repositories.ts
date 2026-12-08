import {
  createSqliteWorkoutDatabaseFromDriver,
  EquipmentProfileRepository,
  ExerciseRepository,
  MesocycleRepository,
  SqliteEquipmentProfileRepository,
  SqliteExerciseRepository,
  SqliteMesocycleRepository,
} from '@monorepo/workout-data-access/core';
import { createExpoSqliteDriver } from './expo-sqlite-driver';

export interface WorkoutRepositories {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
  readonly mesocycleRepository: MesocycleRepository;
}

export const WORKOUT_DATABASE_NAME = 'workout.sqlite';

/**
 * Opens the on-device SQLite database and hands out repositories behind the
 * ADR 0001 async seam. First launch seeds the 90-Exercise catalog and the
 * default Equipment Profile; every later boot re-runs the idempotent seeds.
 * No Mesocycle is seeded (the example Mesocycle was retired with JEF-33 —
 * it existed only to demo the loop before the builder shipped): the first
 * on-device build creates one, and Today serves that plan. Fresh start:
 * nothing migrates from the web dev harness.
 * The MesocycleRepository rides the same single database and driver port —
 * the Mesocycles and Today screens consume it from here.
 */
export async function openWorkoutRepositories(): Promise<WorkoutRepositories> {
  const database = await createSqliteWorkoutDatabaseFromDriver(
    createExpoSqliteDriver(WORKOUT_DATABASE_NAME)
  );

  return {
    exerciseRepository: new SqliteExerciseRepository(database),
    equipmentProfileRepository: new SqliteEquipmentProfileRepository(database),
    mesocycleRepository: new SqliteMesocycleRepository(database),
  };
}
