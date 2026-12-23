import { describe, it, expect } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import {
  calculateBiofeedbackTrends,
  calculateExerciseProgressionAnalytics,
  calculateVolumeLandmarkAnalytics,
  calculateWeeklyDirectSets,
  createMaterializedMesocycle,
  DEFAULT_VOLUME_LANDMARKS,
  ExerciseSlot,
  getDefaultMusclePriorities,
  getExerciseHistoricalPerformance,
  getMesocycleMatrixSummary,
  needsPostExerciseBiofeedbackPrompt,
  Mesocycle,
  SEEDED_EXERCISES,
} from '@monorepo/workout-domain';
import {
  createSqliteWorkoutDatabase,
  createSqliteWorkoutDatabaseFromDriver,
  SqliteDriver,
  SqliteEquipmentProfileRepository,
  SqliteExerciseRepository,
  SqliteMesocycleRepository,
} from './index';
import * as core from './core';

// node:sqlite closes connections lazily while finalized-pending statements
// linger for GC, so directory cleanup on Windows needs a best-effort retry.
async function removeTempDir(tempDir: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      rmSync(tempDir, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

describe('Seam 2: Async Repository Contracts (SQLite Integration)', () => {
  it('initializes ExerciseRepository with the 90 seeded Exercises in SQLite and queries by search, Primary Muscle Group, and Equipment Type', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const exerciseRepo = new SqliteExerciseRepository(db);

    const allExercises = await exerciseRepo.listAll();
    expect(allExercises.length).toBe(90);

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
    expect(activeList.length).toBe(90);

    const listIncludingDeleted = await secondRepoInstance.listAll({
      includeDeleted: true,
    });
    expect(listIncludingDeleted.length).toBe(91);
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
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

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

  it('persists pre-exercise Soreness, soreness===4 coaching set reductions, and post-exercise Biofeedback with automatic Week W+1 SetRow and Prescription autoregulation (including progression above static MRV and 1-set floor) in SQLite', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const mesoRepo1 = new SqliteMesocycleRepository(db);

    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize', // Seeded MRV = 18
      'Side Delts': 'Grow',
      Calves: 'Maintain',
    });

    const barbellBench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!; // minLoadIncrement = 5
    const inclineDb = SEEDED_EXERCISES.find(
      (e) => e.name === 'Incline Dumbbell Bench Press'
    )!; // minLoadIncrement = 5
    const bayesianRaise = SEEDED_EXERCISES.find(
      (e) => e.name === 'Bayesian Cable Lateral Raise'
    )!; // minLoadIncrement = 2.5
    const calfRaise = SEEDED_EXERCISES.find(
      (e) => e.name === 'Standing Calf Raise'
    )!; // minLoadIncrement = 5

    const initialMeso = createMaterializedMesocycle({
      name: 'SQLite Biofeedback Autoregulation Block',
      workoutsPerWeek: 2,
      microcycleCount: 4, // W1 (3 RIR), W2 (2 RIR), W3 (1 RIR), W4 (4 RIR Deload)
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Upper & Calves A',
          slots: [
            {
              id: 'sql-ar-1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: barbellBench.id,
              week1SetCount: 9,
              deloadSetCount: 4,
            },
            {
              id: 'sql-ar-2',
              orderIndex: 2,
              muscleGroup: 'Side Delts',
              exerciseId: bayesianRaise.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
            {
              id: 'sql-ar-3',
              orderIndex: 3,
              muscleGroup: 'Calves',
              exerciseId: calfRaise.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Upper B',
          slots: [
            {
              id: 'sql-ar-4',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: inclineDb.id,
              week1SetCount: 9,
              deloadSetCount: 4,
            },
          ],
        },
      ],
      now: '2026-07-15T08:00:00.000Z',
    });

    await mesoRepo1.save(initialMeso);
    const w1d1 = initialMeso.microcycles[0].workouts[0];

    await mesoRepo1.startWorkout(
      initialMeso.id,
      w1d1.id,
      '2026-07-15T08:01:00.000Z'
    );

    // 1. Save Pre-Exercise Soreness ratings: Chest = 1 (Never got sore), Side Delts = 2 (Healed a couple days ago), Calves = 4 (Still sore today)
    await mesoRepo1.savePreExerciseSoreness(initialMeso.id, {
      workoutId: w1d1.id,
      muscleGroup: 'Chest',
      soreness: 1,
      now: '2026-07-15T08:02:00.000Z',
    });
    await mesoRepo1.savePreExerciseSoreness(initialMeso.id, {
      workoutId: w1d1.id,
      muscleGroup: 'Side Delts',
      soreness: 2,
      now: '2026-07-15T08:02:15.000Z',
    });
    await mesoRepo1.savePreExerciseSoreness(initialMeso.id, {
      workoutId: w1d1.id,
      muscleGroup: 'Calves',
      soreness: 4,
      now: '2026-07-15T08:02:30.000Z',
    });

    // Re-instantiate repository to verify soreness persistence in SQLite
    const mesoRepo2 = new SqliteMesocycleRepository(db);
    const afterSoreness = await mesoRepo2.findById(initialMeso.id);
    expect(afterSoreness?.microcycles[0].workouts[0].sorenessRatings).toEqual({
      Chest: 1,
      'Side Delts': 2,
      Calves: 4,
    });

    // 2. Apply soreness === 4 coaching set reduction for Calves in today's Workout (reduces Calves slot from 2 sets to 1 set, and calling again preserves the 1-set floor)
    await mesoRepo2.applySorenessCoachingReduction(initialMeso.id, {
      workoutId: w1d1.id,
      muscleGroup: 'Calves',
      now: '2026-07-15T08:03:00.000Z',
    });
    await mesoRepo2.applySorenessCoachingReduction(initialMeso.id, {
      workoutId: w1d1.id,
      muscleGroup: 'Calves',
      now: '2026-07-15T08:03:10.000Z',
    });

    const mesoRepo3 = new SqliteMesocycleRepository(db);
    const afterReduction = await mesoRepo3.findById(initialMeso.id);
    const calfSlotW1AfterReduction =
      afterReduction!.microcycles[0].workouts[0].exerciseSlots[2];
    expect(calfSlotW1AfterReduction.setRows.length).toBe(1);

    // 3. Log all 9 sets of Barbell Bench Press at 200 lbs x 8 reps and save Post-Exercise Biofeedback (jointPain: 0, pump: 1, workload: 1)
    // Chest starts at 18 direct sets/wk (= static MRV 18). With Emphasize priority and soreness=1, pump=1, workload=1,
    // Week 2 Barbell Bench Press must increase by +2 sets (9 -> 11 sets, total Chest = 20 sets/wk > 18 MRV!) and step up load to 205 lbs x 8 @ 2 RIR.
    const benchSlotW1 =
      afterReduction!.microcycles[0].workouts[0].exerciseSlots[0];
    for (const sr of benchSlotW1.setRows) {
      await mesoRepo3.saveSetRow(
        initialMeso.id,
        sr.id,
        { loggedLoad: 200, loggedReps: 8, completed: true },
        '2026-07-15T08:15:00.000Z'
      );
    }

    await mesoRepo3.savePostExerciseBiofeedback(initialMeso.id, {
      workoutId: w1d1.id,
      exerciseSlotId: benchSlotW1.id,
      biofeedback: { jointPain: 0, pump: 1, workload: 1 },
      now: '2026-07-15T08:16:00.000Z',
    });

    // 4. Log all 3 sets of Bayesian Cable Lateral Raise at 30 lbs x 14 reps (minLoadIncrement = 2.5 -> 8.33% > 7.5% -> +1 rep progression to 30 lbs x 15 reps @ 2 RIR, volume holds at 3 sets)
    const sideDeltSlotW1 =
      afterReduction!.microcycles[0].workouts[0].exerciseSlots[1];
    for (const sr of sideDeltSlotW1.setRows) {
      await mesoRepo3.saveSetRow(
        initialMeso.id,
        sr.id,
        { loggedLoad: 30, loggedReps: 14, completed: true },
        '2026-07-15T08:25:00.000Z'
      );
    }

    await mesoRepo3.savePostExerciseBiofeedback(initialMeso.id, {
      workoutId: w1d1.id,
      exerciseSlotId: sideDeltSlotW1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
      now: '2026-07-15T08:26:00.000Z',
    });

    // 5. Log the 1 set of Standing Calf Raise at 160 lbs x 15 reps and save severe Joint Pain (jointPain: 2, pump: 2, workload: 4)
    // Week 2 Calves slot starts at 2 sets -> reduces by -1 to 1 set, and reduces load from 160 to 155 lbs @ 2 RIR.
    await mesoRepo3.saveSetRow(
      initialMeso.id,
      calfSlotW1AfterReduction.setRows[0].id,
      { loggedLoad: 160, loggedReps: 15, completed: true },
      '2026-07-15T08:30:00.000Z'
    );

    await mesoRepo3.savePostExerciseBiofeedback(initialMeso.id, {
      workoutId: w1d1.id,
      exerciseSlotId: calfSlotW1AfterReduction.id,
      biofeedback: { jointPain: 2, pump: 2, workload: 4 },
      now: '2026-07-15T08:31:00.000Z',
    });

    // Re-instantiate repository from SQLite to verify full round-trip persistence of Biofeedback and Week 2 autoregulated SetRows & Prescriptions
    const mesoRepo4 = new SqliteMesocycleRepository(db);
    const reloaded = await mesoRepo4.findById(initialMeso.id);
    expect(reloaded).not.toBeNull();

    // Verify Week 1 Slot Biofeedback in SQLite
    const w1Slots = reloaded!.microcycles[0].workouts[0].exerciseSlots;
    expect(w1Slots[0].biofeedback).toEqual({
      jointPain: 0,
      pump: 1,
      workload: 1,
    });
    expect(w1Slots[1].biofeedback).toEqual({
      jointPain: 0,
      pump: 2,
      workload: 2,
    });
    expect(w1Slots[2].biofeedback).toEqual({
      jointPain: 2,
      pump: 2,
      workload: 4,
    });

    // Verify Week 2 Autoregulated Slots in SQLite
    const w2Slots = reloaded!.microcycles[1].workouts[0].exerciseSlots;

    // Slot 1: Barbell Bench Press -> 11 sets (20 weekly Chest sets > 18 static MRV!), 205 lbs x 8 reps @ 2 RIR
    expect(w2Slots[0].setRows.length).toBe(11);
    expect(w2Slots[0].setRows[0].prescription).toEqual({
      targetRir: 2,
      targetLoad: 205,
      targetReps: 8,
    });
    const w2DirectSets = calculateWeeklyDirectSets(
      reloaded!.microcycles[1],
      SEEDED_EXERCISES
    );
    expect(w2DirectSets.Chest).toBe(20);
    expect(w2DirectSets.Chest).toBeGreaterThan(
      DEFAULT_VOLUME_LANDMARKS.Chest.mrv
    );

    // Slot 2: Bayesian Cable Lateral Raise -> holds at 3 sets under last-resort rules
    // (Grow adds only on triple-1s; soreness = 2, pump = 2, workload = 2 is adequate
    // stimulus), 30 lbs x 15 reps (+1 rep fallback since 2.5/30 > 7.5%) @ 2 RIR
    expect(w2Slots[1].setRows.length).toBe(3);
    expect(w2Slots[1].setRows[0].prescription).toEqual({
      targetRir: 2,
      targetLoad: 30,
      targetReps: 15,
    });

    // Slot 3: Standing Calf Raise -> 1 set (1-set minimum floor enforced!), 155 lbs x 15 reps @ 2 RIR
    expect(w2Slots[2].setRows.length).toBe(1);
    expect(w2Slots[2].setRows[0].prescription).toEqual({
      targetRir: 2,
      targetLoad: 155,
      targetReps: 15,
    });
  });

  it('persists JEF-41 logged-set carry-forward: completed sets per Exercise Slot per week round-trip and Week W+1 mirrors logged baseline in SQLite', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const mesoRepo = new SqliteMesocycleRepository(db);

    const priorities = getDefaultMusclePriorities('Maintain');
    const bench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!;
    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;

    const initial = createMaterializedMesocycle({
      name: 'JEF-41 SQLite Carry',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Upper A',
          slots: [
            {
              id: 'j41-sql-1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: bench.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower A',
          slots: [
            {
              id: 'j41-sql-2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-05T08:00:00.000Z',
    });

    await mesoRepo.save(initial);
    const w1d1 = initial.microcycles[0].workouts[0];

    // Log 3 scheduled + 1 Add Set = 4 completed on Day 1
    const slotW1 = (await mesoRepo.findById(initial.id))!.microcycles[0]
      .workouts[0].exerciseSlots[0];
    for (const sr of slotW1.setRows) {
      await mesoRepo.saveSetRow(initial.id, sr.id, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }
    const afterAdd = await mesoRepo.addSetRow(initial.id, slotW1.id);
    const addedRow =
      afterAdd.microcycles[0].workouts[0].exerciseSlots[0].setRows.find(
        (r) => !r.completed
      )!;
    await mesoRepo.saveSetRow(initial.id, addedRow.id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });

    // Day 2: cut short — 2 of 3 completed
    const slotD2 = (await mesoRepo.findById(initial.id))!.microcycles[0]
      .workouts[1].exerciseSlots[0];
    for (let i = 0; i < 2; i++) {
      await mesoRepo.saveSetRow(initial.id, slotD2.setRows[i].id, {
        loggedLoad: 225,
        loggedReps: 8,
        completed: true,
      });
    }

    // Completed sets readable per slot per week through the repository seam
    const reloadedW1 = (await mesoRepo.findById(initial.id))!;
    const completedD1 =
      reloadedW1.microcycles[0].workouts[0].exerciseSlots[0].setRows.filter(
        (r) => r.completed
      ).length;
    const completedD2 =
      reloadedW1.microcycles[0].workouts[1].exerciseSlots[0].setRows.filter(
        (r) => r.completed
      ).length;
    expect(completedD1).toBe(4);
    expect(completedD2).toBe(2);

    // Submit biofeedback: Week 2 mirrors logged baselines
    const updatedD1 = reloadedW1.microcycles[0].workouts[0].exerciseSlots[0];
    const updatedD2 = reloadedW1.microcycles[0].workouts[1].exerciseSlots[0];
    await mesoRepo.savePostExerciseBiofeedback(initial.id, {
      workoutId: w1d1.id,
      exerciseSlotId: updatedD1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    const w1d2 = reloadedW1.microcycles[0].workouts[1];
    await mesoRepo.savePostExerciseBiofeedback(initial.id, {
      workoutId: w1d2.id,
      exerciseSlotId: updatedD2.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });

    const final = (await mesoRepo.findById(initial.id))!;
    expect(
      final.microcycles[1].workouts[0].exerciseSlots[0].setRows.length
    ).toBe(4);
    expect(
      final.microcycles[1].workouts[1].exerciseSlots[0].setRows.length
    ).toBe(2);
  });

  it('persists JEF-46 re-prompt round-trips: editing, adding or removing a Set Row clears saved Biofeedback in SQLite, and a re-submit overwrites Week W+1', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const mesoRepo = new SqliteMesocycleRepository(db);

    const bench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!;
    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;

    const initial = createMaterializedMesocycle({
      name: 'JEF-46 SQLite Re-prompt',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: getDefaultMusclePriorities('Maintain'),
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Upper A',
          slots: [
            {
              id: 'j46-sql-1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: bench.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower A',
          slots: [
            {
              id: 'j46-sql-2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-06T08:00:00.000Z',
    });

    await mesoRepo.save(initial);
    const w1d1 = initial.microcycles[0].workouts[0];
    const slotId = w1d1.exerciseSlots[0].id;
    const setRowIds = w1d1.exerciseSlots[0].setRows.map((r) => r.id);
    const biofeedback = { jointPain: 0, pump: 2, workload: 2 } as const;
    const day1Slot = (m: Mesocycle) =>
      m.microcycles[0].workouts[0].exerciseSlots[0];
    const week2Day1Slot = (m: Mesocycle) =>
      m.microcycles[1].workouts[0].exerciseSlots[0];
    const activeRows = (slot: ExerciseSlot) =>
      slot.setRows.filter((r) => r.deletedAt === null);
    // Every assertion reads through a repository created after the write.
    const reload = async (): Promise<Mesocycle> =>
      (await new SqliteMesocycleRepository(db).findById(initial.id))!;

    for (const setRowId of setRowIds) {
      await mesoRepo.saveSetRow(initial.id, setRowId, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }
    await mesoRepo.savePostExerciseBiofeedback(initial.id, {
      workoutId: w1d1.id,
      exerciseSlotId: slotId,
      biofeedback,
    });

    let reloaded = await reload();
    expect(day1Slot(reloaded).biofeedback).toEqual(biofeedback);
    expect(activeRows(week2Day1Slot(reloaded))[0].prescription).toEqual({
      targetRir: 2,
      targetLoad: 205,
      targetReps: 8,
    });

    // 1. Edit a logged load: the saved Biofeedback is cleared and the edit
    //    persists. Week 2 keeps the first submit until the re-prompt is answered.
    await mesoRepo.saveSetRow(initial.id, setRowIds[0], { loggedLoad: 210 });
    reloaded = await reload();
    expect(day1Slot(reloaded).biofeedback).toBeNull();
    expect(day1Slot(reloaded).setRows[0].loggedLoad).toBe(210);
    expect(needsPostExerciseBiofeedbackPrompt(day1Slot(reloaded))).toBe(true);
    expect(activeRows(week2Day1Slot(reloaded))[0].prescription).toEqual({
      targetRir: 2,
      targetLoad: 205,
      targetReps: 8,
    });

    // 2. Re-submit: Week 2 is overwritten from the latest logged load.
    await mesoRepo.savePostExerciseBiofeedback(initial.id, {
      workoutId: w1d1.id,
      exerciseSlotId: slotId,
      biofeedback,
    });
    reloaded = await reload();
    expect(day1Slot(reloaded).biofeedback).toEqual(biofeedback);
    expect(activeRows(week2Day1Slot(reloaded))).toHaveLength(3);
    expect(
      activeRows(week2Day1Slot(reloaded)).map((r) => r.prescription)
    ).toEqual([
      { targetRir: 2, targetLoad: 215, targetReps: 8 },
      { targetRir: 2, targetLoad: 215, targetReps: 8 },
      { targetRir: 2, targetLoad: 215, targetReps: 8 },
    ]);

    // 3. Add a Set Row: the saved Biofeedback is cleared; the new row is uncompleted.
    await mesoRepo.addSetRow(initial.id, slotId);
    reloaded = await reload();
    expect(activeRows(day1Slot(reloaded))).toHaveLength(4);
    expect(day1Slot(reloaded).biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(day1Slot(reloaded))).toBe(false);

    // Answer the re-prompt once the added Set Row is completed.
    const addedRowId = activeRows(day1Slot(reloaded)).find(
      (r) => !r.completed
    )!.id;
    await mesoRepo.saveSetRow(initial.id, addedRowId, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });
    await mesoRepo.savePostExerciseBiofeedback(initial.id, {
      workoutId: w1d1.id,
      exerciseSlotId: slotId,
      biofeedback,
    });
    reloaded = await reload();
    expect(day1Slot(reloaded).biofeedback).toEqual(biofeedback);
    expect(activeRows(week2Day1Slot(reloaded))).toHaveLength(4);

    // 4. Remove a Set Row: cleared again, with no stale Biofeedback restored.
    await mesoRepo.removeSetRow(initial.id, slotId, addedRowId);
    reloaded = await reload();
    expect(activeRows(day1Slot(reloaded))).toHaveLength(3);
    expect(day1Slot(reloaded).biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(day1Slot(reloaded))).toBe(true);
  });

  it('aggregates direct-set Volume Landmarks (1:1 PrimaryMuscleGroup, 0 SecondaryMuscleGroup), e1RM progression, Biofeedback trends, and rolls over a Mesocycle in SQLite carrying forward most recent non-deload working weights into Week 1 Prescriptions while ignoring Deload reductions', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const mesoRepo1 = new SqliteMesocycleRepository(db);

    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize', // MEV point 6, MAV point 6, MRV point 14
      Hamstrings: 'Grow', // MEV point 4, MAV point 4, MRV point 8
      Calves: 'Maintain', // MV point 4
    });

    // High Bar Back Squat: Primary = Quads, Secondary = ['Glutes']
    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    // Hack Squat: Primary = Quads, Secondary = ['Glutes']
    const hackSquat = SEEDED_EXERCISES.find((e) => e.name === 'Hack Squat')!;
    // Seated Leg Curl: Primary = Hamstrings
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

    const block2 = createMaterializedMesocycle({
      name: 'Upper / Lower Block #2',
      workoutsPerWeek: 2,
      microcycleCount: 4, // W1 (3 RIR), W2 (2 RIR), W3 (1 RIR), W4 (4 RIR Deload)
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Lower Body A',
          slots: [
            {
              id: 's5-sql-1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 4,
              deloadSetCount: 2,
            },
            {
              id: 's5-sql-2',
              orderIndex: 2,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 6,
              deloadSetCount: 3,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower Body B',
          slots: [
            {
              id: 's5-sql-3',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: hackSquat.id,
              week1SetCount: 4,
              deloadSetCount: 2,
            },
          ],
        },
      ],
      now: '2026-09-01T08:00:00.000Z',
    });

    await mesoRepo1.save(block2);

    // Log Week 1 Squat: 215 x 8, Soreness = 2, Biofeedback = { jointPain: 0, pump: 2, workload: 2 }
    const w1d1 = block2.microcycles[0].workouts[0];
    await mesoRepo1.savePreExerciseSoreness(block2.id, {
      workoutId: w1d1.id,
      muscleGroup: 'Quads',
      soreness: 2,
    });
    for (const sr of w1d1.exerciseSlots[0].setRows) {
      await mesoRepo1.saveSetRow(block2.id, sr.id, {
        loggedLoad: 215,
        loggedReps: 8,
        completed: true,
      });
    }
    await mesoRepo1.savePostExerciseBiofeedback(block2.id, {
      workoutId: w1d1.id,
      exerciseSlotId: w1d1.exerciseSlots[0].id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });

    // Log Week 3 (final non-deload week) Squat: 225 x 8, Leg Curl: 130 x 12, Hack Squat: 315 x 10
    const w3d1 = block2.microcycles[2].workouts[0];
    const w3d2 = block2.microcycles[2].workouts[1];
    await mesoRepo1.savePreExerciseSoreness(block2.id, {
      workoutId: w3d1.id,
      muscleGroup: 'Quads',
      soreness: 3,
    });
    for (const sr of w3d1.exerciseSlots[0].setRows) {
      await mesoRepo1.saveSetRow(block2.id, sr.id, {
        loggedLoad: 225,
        loggedReps: 8,
        completed: true,
      });
    }
    await mesoRepo1.savePostExerciseBiofeedback(block2.id, {
      workoutId: w3d1.id,
      exerciseSlotId: w3d1.exerciseSlots[0].id,
      biofeedback: { jointPain: 0, pump: 3, workload: 3 },
    });

    for (const sr of w3d1.exerciseSlots[1].setRows) {
      await mesoRepo1.saveSetRow(block2.id, sr.id, {
        loggedLoad: 130,
        loggedReps: 12,
        completed: true,
      });
    }
    for (const sr of w3d2.exerciseSlots[0].setRows) {
      await mesoRepo1.saveSetRow(block2.id, sr.id, {
        loggedLoad: 315,
        loggedReps: 10,
        completed: true,
      });
    }

    // Log Week 4 (Deload week!) with lighter deload weights (Squat 155 x 8, Leg Curl 90 x 12)
    const w4d1 = block2.microcycles[3].workouts[0];
    for (const sr of w4d1.exerciseSlots[0].setRows) {
      await mesoRepo1.saveSetRow(block2.id, sr.id, {
        loggedLoad: 155,
        loggedReps: 8,
        completed: true,
      });
    }
    for (const sr of w4d1.exerciseSlots[1].setRows) {
      await mesoRepo1.saveSetRow(block2.id, sr.id, {
        loggedLoad: 90,
        loggedReps: 12,
        completed: true,
      });
    }

    // Reload from SQLite and verify Volume Landmarks, e1RM progression, and Biofeedback trends
    const mesoRepo2 = new SqliteMesocycleRepository(db);
    const persistedBlock2 = (await mesoRepo2.findById(block2.id))!;

    const w3VolumeReport = calculateVolumeLandmarkAnalytics(
      persistedBlock2,
      3,
      SEEDED_EXERCISES
    );
    // Quads: 4 Squat + 4 Hack Squat = 8 direct sets (MAV_to_MRV under the RP-2024 landmarks: MAV point 6), Glutes (secondary on Squat & Hack Squat) = 0 sets!
    expect(w3VolumeReport.byMuscleGroup.Quads.completedDirectSets).toBe(8);
    expect(w3VolumeReport.byMuscleGroup.Quads.completedVolumeZone).toBe(
      'MAV_to_MRV'
    );
    expect(w3VolumeReport.byMuscleGroup.Glutes.completedDirectSets).toBe(0);
    expect(w3VolumeReport.byMuscleGroup.Glutes.scheduledDirectSets).toBe(0);

    const progression = calculateExerciseProgressionAnalytics(
      persistedBlock2,
      SEEDED_EXERCISES
    );
    const squatProg = progression.find((p) => p.exerciseId === squat.id)!;
    expect(squatProg.weeks[0].estimated1RM).toBe(272.33); // 215 x 8
    expect(squatProg.weeks[2].estimated1RM).toBe(285); // 225 x 8

    const biofeedbackTrends = calculateBiofeedbackTrends(
      persistedBlock2,
      SEEDED_EXERCISES
    );
    expect(biofeedbackTrends.byMuscleGroup.Quads).toMatchObject({
      averageSoreness: 2.5,
      averagePump: 2.5,
      averageWorkload: 2.5,
      averageJointPain: 0,
    });

    // Now roll over Block #2 into Block #3 in SQLite!
    const block3 = await mesoRepo2.rolloverMesocycle(block2.id, {
      name: 'Upper / Lower Block #3',
      now: '2026-10-01T08:00:00.000Z',
    });

    expect(block3.name).toBe('Upper / Lower Block #3');
    expect(block3.status).toBe('Active');
    expect(block3.startMethod).toBe('ClonePreviousMesocycle');
    expect(block3.sourceMesocycleId).toBe(block2.id);

    // Verify with a fresh SQLite repository instance that Block #2 is now Completed and Block #3 is the Active mesocycle
    const mesoRepo3 = new SqliteMesocycleRepository(db);
    const reloadedBlock2 = await mesoRepo3.findById(block2.id);
    expect(reloadedBlock2?.status).toBe('Completed');

    const activeMeso = await mesoRepo3.findActive();
    expect(activeMeso?.id).toBe(block3.id);

    // Verify Block #3 Week 1 SetRow Prescriptions carried forward Week 3 non-deload weights (225x8, 130x12, 315x10) and ignored Week 4 Deload (155x8, 90x12)!
    // Week 1 set counts reset to the RP-2024 landmark seeds (Quads Emphasize 6 split 3 + 3 across Squat and Hack Squat).
    const b3W1D1Slots = activeMeso!.microcycles[0].workouts[0].exerciseSlots;
    const b3W1D2Slots = activeMeso!.microcycles[0].workouts[1].exerciseSlots;

    expect(b3W1D1Slots[0].exerciseId).toBe(squat.id);
    expect(b3W1D1Slots[0].setRows.length).toBe(3);
    expect(b3W1D1Slots[0].setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: 225,
      targetReps: 8,
    });

    expect(b3W1D1Slots[1].exerciseId).toBe(legCurl.id);
    expect(b3W1D1Slots[1].setRows.length).toBe(3);
    expect(b3W1D1Slots[1].setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: 130,
      targetReps: 12,
    });

    expect(b3W1D2Slots[0].exerciseId).toBe(hackSquat.id);
    expect(b3W1D2Slots[0].setRows.length).toBe(3);
    expect(b3W1D2Slots[0].setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: 315,
      targetReps: 10,
    });

    // Also verify getExerciseHistoricalPerformance across persisted mesocycles from SQLite
    const allPersistedMesos = await mesoRepo3.findAll();
    const squatHistory = getExerciseHistoricalPerformance(
      allPersistedMesos,
      squat.id
    );
    expect(squatHistory.personalBest1RM).toBe(285);
    expect(squatHistory.entries.length).toBe(3); // W1, W3, W4 in Block #2
  });

  it('resets a mutated SQLite database in place back to its clean seeded catalog and default EquipmentProfile via db.reset()', async () => {
    const db = await createSqliteWorkoutDatabase(':memory:');
    const exerciseRepo = new SqliteExerciseRepository(db);
    const profileRepo = new SqliteEquipmentProfileRepository(db);
    const mesoRepo = new SqliteMesocycleRepository(db);

    await exerciseRepo.createCustom({
      name: 'Nautilus Pullover',
      primaryMuscleGroup: 'Back',
      secondaryMuscleGroups: [],
      equipmentType: 'Machine',
      minLoadIncrement: 5,
    });
    await profileRepo.toggleEquipmentType('Cable');

    const meso = createMaterializedMesocycle({
      name: 'Reset Test Mesocycle',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: getDefaultMusclePriorities('Maintain'),
      exercises: SEEDED_EXERCISES,
    });
    await mesoRepo.save(meso);

    expect((await exerciseRepo.listAll()).length).toBe(91);
    expect(
      (await profileRepo.getActiveProfile()).availableEquipmentTypes
    ).toEqual(['Barbell', 'Dumbbell', 'Machine', 'Bodyweight']);
    expect((await mesoRepo.findAll()).length).toBe(1);

    await db.reset();

    expect((await exerciseRepo.listAll()).length).toBe(90);
    expect(
      (await profileRepo.getActiveProfile()).availableEquipmentTypes
    ).toEqual(['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight']);
    expect(await mesoRepo.findAll()).toEqual([]);
  });
});

describe('Seam 2: Boot-Time Catalog Seeding (Idempotent Per-Row)', () => {
  it('re-inserts missing seeded Exercises on a later boot without duplicating existing rows or resurrecting soft-deleted ones', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'workout-seeding-spec-'));
    const dbPath = join(tempDir, 'workout-seeding.sqlite');

    try {
      const firstBoot = await createSqliteWorkoutDatabase(dbPath);
      const exerciseRepo = new SqliteExerciseRepository(firstBoot);
      expect((await exerciseRepo.listAll()).length).toBe(90);

      // A user soft-deletes a seeded Exercise: that choice must survive every later boot
      const softDeleted = await exerciseRepo.softDelete(
        SEEDED_EXERCISES.find((ex) => ex.name === 'Barbell Bench Press')!.id,
        '2026-03-11T09:00:00.000Z'
      );
      expect(softDeleted?.deletedAt).toBe('2026-03-11T09:00:00.000Z');

      // A seeded row goes missing (interrupted first boot, or an app update adds a catalog Exercise this device never had)
      const missingExercise = SEEDED_EXERCISES.find(
        (ex) => ex.name === 'Seated Leg Curl'
      )!;
      firstBoot.sqlite.exec(
        `DELETE FROM exercises WHERE id = '${missingExercise.id}'`
      );

      await firstBoot.close();

      const secondBoot = await createSqliteWorkoutDatabase(dbPath);
      const laterRepo = new SqliteExerciseRepository(secondBoot);

      const activeExercises = await laterRepo.listAll();
      const activeNames = activeExercises.map((ex) => ex.name);
      expect(activeExercises.length).toBe(89);
      expect(activeNames).toContain('Seated Leg Curl');
      expect(activeNames).not.toContain('Barbell Bench Press');

      const includingDeleted = await laterRepo.listAll({
        includeDeleted: true,
      });
      expect(includingDeleted.length).toBe(90);
      const stillDeleted = includingDeleted.find(
        (ex) => ex.name === 'Barbell Bench Press'
      );
      expect(stillDeleted?.deletedAt).toBe('2026-03-11T09:00:00.000Z');

      await secondBoot.close();
    } finally {
      await removeTempDir(tempDir);
    }
  });

  it('ensures the default Equipment Profile exists by id on every boot', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'workout-profile-seed-spec-'));
    const dbPath = join(tempDir, 'workout-profile-seed.sqlite');

    try {
      const firstBoot = await createSqliteWorkoutDatabase(dbPath);
      const profileRepo = new SqliteEquipmentProfileRepository(firstBoot);

      const initial = await profileRepo.getActiveProfile();
      expect(initial.availableEquipmentTypes).toEqual([
        'Barbell',
        'Dumbbell',
        'Machine',
        'Cable',
        'Bodyweight',
      ]);

      await firstBoot.close();

      const secondBoot = await createSqliteWorkoutDatabase(dbPath);
      const laterProfileRepo = new SqliteEquipmentProfileRepository(secondBoot);

      const ensured = await laterProfileRepo.getActiveProfile();
      expect(ensured.availableEquipmentTypes).toEqual([
        'Barbell',
        'Dumbbell',
        'Machine',
        'Cable',
        'Bodyweight',
      ]);

      await secondBoot.close();
    } finally {
      await removeTempDir(tempDir);
    }
  });
});

