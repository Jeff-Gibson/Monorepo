import { describe, it, expect } from 'vitest';
import {
  createMaterializedMesocycle,
  getDefaultMusclePriorities,
  getMesocycleMatrixSummary,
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

  it('persists live active Workout mutations immediately to SQLite (startWorkout, saveSetRow with Week 1 Set 1 carry-forward, addSetRow, removeSetRow soft-delete, swapExerciseSlot todayOnly vs remainingMicrocycles, and completeWorkout)', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const mesoRepo1 = new SqliteMesocycleRepository(db);

    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize',
      Hamstrings: 'Grow',
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const hackSquat = SEEDED_EXERCISES.find((e) => e.name === 'Hack Squat')!;
    const frontSquat = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Front Squat'
    )!;
    const legCurl = SEEDED_EXERCISES.find(
      (e) => e.name === 'Seated Leg Curl'
    )!;

    const initialMeso = createMaterializedMesocycle({
      name: 'Live Logger Block',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Lower Body A',
          slots: [
            {
              id: 'll-1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
            {
              id: 'll-2',
              orderIndex: 2,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower Body B',
          slots: [
            {
              id: 'll-3',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
          ],
        },
      ],
      seededPrescriptionsByExerciseId: {
        [legCurl.id]: { targetLoad: 130, targetReps: 12 },
      },
      now: '2026-06-10T08:00:00.000Z',
    });

    await mesoRepo1.save(initialMeso);

    const week1Day1 = initialMeso.microcycles[0].workouts[0];

    // 1. Start Workout and verify immediate SQLite persistence across a fresh repository instance
    await mesoRepo1.startWorkout(
      initialMeso.id,
      week1Day1.id,
      '2026-06-10T08:05:00.000Z'
    );

    const restartRepo1 = new SqliteMesocycleRepository(db);
    const afterStart = await restartRepo1.findById(initialMeso.id);
    expect(afterStart?.microcycles[0].workouts[0].status).toBe('InProgress');

    // 2. Log SetRow 1 on unseeded Squat (225 x 8, completed: true) and verify Set 1 carry-forward persists to SQLite immediately
    const squatSlot = afterStart!.microcycles[0].workouts[0].exerciseSlots[0];
    await restartRepo1.saveSetRow(
      initialMeso.id,
      squatSlot.setRows[0].id,
      { loggedLoad: 225, loggedReps: 8, completed: true },
      '2026-06-10T08:10:00.000Z'
    );

    const restartRepo2 = new SqliteMesocycleRepository(db);
    const afterSet1 = await restartRepo2.findById(initialMeso.id);
    const persistedSquatRows =
      afterSet1!.microcycles[0].workouts[0].exerciseSlots[0].setRows;
    expect(
      persistedSquatRows.map((r) => ({
        setNumber: r.setNumber,
        loggedLoad: r.loggedLoad,
        loggedReps: r.loggedReps,
        completed: r.completed,
      }))
    ).toEqual([
      { setNumber: 1, loggedLoad: 225, loggedReps: 8, completed: true },
      { setNumber: 2, loggedLoad: 225, loggedReps: 8, completed: false },
      { setNumber: 3, loggedLoad: 225, loggedReps: 8, completed: false },
    ]);

    // 3. Add a SetRow (+ Add Set) and Remove an uncompleted SetRow, verifying soft-delete (deletedAt) in SQLite
    const afterAdd = await restartRepo2.addSetRow(
      initialMeso.id,
      squatSlot.id,
      '2026-06-10T08:12:00.000Z'
    );
    const rowsAfterAdd =
      afterAdd.microcycles[0].workouts[0].exerciseSlots[0].setRows;
    expect(rowsAfterAdd.length).toBe(4);
    expect(rowsAfterAdd[3].setNumber).toBe(4);
    expect(rowsAfterAdd[3].loggedLoad).toBe(225);
    expect(rowsAfterAdd[3].loggedReps).toBe(8);

    const row3IdToRemove = rowsAfterAdd[2].id;
    await restartRepo2.removeSetRow(
      initialMeso.id,
      squatSlot.id,
      row3IdToRemove,
      '2026-06-10T08:14:00.000Z'
    );

    const restartRepo3 = new SqliteMesocycleRepository(db);
    const activeAfterRemove = await restartRepo3.findById(initialMeso.id);
    const activeRows =
      activeAfterRemove!.microcycles[0].workouts[0].exerciseSlots[0].setRows;
    expect(activeRows.length).toBe(3);
    expect(activeRows.map((r) => r.setNumber)).toEqual([1, 2, 3]);

    const includingDeleted = await restartRepo3.findById(initialMeso.id, {
      includeDeleted: true,
    });
    const allRowsInSqlite =
      includingDeleted!.microcycles[0].workouts[0].exerciseSlots[0].setRows;
    expect(allRowsInSqlite.length).toBe(4);
    const softDeletedRow = allRowsInSqlite.find((r) => r.id === row3IdToRemove);
    expect(softDeletedRow?.deletedAt).toBe('2026-06-10T08:14:00.000Z');

    // 4. Swap Exercise for todayOnly vs remainingMicrocycles
    await restartRepo3.swapExerciseSlot(initialMeso.id, {
      workoutId: week1Day1.id,
      exerciseSlotId: squatSlot.id,
      newExerciseId: hackSquat.id,
      scope: 'todayOnly',
      now: '2026-06-10T08:20:00.000Z',
    });

    const afterTodaySwap = await restartRepo3.findById(initialMeso.id);
    expect(
      afterTodaySwap!.microcycles[0].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(hackSquat.id);
    expect(
      afterTodaySwap!.microcycles[1].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(squat.id);

    // Complete Week 1 Day 1 and check SQLite state + Calendar Matrix summary
    const afterCompleteW1D1 = await restartRepo3.completeWorkout(
      initialMeso.id,
      week1Day1.id,
      '2026-06-10T08:45:00.000Z'
    );
    expect(afterCompleteW1D1.microcycles[0].workouts[0].status).toBe(
      'Completed'
    );
    expect(afterCompleteW1D1.microcycles[0].workouts[0].completedAt).toBe(
      '2026-06-10T08:45:00.000Z'
    );

    const matrixAfterW1D1 = getMesocycleMatrixSummary(
      afterCompleteW1D1,
      SEEDED_EXERCISES
    );
    expect(matrixAfterW1D1.completedWorkouts).toBe(1);
    expect(matrixAfterW1D1.nextWorkout).toEqual({
      workoutId: afterCompleteW1D1.microcycles[0].workouts[1].id,
      weekNumber: 1,
      dayNumber: 2,
    });

    // Now on Week 1 Day 2, swap Slot 1 with scope: 'remainingMicrocycles' -> Front Squat
    const week1Day2 = afterCompleteW1D1.microcycles[0].workouts[1];
    const w1d2Slot1 = week1Day2.exerciseSlots[0];
    await restartRepo3.swapExerciseSlot(initialMeso.id, {
      workoutId: week1Day2.id,
      exerciseSlotId: w1d2Slot1.id,
      newExerciseId: frontSquat.id,
      scope: 'remainingMicrocycles',
      now: '2026-06-12T08:00:00.000Z',
    });

    const restartRepo4 = new SqliteMesocycleRepository(db);
    const afterRemainingSwap = await restartRepo4.findById(initialMeso.id);
    for (let w = 0; w < 4; w++) {
      expect(
        afterRemainingSwap!.microcycles[w].workouts[1].exerciseSlots[0]
          .exerciseId
      ).toBe(frontSquat.id);
    }
  });
});

