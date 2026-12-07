import {
  createSqliteWorkoutDatabaseFromDriver,
  EquipmentProfileRepository,
  ExerciseRepository,
  MesocycleRepository,
  seedExampleMesocycle,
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
 * ADR 0001 async seam. First launch seeds the 90-Exercise catalog, the
 * default Equipment Profile, and the example Mesocycle (JEF-18's demo
 * data); every later boot re-runs the idempotent seeds. A completed or
 * deleted example Mesocycle stays exactly as the user left it. Fresh
 * start: nothing migrates from the web dev harness.
 * The MesocycleRepository rides the same single database and driver port —
 * the Mesocycles and Today screens consume it from here.
 */
export async function openWorkoutRepositories(): Promise<WorkoutRepositories> {
  const database = await createSqliteWorkoutDatabaseFromDriver(
    createExpoSqliteDriver(WORKOUT_DATABASE_NAME)
  );

  const mesocycleRepository = new SqliteMesocycleRepository(database);
  await seedExampleMesocycle(database);

  return {
    exerciseRepository: new SqliteExerciseRepository(database),
    equipmentProfileRepository: new SqliteEquipmentProfileRepository(database),
    mesocycleRepository,
  };
}