describe('Seam 2: Injected SQLite Driver Port (Adapter Swap per ADR 0001/0002)', () => {
  it('builds the WorkoutDatabase on an injected SQLite driver, seeding the catalog and powering the repositories through it (the contract the on-device expo-sqlite adapter relies on)', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'workout-driver-port-spec-'));
    const dbPath = join(tempDir, 'injected-driver.sqlite');

    try {
      // An independent SQLite instance wrapped as a driver, the same way the
      // on-device expo-sqlite adapter will wrap its native database.
      const rawSqlite = new DatabaseSync(dbPath);
      const injectedDriver: SqliteDriver = {
        exec: (sql) => rawSqlite.exec(sql),
        prepare: (sql) => rawSqlite.prepare(sql),
        close: () => rawSqlite.close(),
      };

      const db = await createSqliteWorkoutDatabaseFromDriver(injectedDriver);
      const exerciseRepo = new SqliteExerciseRepository(db);
      const profileRepo = new SqliteEquipmentProfileRepository(db);

      // The schema and seed landed through the injected driver
      expect((await exerciseRepo.listAll()).length).toBe(90);
      expect(
        (await profileRepo.getActiveProfile()).availableEquipmentTypes
      ).toEqual(['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight']);

      // A custom Exercise written through the injected driver persists
      const created = await exerciseRepo.createCustom({
        name: 'Injected Driver Curl',
        primaryMuscleGroup: 'Biceps',
        secondaryMuscleGroups: ['Forearms'],
        equipmentType: 'Machine',
        minLoadIncrement: 2.5,
        now: '2026-03-12T08:00:00.000Z',
      });
      expect(await exerciseRepo.getById(created.id)).toEqual(created);
      expect((await exerciseRepo.listAll()).length).toBe(91);

      await db.close();
    } finally {
      await removeTempDir(tempDir);
    }
  });
});

