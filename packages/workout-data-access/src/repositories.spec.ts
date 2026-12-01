import { describe, it, expect } from 'vitest';
import {
  createMaterializedMesocycle,
  getDefaultMusclePriorities,
  SEEDED_EXERCISES,
} from '@monorepo/workout-domain';
import {
  createSqliteWorkoutDatabase,
  SqliteExerciseRepository,
  SqliteEquipmentProfileRepository,
  SqliteMesocycleRepository,
} from './index';

describe('Seam 2: Async Repository Contracts (SQLite Integration)', () => {
  it('initializes ExerciseRepository with the 86 seeded Exercises in SQLite and queries by search, Primary Muscle Group, and Equipment Type', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const exerciseRepo = new SqliteExerciseRepository(db);

    const allExercises = await exerciseRepo.listAll();
    expect(allExercises.length).toBe(86);

    const chestCable = await exerciseRepo.query({
      primaryMuscleGroup: 'Chest',
      equipmentType: 'Cable',
    });
    expect(chestCable.map((ex) => ex.name)).toEqual(['Cable Chest Flye']);

    const latSearch = await exerciseRepo.query({
      searchQuery: 'Pulldown',
      primaryMuscleGroup: 'Back',
    });
    expect(latSearch.map((ex) => ex.name)).toEqual([
      'Neutral Grip Lat Pulldown',
      'Wide Grip Lat Pulldown',
      'Cable Straight-Arm Pulldown',
    ]);

    const byId = await exerciseRepo.getById(chestCable[0].id);
    expect(byId).toEqual(chestCable[0]);
  });

  it('persists custom Exercises with UUIDv4 and sync timestamps and respects soft-delete (deletedAt) semantics', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const exerciseRepo = new SqliteExerciseRepository(db);

    const created = await exerciseRepo.createCustom({
      name: 'Prime Plate-Loaded Chest Press',
      primaryMuscleGroup: 'Chest',
      secondaryMuscleGroups: ['Front Delts', 'Triceps'],
      equipmentType: 'Machine',
      minLoadIncrement: 2.5,
      now: '2026-03-10T08:30:00.000Z',
    });

    const uuidV4Regex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(created.id).toMatch(uuidV4Regex);
    expect(created.isCustom).toBe(true);
    expect(created.createdAt).toBe('2026-03-10T08:30:00.000Z');
    expect(created.updatedAt).toBe('2026-03-10T08:30:00.000Z');
    expect(created.deletedAt).toBeNull();

    // Verify a second repository instance on the same SQLite database sees the persisted custom Exercise
    const secondRepoInstance = new SqliteExerciseRepository(db);
    const searchHits = await secondRepoInstance.query({
      searchQuery: 'Prime Plate-Loaded',
      primaryMuscleGroup: 'Chest',
    });
    expect(searchHits).toEqual([created]);

    // Soft-delete the custom exercise and confirm it is hidden from active queries but preserved with deletedAt in SQLite
    const deleted = await secondRepoInstance.softDelete(
      created.id,
      '2026-03-10T09:00:00.000Z'
    );
    expect(deleted).toEqual({
      ...created,
      updatedAt: '2026-03-10T09:00:00.000Z',
      deletedAt: '2026-03-10T09:00:00.000Z',
    });

    const afterDeleteActive = await secondRepoInstance.getById(created.id);
    expect(afterDeleteActive).toBeNull();

    const activeList = await secondRepoInstance.listAll();
    expect(activeList.length).toBe(86);

    const listIncludingDeleted = await secondRepoInstance.listAll({
      includeDeleted: true,
    });
    expect(listIncludingDeleted.length).toBe(87);
    const deletedRecord = listIncludingDeleted.find(
      (ex) => ex.id === created.id
    );
    expect(deletedRecord?.deletedAt).toBe('2026-03-10T09:00:00.000Z');
  });

  it('persists EquipmentProfile toggles in SQLite across repository re-instantiation and filters catalog queries against the persisted profile', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const profileRepo1 = new SqliteEquipmentProfileRepository(db);

    const initialProfile = await profileRepo1.getActiveProfile();
    expect(initialProfile.availableEquipmentTypes).toEqual([
      'Barbell',
      'Dumbbell',
      'Machine',
      'Cable',
      'Bodyweight',
    ]);
    expect(initialProfile.deletedAt).toBeNull();

    await profileRepo1.toggleEquipmentType(
      'Machine',
      '2026-03-11T10:00:00.000Z'
    );
    const afterCableOff = await profileRepo1.toggleEquipmentType(
      'Cable',
      '2026-03-11T10:01:00.000Z'
    );
    expect(afterCableOff.availableEquipmentTypes).toEqual([
      'Barbell',
      'Dumbbell',
      'Bodyweight',
    ]);
    expect(afterCableOff.updatedAt).toBe('2026-03-11T10:01:00.000Z');

    // Simulate app restart with a fresh repository instance attached to the same SQLite database
    const profileRepo2 = new SqliteEquipmentProfileRepository(db);
    const reloadedProfile = await profileRepo2.getActiveProfile();
    expect(reloadedProfile.availableEquipmentTypes).toEqual([
      'Barbell',
      'Dumbbell',
      'Bodyweight',
    ]);
    expect(reloadedProfile.updatedAt).toBe('2026-03-11T10:01:00.000Z');

    const exerciseRepo = new SqliteExerciseRepository(db);
    const availableChestExercises = await exerciseRepo.query({
      primaryMuscleGroup: 'Chest',
      equipmentProfile: reloadedProfile,
    });
    expect(availableChestExercises.map((ex) => ex.name)).toEqual([
      'Incline Dumbbell Bench Press',
      'Barbell Bench Press',
      'Incline Barbell Bench Press',
      'Flat Dumbbell Bench Press',
      'Chest Dip',
    ]);
  });

  it('persists and retrieves a full materialized Mesocycle graph (Microcycles, Workouts, ExerciseSlots, SetRows) in SQLite and enforces soft-delete semantics', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const mesoRepo1 = new SqliteMesocycleRepository(db);

    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const mesocycle = createMaterializedMesocycle({
      name: 'Upper / Lower Block #2',
      workoutsPerWeek: 4,
      microcycleCount: 5,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      exercises: SEEDED_EXERCISES,
      now: '2026-04-05T14:00:00.000Z',
    });

    const saved = await mesoRepo1.save(mesocycle);
    expect(saved.id).toBe(mesocycle.id);

    // Re-instantiate repository against the same SQLite DB to verify true round-trip persistence
    const mesoRepo2 = new SqliteMesocycleRepository(db);
    const loaded = await mesoRepo2.findById(mesocycle.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe(mesocycle.id);
    expect(loaded?.name).toBe('Upper / Lower Block #2');
    expect(loaded?.workoutsPerWeek).toBe(4);
    expect(loaded?.microcycleCount).toBe(5);
    expect(loaded?.loadUnit).toBe('lbs');
    expect(loaded?.startMethod).toBe('PrebuiltTemplate');
    expect(loaded?.templateId).toBe('UpperLower');
    expect(loaded?.musclePriorities).toEqual(priorities);
    expect(loaded?.microcycles.length).toBe(5);

    for (let w = 0; w < 5; w++) {
      const expectedMicro = mesocycle.microcycles[w];
      const loadedMicro = loaded!.microcycles[w];
      expect(loadedMicro.id).toBe(expectedMicro.id);
      expect(loadedMicro.weekNumber).toBe(w + 1);
      expect(loadedMicro.targetRir).toBe(expectedMicro.targetRir);
      expect(loadedMicro.isDeload).toBe(expectedMicro.isDeload);
      expect(loadedMicro.workouts.length).toBe(4);

      for (let d = 0; d < 4; d++) {
        const expectedWorkout = expectedMicro.workouts[d];
        const loadedWorkout = loadedMicro.workouts[d];
        expect(loadedWorkout.id).toBe(expectedWorkout.id);
        expect(loadedWorkout.dayNumber).toBe(d + 1);
        expect(loadedWorkout.label).toBe(expectedWorkout.label);
        expect(loadedWorkout.status).toBe('Planned');
        expect(loadedWorkout.exerciseSlots.length).toBe(
          expectedWorkout.exerciseSlots.length
        );

        for (let s = 0; s < expectedWorkout.exerciseSlots.length; s++) {
          const expectedSlot = expectedWorkout.exerciseSlots[s];
          const loadedSlot = loadedWorkout.exerciseSlots[s];
          expect(loadedSlot.id).toBe(expectedSlot.id);
          expect(loadedSlot.orderIndex).toBe(s + 1);
          expect(loadedSlot.muscleGroup).toBe(expectedSlot.muscleGroup);
          expect(loadedSlot.exerciseId).toBe(expectedSlot.exerciseId);
          expect(loadedSlot.setRows.length).toBe(expectedSlot.setRows.length);

          for (let r = 0; r < expectedSlot.setRows.length; r++) {
            const expectedRow = expectedSlot.setRows[r];
            const loadedRow = loadedSlot.setRows[r];
            expect(loadedRow).toEqual(expectedRow);
          }
        }
      }
    }

    const activeMeso = await mesoRepo2.findActive();
    expect(activeMeso?.id).toBe(mesocycle.id);

    const allActive = await mesoRepo2.findAll();
    expect(allActive.length).toBe(1);

    // Soft-delete the mesocycle
    const softDeleted = await mesoRepo2.softDelete(
      mesocycle.id,
      '2026-04-06T10:00:00.000Z'
    );
    expect(softDeleted?.deletedAt).toBe('2026-04-06T10:00:00.000Z');

    expect(await mesoRepo2.findById(mesocycle.id)).toBeNull();
    expect(await mesoRepo2.findActive()).toBeNull();
    expect(await mesoRepo2.findAll()).toEqual([]);

    const allIncludingDeleted = await mesoRepo2.findAll({
      includeDeleted: true,
    });
    expect(allIncludingDeleted.length).toBe(1);
    expect(allIncludingDeleted[0].deletedAt).toBe('2026-04-06T10:00:00.000Z');
  });
});

