import { describe, expect, it } from 'vitest';
import {
  getPrebuiltSplitTemplate,
  getTodayWorkoutContext,
  type Mesocycle,
} from '@monorepo/workout-domain';
import {
  createSqliteWorkoutDatabase,
  SqliteMesocycleRepository,
} from './index';
import {
  EXAMPLE_MESOCYCLE_ID,
  seedExampleMesocycle,
} from './seed-example-mesocycle';

async function openExampleSeededDatabase() {
  const database = await createSqliteWorkoutDatabase(':memory:');
  await seedExampleMesocycle(database);
  return database;
}

function requireMesocycle(mesocycle: Mesocycle | null): Mesocycle {
  if (mesocycle === null) {
    throw new Error('Expected the seeded example Mesocycle to load.');
  }
  return mesocycle;
}

describe('Example Mesocycle seed (JEF-18 demo data, ensure-by-id)', () => {
  it('seeds one Active example Mesocycle whose Today pickup is Week 1, Day 1, Push A', async () => {
    const database = await openExampleSeededDatabase();
    const repository = new SqliteMesocycleRepository(database);

    const active = requireMesocycle(await repository.findActive());
    expect(active.id).toBe(EXAMPLE_MESOCYCLE_ID);
    expect(active.name).toBe('Example Mesocycle — Push / Pull / Lower');
    expect(active.status).toBe('Active');
    expect(active.workoutsPerWeek).toBe(3);
    expect(active.microcycleCount).toBe(5);
    expect(active.loadUnit).toBe('lbs');
    expect(active.startMethod).toBe('PrebuiltTemplate');
    expect(active.templateId).toBe('PushPullLegs');
    expect(active.musclePriorities).toEqual(
      getPrebuiltSplitTemplate('PushPullLegs').defaultMusclePriorities
    );

    const today = getTodayWorkoutContext(active);
    if (today === null) {
      throw new Error('Expected a pickup workout for the seeded Mesocycle.');
    }
    expect(today.microcycle.weekNumber).toBe(1);
    expect(today.microcycle.targetRir).toBe(3);
    expect(today.microcycle.isDeload).toBe(false);
    expect(today.workout.dayNumber).toBe(1);
    expect(today.workout.label).toBe('Push A');
    expect(today.workout.status).toBe('Planned');
    expect(today.workout.sorenessRatings).toEqual({});
    expect(today.totalSets).toBe(13);
    expect(today.estimatedMinutes).toBe(52);
    expect(today.slots.every((slot) => slot.slot.biofeedback === null)).toBe(
      true
    );

    expect(
      today.slots.map((slot) => ({
        muscle: slot.primaryMuscleGroup,
        exercise: slot.exercise?.name ?? 'missing exercise',
        setCount: slot.setCount,
      }))
    ).toEqual([
      {
        muscle: 'Chest',
        exercise: 'Barbell Bench Press',
        setCount: 4,
      },
      {
        muscle: 'Chest',
        exercise: 'Incline Dumbbell Bench Press',
        setCount: 3,
      },
      {
        muscle: 'Side Delts',
        exercise: 'Cable Lateral Raise',
        setCount: 3,
      },
      {
        muscle: 'Triceps',
        exercise: 'Overhead Cable Triceps Extension',
        setCount: 3,
      },
    ]);
  });

  it('seeds the bench press prescription at 205 lbs × 8 and leaves the other slots unseeded', async () => {
    const database = await openExampleSeededDatabase();
    const repository = new SqliteMesocycleRepository(database);
    const active = requireMesocycle(await repository.findActive());
    const today = getTodayWorkoutContext(active);
    if (today === null) {
      throw new Error('Expected a pickup workout for the seeded Mesocycle.');
    }

    const [bench, ...unseededSlots] = today.slots;
    expect(bench.exercise?.name).toBe('Barbell Bench Press');
    expect(bench.isUnseeded).toBe(false);
    expect(bench.prescription).toEqual({
      targetRir: 3,
      targetLoad: 205,
      targetReps: 8,
    });

    expect(unseededSlots).toHaveLength(3);
    for (const slot of unseededSlots) {
      expect(slot.isUnseeded).toBe(true);
      expect(slot.prescription.targetLoad).toBeNull();
      expect(slot.prescription.targetReps).toBeNull();
      expect(slot.prescription.targetRir).toBe(3);
    }
  });

  it('is idempotent: later boots neither duplicate the seed nor reset completed workouts', async () => {
    const database = await openExampleSeededDatabase();
    await seedExampleMesocycle(database); // second boot
    const repository = new SqliteMesocycleRepository(database);
    expect((await repository.findAll()).length).toBe(1);

    // Train the first workout: start, then finish.
    const active = requireMesocycle(await repository.findActive());
    const week1 = active.microcycles.find(
      (microcycle) => microcycle.weekNumber === 1
    );
    const pushA = week1?.workouts.find(
      (workout) => workout.dayNumber === 1 && workout.label === 'Push A'
    );
    if (!pushA) {
      throw new Error('Expected the seeded Push A workout to exist.');
    }

    const started = await repository.startWorkout(active.id, pushA.id);
    const trained = await repository.completeWorkout(started.id, pushA.id);
    expect(
      trained.microcycles
        .flatMap((microcycle) => microcycle.workouts)
        .find((workout) => workout.id === pushA.id)?.status
    ).toBe('Completed');

    // Third boot: the seed must neither duplicate nor reset anything.
    await seedExampleMesocycle(database);
    expect((await repository.findAll()).length).toBe(1);
    const afterReboot = requireMesocycle(await repository.findActive());
    const completedWorkout = afterReboot.microcycles
      .flatMap((microcycle) => microcycle.workouts)
      .find((workout) => workout.id === pushA.id);
    expect(completedWorkout?.status).toBe('Completed');
    expect(completedWorkout?.completedAt).not.toBeNull();

    // Today advanced to the next planned workout.
    const nextToday = getTodayWorkoutContext(afterReboot);
    expect(nextToday?.workout.dayNumber).toBe(2);
    expect(nextToday?.workout.label).toBe('Pull A');
  });

  it('never resurrects a soft-deleted example Mesocycle', async () => {
    const database = await openExampleSeededDatabase();
    const repository = new SqliteMesocycleRepository(database);
    await repository.softDelete(EXAMPLE_MESOCYCLE_ID);

    await seedExampleMesocycle(database); // next boot

    expect(await repository.findActive()).toBeNull();
    expect((await repository.findAll({ includeDeleted: true })).length).toBe(1);
  });

  it('never runs from the default catalog boot: a bare database still has zero Mesocycles', async () => {
    const database = await createSqliteWorkoutDatabase(':memory:');
    const repository = new SqliteMesocycleRepository(database);
    expect(await repository.findActive()).toBeNull();
    expect(await repository.findAll()).toEqual([]);
  });
});