describe('Seam 2: Metro-Bundleable Core Entry (node-free by construction)', () => {
  it('exposes the full driver-injected surface without the node driver and its convenience factory', () => {
    const coreSurface = core as unknown as Record<string, unknown>;

    // Everything apps/workout-native imports rides on this entry...
    expect(typeof coreSurface.createSqliteWorkoutDatabaseFromDriver).toBe(
      'function'
    );
    expect(typeof coreSurface.resetSqliteWorkoutDatabase).toBe('function');
    expect(coreSurface.SqliteExerciseRepository).toBeDefined();
    expect(coreSurface.SqliteEquipmentProfileRepository).toBeDefined();
    expect(coreSurface.SqliteMesocycleRepository).toBeDefined();

    // ...and the node:sqlite-backed surface must stay off it: Metro has no
    // `node:` resolver, which is exactly how the first JEF-17 EAS build
    // failed bundling.
    expect(coreSurface.createNodeSqliteDriver).toBeUndefined();
    expect(coreSurface.createSqliteWorkoutDatabase).toBeUndefined();
  });

  it('keeps every core-reachable source free of node: imports (only node-sqlite-driver.ts may touch Node built-ins)', () => {
    const srcDir = import.meta.dirname;
    const offenders = readdirSync(srcDir)
      .filter(
        (file) =>
          file.endsWith('.ts') &&
          !file.endsWith('.spec.ts') &&
          file !== 'node-sqlite-driver.ts'
      )
      .filter((file) =>
        /\bfrom\s+['"]node:|^import\s+['"]node:/m.test(
          readFileSync(join(srcDir, file), 'utf8')
        )
      );

    expect(offenders).toEqual([]);
  });
});
