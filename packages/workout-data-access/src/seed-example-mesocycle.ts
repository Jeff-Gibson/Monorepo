import {
  createMaterializedMesocycle,
  type DraftScheduledWorkout,
  getPrebuiltSplitTemplate,
  SEEDED_EXERCISES,
} from '@monorepo/workout-domain';
import type { WorkoutDatabase } from './sqlite-database';
import { SqliteMesocycleRepository } from './sqlite-mesocycle-repository';

/**
 * Example Mesocycle seed (JEF-18): ensures one demoable Mesocycle exists
 * on-device so the Today screen → active logger loop is demonstrable
 * before the Mesocycle builder arrives (JEF-19).
 *
 * Called ONLY from the native app's repository boot
 * (openWorkoutRepositories) — never from createSqliteWorkoutDatabase's
 * default catalog seed, because the frozen web harness's e2e asserts
 * "No active Mesocycle scheduled." on a fresh database.
 *
 * Idempotency is ensure-by-mesocycle-id (the Equipment Profile seed's
 * convention), NOT per-row INSERT OR IGNORE: createMaterializedMesocycle
 * mints fresh UUIDs for every microcycle/workout/slot/set row, so an
 * unconditional re-save would duplicate children under new ids. A
 * completed — or soft-deleted — example stays exactly as the user left
 * it; the seed never resets or resurrects anything.
 */
export const EXAMPLE_MESOCYCLE_ID = '00000000-0000-4000-8000-0000000000a1';

const EXAMPLE_MESOCYCLE_NAME = 'Example Mesocycle — Push / Pull / Lower';

// Deterministic rows, matching the Exercise catalog seed's timestamp.
const EXAMPLE_MESOCYCLE_SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

interface ExampleSlotSpec {
  readonly orderIndex: number;
  readonly exerciseName: string;
  readonly week1SetCount: number;
}

interface ExampleDaySpec {
  readonly dayNumber: number;
  readonly label: string;
  readonly slots: readonly ExampleSlotSpec[];
}

// The merged design direction's demo day: Push A previews Barbell Bench
// Press, Incline Dumbbell Bench Press, Cable Lateral Raise, and Overhead
// Cable Triceps Extension — all real names in the 90-Exercise catalog.
// Exercises resolve by NAME (not hardcoded id) so the seed is robust to
// catalog reorderings.
const EXAMPLE_DAYS: readonly ExampleDaySpec[] = [
  {
    dayNumber: 1,
    label: 'Push A',
    slots: [
      {
        orderIndex: 1,
        exerciseName: 'Barbell Bench Press',
        week1SetCount: 4,
      },
      {
        orderIndex: 2,
        exerciseName: 'Incline Dumbbell Bench Press',
        week1SetCount: 3,
      },
      {
        orderIndex: 3,
        exerciseName: 'Cable Lateral Raise',
        week1SetCount: 3,
      },
      {
        orderIndex: 4,
        exerciseName: 'Overhead Cable Triceps Extension',
        week1SetCount: 3,
      },
    ],
  },
  {
    dayNumber: 2,
    label: 'Pull A',
    slots: [
      {
        orderIndex: 1,
        exerciseName: 'Neutral Grip Lat Pulldown',
        week1SetCount: 4,
      },
      {
        orderIndex: 2,
        exerciseName: 'Chest-Supported Machine Row',
        week1SetCount: 3,
      },
      {
        orderIndex: 3,
        exerciseName: 'Reverse Pec Deck Flye',
        week1SetCount: 3,
      },
      {
        orderIndex: 4,
        exerciseName: 'Incline Dumbbell Curl',
        week1SetCount: 3,
      },
    ],
  },
  {
    dayNumber: 3,
    label: 'Legs A',
    slots: [
      {
        orderIndex: 1,
        exerciseName: 'High Bar Back Squat',
        week1SetCount: 4,
      },
      {
        orderIndex: 2,
        exerciseName: 'Seated Leg Curl',
        week1SetCount: 3,
      },
      {
        orderIndex: 3,
        exerciseName: 'Seated Leg Extension',
        week1SetCount: 3,
      },
      {
        orderIndex: 4,
        exerciseName: 'Standing Calf Raise',
        week1SetCount: 3,
      },
    ],
  },
];

function requireSeededExercise(exerciseName: string) {
  const exercise = SEEDED_EXERCISES.find(
    (candidate) => candidate.name === exerciseName
  );
  if (!exercise) {
    throw new Error(
      `Example Mesocycle seed references unknown Exercise: ${exerciseName}`
    );
  }
  return exercise;
}

function buildExampleMesocycleDraft(): readonly DraftScheduledWorkout[] {
  return EXAMPLE_DAYS.map((day) => ({
    dayNumber: day.dayNumber,
    label: day.label,
    slots: day.slots.map((slot) => {
      const exercise = requireSeededExercise(slot.exerciseName);
      return {
        id: `example-day-${day.dayNumber}-slot-${slot.orderIndex}`,
        orderIndex: slot.orderIndex,
        muscleGroup: exercise.primaryMuscleGroup,
        exerciseId: exercise.id,
        week1SetCount: slot.week1SetCount,
        deloadSetCount: Math.max(1, Math.floor(slot.week1SetCount / 2)),
      };
    }),
  }));
}

/**
 * Ensures the example Mesocycle exists in the given database. Safe to run
 * on every boot: after the first creation this is a single
 * id-by-id existence read.
 */
export async function seedExampleMesocycle(
  database: WorkoutDatabase
): Promise<void> {
  const repository = new SqliteMesocycleRepository(database);

  // includeDeleted: a soft-deleted example must STAY deleted — the seed
  // never resurrects what the user removed (the catalog seed's law).
  const existing = await repository.findById(EXAMPLE_MESOCYCLE_ID, {
    includeDeleted: true,
  });
  if (existing !== null) {
    return;
  }

  const benchPress = requireSeededExercise('Barbell Bench Press');

  await repository.create(
    createMaterializedMesocycle({
      id: EXAMPLE_MESOCYCLE_ID,
      name: EXAMPLE_MESOCYCLE_NAME,
      workoutsPerWeek: 3,
      microcycleCount: 5,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'PushPullLegs',
      musclePriorities:
        getPrebuiltSplitTemplate('PushPullLegs').defaultMusclePriorities,
      draftWorkouts: buildExampleMesocycleDraft(),
      // Showcase both prescription display states on the demo day: the
      // bench press carries a real target while its slot neighbors stay
      // unseeded, so Set 1 logging demonstrates the carry-forward law.
      seededPrescriptionsByExerciseId: {
        [benchPress.id]: { targetLoad: 205, targetReps: 8 },
      },
      now: EXAMPLE_MESOCYCLE_SEED_TIMESTAMP,
    })
  );
}
