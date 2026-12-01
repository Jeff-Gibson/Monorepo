import { describe, it, expect } from 'vitest';
import {
  MUSCLE_GROUPS,
  EQUIPMENT_TYPES,
  DEFAULT_VOLUME_LANDMARKS,
  SEEDED_EXERCISES,
  filterExercises,
  createCustomExercise,
  createDefaultEquipmentProfile,
  toggleEquipmentTypeInProfile,
  PREBUILT_SPLIT_TEMPLATES,
  getDefaultMusclePriorities,
  validateRecoveryBudget,
  calculateRirSchedule,
  getWeek1TargetDirectSets,
  generateDraftWorkoutSchedule,
  autoFillExerciseSlots,
  createMaterializedMesocycle,
  calculateWeeklyDirectSets,
  getMesocycleMatrixSummary,
  findActiveOrNextWorkout,
  getTodayWorkoutContext,
  getPreviousExerciseSlotPerformance,
  extractSeededPrescriptionsFromMesocycles,
  startWorkout,
  updateSetRow,
  logSetRow,
  finishWorkout,
  addSetRowToSlot,
  removeSetRowFromSlot,
  swapExerciseInSlot,
} from './index';

describe('Seam 1: Hypertrophy Domain Taxonomy & Volume Landmarks', () => {
  it('defines the 14 canonical Muscle Groups and 5 Equipment Types with seeded default Volume Landmarks (MV, MEV, MAV, MRV)', () => {
    expect(MUSCLE_GROUPS).toEqual([
      'Chest',
      'Back',
      'Quads',
      'Hamstrings',
      'Glutes',
      'Calves',
      'Front Delts',
      'Side Delts',
      'Rear Delts',
      'Biceps',
      'Triceps',
      'Traps',
      'Forearms',
      'Abs',
    ]);

    expect(EQUIPMENT_TYPES).toEqual([
      'Barbell',
      'Dumbbell',
      'Machine',
      'Cable',
      'Bodyweight',
    ]);

    expect(DEFAULT_VOLUME_LANDMARKS.Chest).toEqual({
      mv: 6,
      mev: 10,
      mav: 14,
      mrv: 18,
    });
    expect(DEFAULT_VOLUME_LANDMARKS.Quads).toEqual({
      mv: 6,
      mev: 8,
      mav: 12,
      mrv: 16,
    });
    expect(DEFAULT_VOLUME_LANDMARKS.Back).toEqual({
      mv: 6,
      mev: 10,
      mav: 14,
      mrv: 18,
    });
    expect(DEFAULT_VOLUME_LANDMARKS['Side Delts']).toEqual({
      mv: 6,
      mev: 10,
      mav: 16,
      mrv: 20,
    });

    for (const muscleGroup of MUSCLE_GROUPS) {
      const landmarks = DEFAULT_VOLUME_LANDMARKS[muscleGroup];
      expect(landmarks).toBeDefined();
      expect(landmarks.mv).toBeGreaterThanOrEqual(0);
      expect(landmarks.mev).toBeGreaterThanOrEqual(landmarks.mv);
      expect(landmarks.mav).toBeGreaterThan(landmarks.mev);
      expect(landmarks.mrv).toBeGreaterThan(landmarks.mav);
    }
  });

  it('provides a seeded hypertrophy Exercise catalog covering all 14 Muscle Groups and 5 Equipment Types with UUIDv4 ids, sync timestamps, and no rep range tier', () => {
    expect(SEEDED_EXERCISES.length).toBe(86);

    const uuidV4Regex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    for (const exercise of SEEDED_EXERCISES) {
      expect(exercise.id).toMatch(uuidV4Regex);
      expect(exercise.name.trim().length).toBeGreaterThan(0);
      expect(MUSCLE_GROUPS).toContain(exercise.primaryMuscleGroup);
      for (const secondary of exercise.secondaryMuscleGroups) {
        expect(MUSCLE_GROUPS).toContain(secondary);
        expect(secondary).not.toBe(exercise.primaryMuscleGroup);
      }
      expect(EQUIPMENT_TYPES).toContain(exercise.equipmentType);
      expect(exercise.minLoadIncrement).toBeGreaterThan(0);
      expect(exercise.isCustom).toBe(false);
      expect(typeof exercise.createdAt).toBe('string');
      expect(typeof exercise.updatedAt).toBe('string');
      expect(exercise.deletedAt).toBeNull();
      expect('repRangeTier' in (exercise as unknown as Record<string, unknown>)).toBe(
        false
      );
      expect('repRange' in (exercise as unknown as Record<string, unknown>)).toBe(
        false
      );
    }

    for (const muscleGroup of MUSCLE_GROUPS) {
      const matching = SEEDED_EXERCISES.filter(
        (ex) => ex.primaryMuscleGroup === muscleGroup
      );
      expect(matching.length).toBeGreaterThanOrEqual(4);
    }

    for (const equipmentType of EQUIPMENT_TYPES) {
      const matching = SEEDED_EXERCISES.filter(
        (ex) => ex.equipmentType === equipmentType
      );
      expect(matching.length).toBeGreaterThanOrEqual(5);
    }

    const inclineDbPress = SEEDED_EXERCISES.find(
      (ex) => ex.name === 'Incline Dumbbell Bench Press'
    );
    expect(inclineDbPress).toMatchObject({
      name: 'Incline Dumbbell Bench Press',
      primaryMuscleGroup: 'Chest',
      secondaryMuscleGroups: ['Front Delts', 'Triceps'],
      equipmentType: 'Dumbbell',
      minLoadIncrement: 5,
      isCustom: false,
    });

    const highBarSquat = SEEDED_EXERCISES.find(
      (ex) => ex.name === 'High Bar Back Squat'
    );
    expect(highBarSquat).toMatchObject({
      name: 'High Bar Back Squat',
      primaryMuscleGroup: 'Quads',
      secondaryMuscleGroups: ['Glutes'],
      equipmentType: 'Barbell',
      minLoadIncrement: 5,
      isCustom: false,
    });

    const bayesianRaise = SEEDED_EXERCISES.find(
      (ex) => ex.name === 'Bayesian Cable Lateral Raise'
    );
    expect(bayesianRaise).toMatchObject({
      name: 'Bayesian Cable Lateral Raise',
      primaryMuscleGroup: 'Side Delts',
      secondaryMuscleGroups: ['Traps'],
      equipmentType: 'Cable',
      minLoadIncrement: 2.5,
      isCustom: false,
    });
  });

  it('filters Exercises by search query, Primary Muscle Group, Equipment Type, Equipment Profile, and excludes soft-deleted Exercises', () => {
    const chestCableResults = filterExercises(SEEDED_EXERCISES, {
      primaryMuscleGroup: 'Chest',
      equipmentType: 'Cable',
    });
    expect(chestCableResults.map((ex) => ex.name)).toEqual([
      'Cable Chest Flye',
    ]);

    const squatSearch = filterExercises(SEEDED_EXERCISES, {
      searchQuery: 'squat',
      primaryMuscleGroup: 'Quads',
    });
    expect(squatSearch.map((ex) => ex.name)).toEqual([
      'High Bar Back Squat',
      'Hack Squat',
      'Dumbbell Bulgarian Split Squat',
      'Barbell Front Squat',
      'Sissy Squat',
    ]);

    const homeGymProfile = createDefaultEquipmentProfile({
      id: '11111111-1111-4111-8111-111111111111',
      now: '2026-02-01T10:00:00.000Z',
    });
    expect(homeGymProfile.availableEquipmentTypes).toEqual([
      'Barbell',
      'Dumbbell',
      'Machine',
      'Cable',
      'Bodyweight',
    ]);

    const withoutMachine = toggleEquipmentTypeInProfile(
      homeGymProfile,
      'Machine',
      '2026-02-01T10:05:00.000Z'
    );
    const withoutMachineAndCable = toggleEquipmentTypeInProfile(
      withoutMachine,
      'Cable',
      '2026-02-01T10:06:00.000Z'
    );
    expect(withoutMachineAndCable.availableEquipmentTypes).toEqual([
      'Barbell',
      'Dumbbell',
      'Bodyweight',
    ]);
    expect(withoutMachineAndCable.updatedAt).toBe('2026-02-01T10:06:00.000Z');

    const homeQuadsExercises = filterExercises(SEEDED_EXERCISES, {
      primaryMuscleGroup: 'Quads',
      equipmentProfile: withoutMachineAndCable,
    });
    expect(homeQuadsExercises.map((ex) => ex.name)).toEqual([
      'High Bar Back Squat',
      'Dumbbell Bulgarian Split Squat',
      'Barbell Front Squat',
      'Sissy Squat',
    ]);
  });

  it('constructs and validates custom Exercises with UUIDv4, sync timestamps, and normalized secondary muscle groups', () => {
    const custom = createCustomExercise({
      id: '22222222-2222-4222-8222-222222222222',
      name: '  Pendulum Squat  ',
      primaryMuscleGroup: 'Quads',
      secondaryMuscleGroups: ['Glutes', 'Quads', 'Glutes'],
      equipmentType: 'Machine',
      minLoadIncrement: 5,
      now: '2026-02-02T12:00:00.000Z',
    });

    expect(custom).toEqual({
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Pendulum Squat',
      primaryMuscleGroup: 'Quads',
      secondaryMuscleGroups: ['Glutes'],
      equipmentType: 'Machine',
      minLoadIncrement: 5,
      isCustom: true,
      createdAt: '2026-02-02T12:00:00.000Z',
      updatedAt: '2026-02-02T12:00:00.000Z',
      deletedAt: null,
    });

    expect(() =>
      createCustomExercise({
        name: '   ',
        primaryMuscleGroup: 'Quads',
        equipmentType: 'Machine',
        minLoadIncrement: 5,
      })
    ).toThrow(/Exercise name is required/i);

    expect(() =>
      createCustomExercise({
        name: 'Invalid Increment Press',
        primaryMuscleGroup: 'Chest',
        equipmentType: 'Barbell',
        minLoadIncrement: 0,
      })
    ).toThrow(/minLoadIncrement must be greater than 0/i);
  });
});

describe('Seam 1: Mesocycle Builder, Recovery Budget, RIR Schedule & Materialized Schedule Matrix', () => {
  it('validates Recovery Budget across the 14 Muscle Groups and prevents emphasizing all muscles simultaneously', () => {
    const allMaintain = getDefaultMusclePriorities('Maintain');
    const maintainBudget = validateRecoveryBudget(allMaintain);
    expect(maintainBudget).toEqual({
      usedPoints: 14,
      maxPoints: 22,
      remainingPoints: 8,
      isWithinBudget: true,
      counts: {
        Emphasize: 0,
        Grow: 0,
        Maintain: 14,
      },
    });

    const balancedBuild = {
      ...allMaintain,
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    } as const;
    // 3 Emphasize (9) + 2 Grow (4) + 9 Maintain (9) = 22 pts
    const balancedBudget = validateRecoveryBudget(balancedBuild);
    expect(balancedBudget).toEqual({
      usedPoints: 22,
      maxPoints: 22,
      remainingPoints: 0,
      isWithinBudget: true,
      counts: {
        Emphasize: 3,
        Grow: 2,
        Maintain: 9,
      },
    });

    const overAllocated = getDefaultMusclePriorities('Emphasize');
    const overBudget = validateRecoveryBudget(overAllocated);
    expect(overBudget).toEqual({
      usedPoints: 42,
      maxPoints: 22,
      remainingPoints: -20,
      isWithinBudget: false,
      counts: {
        Emphasize: 14,
        Grow: 0,
        Maintain: 0,
      },
    });

    expect(PREBUILT_SPLIT_TEMPLATES.map((t) => t.id)).toEqual([
      'FullBody',
      'UpperLower',
      'PushPullLegs',
    ]);
    for (const template of PREBUILT_SPLIT_TEMPLATES) {
      const budget = validateRecoveryBudget(template.defaultMusclePriorities);
      expect(budget.isWithinBudget).toBe(true);
    }
  });

  it('schedules automatic RIR ramp across 4 to 8 Microcycles with the final week designated as a 4 RIR Deload', () => {
    expect(calculateRirSchedule(4)).toEqual([
      { weekNumber: 1, targetRir: 3, isDeload: false },
      { weekNumber: 2, targetRir: 2, isDeload: false },
      { weekNumber: 3, targetRir: 1, isDeload: false },
      { weekNumber: 4, targetRir: 4, isDeload: true },
    ]);

    expect(calculateRirSchedule(5)).toEqual([
      { weekNumber: 1, targetRir: 3, isDeload: false },
      { weekNumber: 2, targetRir: 2, isDeload: false },
      { weekNumber: 3, targetRir: 1, isDeload: false },
      { weekNumber: 4, targetRir: 0, isDeload: false },
      { weekNumber: 5, targetRir: 4, isDeload: true },
    ]);

    expect(calculateRirSchedule(6)).toEqual([
      { weekNumber: 1, targetRir: 3, isDeload: false },
      { weekNumber: 2, targetRir: 2, isDeload: false },
      { weekNumber: 3, targetRir: 2, isDeload: false },
      { weekNumber: 4, targetRir: 1, isDeload: false },
      { weekNumber: 5, targetRir: 0, isDeload: false },
      { weekNumber: 6, targetRir: 4, isDeload: true },
    ]);

    expect(calculateRirSchedule(8)).toEqual([
      { weekNumber: 1, targetRir: 3, isDeload: false },
      { weekNumber: 2, targetRir: 3, isDeload: false },
      { weekNumber: 3, targetRir: 2, isDeload: false },
      { weekNumber: 4, targetRir: 2, isDeload: false },
      { weekNumber: 5, targetRir: 1, isDeload: false },
      { weekNumber: 6, targetRir: 1, isDeload: false },
      { weekNumber: 7, targetRir: 0, isDeload: false },
      { weekNumber: 8, targetRir: 4, isDeload: true },
    ]);

    expect(() => calculateRirSchedule(3)).toThrow(/between 4 and 8/i);
    expect(() => calculateRirSchedule(9)).toThrow(/between 4 and 8/i);
  });

  it('seeds Week 1 direct working set counts from Volume Landmarks (MV for Maintain, MEV for Grow/Emphasize), auto-fills slots by Equipment Profile, and materializes the full Mesocycle grid with 50% Deload sets and direct-set matrix summaries', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize', // MEV = 10
      Quads: 'Emphasize', // MEV = 8
      'Side Delts': 'Emphasize', // MEV = 10
      Back: 'Grow', // MEV = 10
      Hamstrings: 'Grow', // MEV = 6
      Biceps: 'Maintain', // MV = 6
      Triceps: 'Maintain', // MV = 6
      Calves: 'Maintain', // MV = 6
      'Rear Delts': 'Maintain', // MV = 4
      Forearms: 'Maintain', // MV = 2
      Glutes: 'Maintain', // MV = 0
      'Front Delts': 'Maintain', // MV = 0
      Traps: 'Maintain', // MV = 0
      Abs: 'Maintain', // MV = 0
    });

    expect(getWeek1TargetDirectSets('Chest', priorities.Chest)).toBe(10);
    expect(getWeek1TargetDirectSets('Quads', priorities.Quads)).toBe(8);
    expect(getWeek1TargetDirectSets('Back', priorities.Back)).toBe(10);
    expect(getWeek1TargetDirectSets('Hamstrings', priorities.Hamstrings)).toBe(6);
    expect(getWeek1TargetDirectSets('Biceps', priorities.Biceps)).toBe(6);
    expect(getWeek1TargetDirectSets('Glutes', priorities.Glutes)).toBe(0);

    const restrictedProfile = createDefaultEquipmentProfile({
      availableEquipmentTypes: ['Barbell', 'Dumbbell', 'Bodyweight'],
      now: '2026-04-01T10:00:00.000Z',
    });

    const draftSchedule = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });
    expect(draftSchedule.length).toBe(4);
    expect(draftSchedule.map((d) => d.label)).toEqual([
      'Upper Body A',
      'Lower Body A',
      'Upper Body B',
      'Lower Body B',
    ]);

    const autoFilledDays = autoFillExerciseSlots(draftSchedule, {
      exercises: SEEDED_EXERCISES,
      equipmentProfile: restrictedProfile,
    });

    for (const day of autoFilledDays) {
      expect(day.slots.length).toBeGreaterThan(0);
      for (const slot of day.slots) {
        expect(slot.exerciseId).toBeTruthy();
        const exercise = SEEDED_EXERCISES.find((e) => e.id === slot.exerciseId);
        expect(exercise).toBeDefined();
        expect(exercise?.primaryMuscleGroup).toBe(slot.muscleGroup);
        expect(['Barbell', 'Dumbbell', 'Bodyweight']).toContain(
          exercise?.equipmentType
        );
      }
    }

    const mesocycle = createMaterializedMesocycle({
      name: 'Upper / Lower Block #2',
      workoutsPerWeek: 4,
      microcycleCount: 5,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: autoFilledDays,
      exercises: SEEDED_EXERCISES,
      equipmentProfile: restrictedProfile,
      now: '2026-04-01T12:00:00.000Z',
    });

    expect(mesocycle.name).toBe('Upper / Lower Block #2');
    expect(mesocycle.workoutsPerWeek).toBe(4);
    expect(mesocycle.microcycleCount).toBe(5);
    expect(mesocycle.loadUnit).toBe('lbs');
    expect(mesocycle.status).toBe('Active');
    expect(mesocycle.microcycles.length).toBe(5);

    // Verify RIR schedule on materialized microcycles
    expect(
      mesocycle.microcycles.map((m) => ({
        weekNumber: m.weekNumber,
        targetRir: m.targetRir,
        isDeload: m.isDeload,
      }))
    ).toEqual([
      { weekNumber: 1, targetRir: 3, isDeload: false },
      { weekNumber: 2, targetRir: 2, isDeload: false },
      { weekNumber: 3, targetRir: 1, isDeload: false },
      { weekNumber: 4, targetRir: 0, isDeload: false },
      { weekNumber: 5, targetRir: 4, isDeload: true },
    ]);

    // Verify Week 1 direct sets per Primary Muscle Group match Volume Landmarks (MV for Maintain, MEV for Grow/Emphasize)
    // and Secondary Muscle Groups contribute 0 direct sets (e.g. Front Delts, Glutes, Traps, Abs all stay at 0 even though Incline Press / Squat hit them as secondary)
    const week1DirectSets = calculateWeeklyDirectSets(
      mesocycle.microcycles[0],
      SEEDED_EXERCISES
    );
    expect(week1DirectSets).toEqual({
      Chest: 10,
      Back: 10,
      Quads: 8,
      Hamstrings: 6,
      Glutes: 0,
      Calves: 6,
      'Front Delts': 0,
      'Side Delts': 10,
      'Rear Delts': 4,
      Biceps: 6,
      Triceps: 6,
      Traps: 0,
      Forearms: 2,
      Abs: 0,
    });

    // Verify Week 1 unseeded SetRow prescriptions have targetRir = 3, targetLoad = null, targetReps = null
    for (const workout of mesocycle.microcycles[0].workouts) {
      expect(workout.status).toBe('Planned');
      for (const slot of workout.exerciseSlots) {
        for (const setRow of slot.setRows) {
          expect(setRow.prescription).toEqual({
            targetRir: 3,
            targetLoad: null,
            targetReps: null,
          });
          expect(setRow.loggedLoad).toBeNull();
          expect(setRow.loggedReps).toBeNull();
          expect(setRow.completed).toBe(false);
        }
      }
    }

    // Verify Week 5 Deload reduces working sets by ~50% per slot and prescribes 4 RIR
    const week1TotalSets = mesocycle.microcycles[0].workouts.reduce(
      (sum, w) =>
        sum + w.exerciseSlots.reduce((s, slot) => s + slot.setRows.length, 0),
      0
    );
    const deloadMicrocycle = mesocycle.microcycles[4];
    expect(deloadMicrocycle.isDeload).toBe(true);
    expect(deloadMicrocycle.targetRir).toBe(4);
    const deloadTotalSets = deloadMicrocycle.workouts.reduce(
      (sum, w) =>
        sum + w.exerciseSlots.reduce((s, slot) => s + slot.setRows.length, 0),
      0
    );
    expect(deloadTotalSets).toBeLessThanOrEqual(Math.ceil(week1TotalSets * 0.6));
    expect(deloadTotalSets).toBeGreaterThanOrEqual(
      Math.floor(week1TotalSets * 0.4)
    );

    for (const workout of deloadMicrocycle.workouts) {
      for (const slot of workout.exerciseSlots) {
        expect(slot.setRows.length).toBeGreaterThanOrEqual(1);
        for (const setRow of slot.setRows) {
          expect(setRow.prescription.targetRir).toBe(4);
        }
      }
    }

    // Verify Calendar Matrix Summary
    const matrixSummary = getMesocycleMatrixSummary(
      mesocycle,
      SEEDED_EXERCISES
    );
    expect(matrixSummary.completionPercentage).toBe(0);
    expect(matrixSummary.nextWorkout).toEqual({
      workoutId: mesocycle.microcycles[0].workouts[0].id,
      weekNumber: 1,
      dayNumber: 1,
    });
    expect(matrixSummary.rows.length).toBe(4); // 4 days
    expect(matrixSummary.rows[0].cells.length).toBe(5); // 5 weeks
    expect(matrixSummary.rows[0].cells[0].isNext).toBe(true);
    expect(matrixSummary.weeklyDirectSetsByWeek[1].Chest).toBe(10);
    expect(matrixSummary.weeklyDirectSetsByWeek[1]['Front Delts']).toBe(0);
  });
});

describe('Seam 1: Today Dashboard & Active Workout Logger (Slice 3 / JEF-7)', () => {
  it('resolves the next scheduled Planned or active InProgress Workout in chronological Microcycle and Workout order, along with ExerciseSlot prescriptions and previous performance', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const legCurl = SEEDED_EXERCISES.find(
      (e) => e.name === 'Seated Leg Curl'
    )!;

    const meso = createMaterializedMesocycle({
      name: 'Upper / Lower Block #2',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Upper Body A',
          slots: [
            {
              id: 'draft-u1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: SEEDED_EXERCISES.find(
                (e) => e.name === 'Barbell Bench Press'
              )!.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower Body A',
          slots: [
            {
              id: 'draft-l1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
            {
              id: 'draft-l2',
              orderIndex: 2,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      seededPrescriptionsByExerciseId: {
        [legCurl.id]: { targetLoad: 130, targetReps: 12 },
      },
      now: '2026-05-01T08:00:00.000Z',
    });

    // Initially Week 1 Day 1 is Planned and should be resolved as next workout
    const initialFound = findActiveOrNextWorkout(meso);
    expect(initialFound).not.toBeNull();
    expect(initialFound?.microcycle.weekNumber).toBe(1);
    expect(initialFound?.workout.dayNumber).toBe(1);
    expect(initialFound?.workout.status).toBe('Planned');

    // Simulate Week 1 Day 1 completed, and examine Week 1 Day 2 on Today Dashboard
    const mesoAfterDay1Completed = {
      ...meso,
      microcycles: meso.microcycles.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              workouts: m.workouts.map((w, wIdx) =>
                wIdx === 0
                  ? {
                      ...w,
                      status: 'Completed' as const,
                      completedAt: '2026-05-01T09:00:00.000Z',
                    }
                  : w
              ),
            }
          : m
      ),
    };

    const todayCtx = getTodayWorkoutContext(
      mesoAfterDay1Completed,
      SEEDED_EXERCISES
    );
    expect(todayCtx).not.toBeNull();
    expect(todayCtx?.mesocycle.name).toBe('Upper / Lower Block #2');
    expect(todayCtx?.microcycle.weekNumber).toBe(1);
    expect(todayCtx?.microcycle.targetRir).toBe(3);
    expect(todayCtx?.workout.dayNumber).toBe(2);
    expect(todayCtx?.workout.label).toBe('Lower Body A');
    expect(todayCtx?.totalSets).toBe(5);
    expect(todayCtx?.slots.length).toBe(2);

    // Slot 1 (Squat) is unseeded in Week 1 -> targetRir: 3, targetLoad: null, targetReps: null
    expect(todayCtx?.slots[0].exercise?.name).toBe('High Bar Back Squat');
    expect(todayCtx?.slots[0].musclePriority).toBe('Emphasize');
    expect(todayCtx?.slots[0].isUnseeded).toBe(true);
    expect(todayCtx?.slots[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: null,
      targetReps: null,
    });
    expect(todayCtx?.slots[0].previousPerformance).toBeNull();

    // Slot 2 (Seated Leg Curl) is history-seeded in Week 1 -> targetLoad: 130, targetReps: 12, targetRir: 3
    expect(todayCtx?.slots[1].exercise?.name).toBe('Seated Leg Curl');
    expect(todayCtx?.slots[1].musclePriority).toBe('Grow');
    expect(todayCtx?.slots[1].isUnseeded).toBe(false);
    expect(todayCtx?.slots[1].prescription).toEqual({
      targetRir: 3,
      targetLoad: 130,
      targetReps: 12,
    });

    // Verify getPreviousExerciseSlotPerformance resolves prior week's logged sets when in Week 2
    const mesoWithWeek1Logged = {
      ...mesoAfterDay1Completed,
      microcycles: mesoAfterDay1Completed.microcycles.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              workouts: m.workouts.map((w, wIdx) =>
                wIdx === 1
                  ? {
                      ...w,
                      status: 'Completed' as const,
                      completedAt: '2026-05-02T10:00:00.000Z',
                      exerciseSlots: w.exerciseSlots.map((slot, sIdx) =>
                        sIdx === 0
                          ? {
                              ...slot,
                              setRows: slot.setRows.map((sr, rIdx) => ({
                                ...sr,
                                loggedLoad: 220,
                                loggedReps: rIdx === 2 ? 7 : 8,
                                completed: true,
                              })),
                            }
                          : slot
                      ),
                    }
                  : w
              ),
            }
          : m
      ),
    };

    const week2Day2Slot1 =
      mesoWithWeek1Logged.microcycles[1].workouts[1].exerciseSlots[0];
    const prevPerf = getPreviousExerciseSlotPerformance(
      mesoWithWeek1Logged,
      {
        weekNumber: 2,
        dayNumber: 2,
        orderIndex: week2Day2Slot1.orderIndex,
        exerciseId: week2Day2Slot1.exerciseId,
      }
    );
    expect(prevPerf).toEqual({
      weekNumber: 1,
      sets: [
        { setNumber: 1, loggedLoad: 220, loggedReps: 8 },
        { setNumber: 2, loggedLoad: 220, loggedReps: 8 },
        { setNumber: 3, loggedLoad: 220, loggedReps: 7 },
      ],
    });
  });

  it('starts a Planned Workout (InProgress), carries SetRow 1 logged weight and reps forward onto remaining unlogged SetRows for an unseeded ExerciseSlot, seeds Week 1 prescriptions from prior non-deload history, and finishes the Workout (Completed)', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize',
      Hamstrings: 'Grow',
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const legCurl = SEEDED_EXERCISES.find(
      (e) => e.name === 'Seated Leg Curl'
    )!;

    // Build a prior Mesocycle where Seated Leg Curl was logged at 130 x 12 in non-deload Week 3 and 90 x 12 in Deload Week 4
    const priorMeso = createMaterializedMesocycle({
      name: 'Block #1',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Lower A',
          slots: [
            {
              id: 'p-1',
              orderIndex: 1,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower B',
          slots: [
            {
              id: 'p-2',
              orderIndex: 1,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-03-01T10:00:00.000Z',
    });

    const priorMesoWithLoggedHistory = {
      ...priorMeso,
      microcycles: priorMeso.microcycles.map((micro) => {
        if (micro.weekNumber === 3) {
          // Non-deload working set history: 130 lbs x 12 reps
          return {
            ...micro,
            workouts: micro.workouts.map((w, idx) =>
              idx === 0
                ? {
                    ...w,
                    status: 'Completed' as const,
                    exerciseSlots: w.exerciseSlots.map((s) => ({
                      ...s,
                      setRows: s.setRows.map((sr) => ({
                        ...sr,
                        loggedLoad: 130,
                        loggedReps: 12,
                        completed: true,
                      })),
                    })),
                  }
                : w
            ),
          };
        }
        if (micro.weekNumber === 4) {
          // Deload week: 90 lbs x 12 reps (should be ignored for non-deload seeding!)
          return {
            ...micro,
            workouts: micro.workouts.map((w, idx) =>
              idx === 0
                ? {
                    ...w,
                    status: 'Completed' as const,
                    exerciseSlots: w.exerciseSlots.map((s) => ({
                      ...s,
                      setRows: s.setRows.map((sr) => ({
                        ...sr,
                        loggedLoad: 90,
                        loggedReps: 12,
                        completed: true,
                      })),
                    })),
                  }
                : w
            ),
          };
        }
        return micro;
      }),
    };

    const seededMap = extractSeededPrescriptionsFromMesocycles([
      priorMesoWithLoggedHistory,
    ]);
    expect(seededMap[legCurl.id]).toEqual({
      targetLoad: 130,
      targetReps: 12,
    });
    expect(seededMap[squat.id]).toBeUndefined();

    // Now create Block #2 with Squat (unseeded) and Seated Leg Curl (seeded from prior non-deload history)
    let meso = createMaterializedMesocycle({
      name: 'Block #2',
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
              id: 'b2-s1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
            {
              id: 'b2-s2',
              orderIndex: 2,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower Body B',
          slots: [
            {
              id: 'b2-s3',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
          ],
        },
      ],
      seededPrescriptionsByExerciseId: seededMap,
      now: '2026-05-10T08:00:00.000Z',
    });

    const week1Day1 = meso.microcycles[0].workouts[0];
    expect(week1Day1.status).toBe('Planned');

    // Start the workout
    meso = startWorkout(meso, week1Day1.id, '2026-05-10T08:05:00.000Z');
    const startedWorkout = meso.microcycles[0].workouts[0];
    expect(startedWorkout.status).toBe('InProgress');
    expect(startedWorkout.updatedAt).toBe('2026-05-10T08:05:00.000Z');

    // Verify Unseeded Squat slot has targetLoad: null, targetReps: null
    const squatSlot = startedWorkout.exerciseSlots[0];
    expect(squatSlot.setRows.map((sr) => sr.prescription)).toEqual([
      { targetRir: 3, targetLoad: null, targetReps: null },
      { targetRir: 3, targetLoad: null, targetReps: null },
      { targetRir: 3, targetLoad: null, targetReps: null },
    ]);

    // Verify History-Seeded Leg Curl slot has targetLoad: 130, targetReps: 12
    const curlSlot = startedWorkout.exerciseSlots[1];
    expect(curlSlot.setRows.map((sr) => sr.prescription)).toEqual([
      { targetRir: 3, targetLoad: 130, targetReps: 12 },
      { targetRir: 3, targetLoad: 130, targetReps: 12 },
      { targetRir: 3, targetLoad: 130, targetReps: 12 },
    ]);

    // Log SetRow 1 on unseeded Squat: 225 lbs x 8 reps
    meso = logSetRow(
      meso,
      squatSlot.setRows[0].id,
      {
        loggedLoad: 225,
        loggedReps: 8,
        completed: true,
      },
      '2026-05-10T08:10:00.000Z'
    );

    const updatedSquatSlot =
      meso.microcycles[0].workouts[0].exerciseSlots[0];
    // Set 1 is completed with 225 x 8
    expect(updatedSquatSlot.setRows[0].loggedLoad).toBe(225);
    expect(updatedSquatSlot.setRows[0].loggedReps).toBe(8);
    expect(updatedSquatSlot.setRows[0].completed).toBe(true);

    // Remaining unlogged SetRows (Set 2 and Set 3) in the unseeded slot pre-fill with 225 and 8 as editable defaults while staying completed === false
    expect(updatedSquatSlot.setRows[1].loggedLoad).toBe(225);
    expect(updatedSquatSlot.setRows[1].loggedReps).toBe(8);
    expect(updatedSquatSlot.setRows[1].completed).toBe(false);
    expect(updatedSquatSlot.setRows[2].loggedLoad).toBe(225);
    expect(updatedSquatSlot.setRows[2].loggedReps).toBe(8);
    expect(updatedSquatSlot.setRows[2].completed).toBe(false);

    // User can edit Set 3's pre-filled reps to 7 and mark Set 2 and Set 3 completed
    meso = updateSetRow(
      meso,
      updatedSquatSlot.setRows[1].id,
      { completed: true },
      '2026-05-10T08:13:00.000Z'
    );
    meso = updateSetRow(
      meso,
      updatedSquatSlot.setRows[2].id,
      { loggedReps: 7, completed: true },
      '2026-05-10T08:16:00.000Z'
    );

    const completedSquatRows =
      meso.microcycles[0].workouts[0].exerciseSlots[0].setRows;
    expect(completedSquatRows.map((r) => ({
      load: r.loggedLoad,
      reps: r.loggedReps,
      completed: r.completed,
    }))).toEqual([
      { load: 225, reps: 8, completed: true },
      { load: 225, reps: 8, completed: true },
      { load: 225, reps: 7, completed: true },
    ]);

    // Finish the workout and verify state transitions to Completed and Calendar Matrix advances NEXT to Day 2
    meso = finishWorkout(meso, week1Day1.id, '2026-05-10T08:50:00.000Z');
    const finishedWorkout = meso.microcycles[0].workouts[0];
    expect(finishedWorkout.status).toBe('Completed');
    expect(finishedWorkout.completedAt).toBe('2026-05-10T08:50:00.000Z');

    const summary = getMesocycleMatrixSummary(meso, SEEDED_EXERCISES);
    expect(summary.completedWorkouts).toBe(1);
    expect(summary.nextWorkout).toEqual({
      workoutId: meso.microcycles[0].workouts[1].id,
      weekNumber: 1,
      dayNumber: 2,
    });
  });

  it('adds and removes SetRows on the fly during a Workout and swaps an Exercise for todayOnly vs remainingMicrocycles', () => {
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

    let meso = createMaterializedMesocycle({
      name: 'Block #3',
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
              id: 'b3-s1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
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
              id: 'b3-s2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-06-01T08:00:00.000Z',
    });

    // Complete Week 1 Day 1 and Day 2 so we are now in Week 2 Day 1
    meso = finishWorkout(
      meso,
      meso.microcycles[0].workouts[0].id,
      '2026-06-01T09:00:00.000Z'
    );
    meso = finishWorkout(
      meso,
      meso.microcycles[0].workouts[1].id,
      '2026-06-03T09:00:00.000Z'
    );

    const week2Day1 = meso.microcycles[1].workouts[0];
    meso = startWorkout(meso, week2Day1.id, '2026-06-08T08:00:00.000Z');
    const slotW2D1 = meso.microcycles[1].workouts[0].exerciseSlots[0];

    // Log Set 1 with 225 x 8
    meso = logSetRow(
      meso,
      slotW2D1.setRows[0].id,
      { loggedLoad: 225, loggedReps: 8, completed: true },
      '2026-06-08T08:05:00.000Z'
    );

    // + Add Set to Week 2 Day 1 Slot 1
    meso = addSetRowToSlot(meso, slotW2D1.id, '2026-06-08T08:06:00.000Z');
    const slotAfterAdd = meso.microcycles[1].workouts[0].exerciseSlots[0];
    const activeRowsAfterAdd = slotAfterAdd.setRows.filter(
      (sr) => sr.deletedAt === null
    );
    expect(activeRowsAfterAdd.length).toBe(3);
    expect(activeRowsAfterAdd[2].setNumber).toBe(3);
    expect(activeRowsAfterAdd[2].prescription.targetRir).toBe(2); // Week 2 targetRir = 2
    expect(activeRowsAfterAdd[2].loggedLoad).toBe(225);
    expect(activeRowsAfterAdd[2].loggedReps).toBe(8);
    expect(activeRowsAfterAdd[2].completed).toBe(false);

    // Week 3 Day 1 Slot 1 is unaffected by today's + Add Set
    expect(
      meso.microcycles[2].workouts[0].exerciseSlots[0].setRows.filter(
        (sr) => sr.deletedAt === null
      ).length
    ).toBe(2);

    // Remove uncompleted Set 2 from Week 2 Day 1 Slot 1
    const set2Id = activeRowsAfterAdd[1].id;
    meso = removeSetRowFromSlot(
      meso,
      slotW2D1.id,
      set2Id,
      '2026-06-08T08:07:00.000Z'
    );
    const slotAfterRemove = meso.microcycles[1].workouts[0].exerciseSlots[0];
    const activeRowsAfterRemove = slotAfterRemove.setRows.filter(
      (sr) => sr.deletedAt === null
    );
    expect(activeRowsAfterRemove.length).toBe(2);
    expect(activeRowsAfterRemove.map((r) => r.setNumber)).toEqual([1, 2]);
    const deletedRow = slotAfterRemove.setRows.find((r) => r.id === set2Id);
    expect(deletedRow?.deletedAt).toBe('2026-06-08T08:07:00.000Z');

    // Swap Exercise in Week 2 Day 1 Slot 1 with scope: 'todayOnly' -> Hack Squat
    const mesoTodaySwap = swapExerciseInSlot(meso, {
      workoutId: week2Day1.id,
      exerciseSlotId: slotW2D1.id,
      newExerciseId: hackSquat.id,
      scope: 'todayOnly',
      now: '2026-06-08T08:10:00.000Z',
    });

    // Week 1 (completed) remains Squat, Week 2 Day 1 becomes Hack Squat, Week 3 & Week 4 Day 1 remain Squat
    expect(
      mesoTodaySwap.microcycles[0].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(squat.id);
    expect(
      mesoTodaySwap.microcycles[1].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(hackSquat.id);
    expect(
      mesoTodaySwap.microcycles[2].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(squat.id);
    expect(
      mesoTodaySwap.microcycles[3].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(squat.id);

    // Swap Exercise in Week 2 Day 1 Slot 1 with scope: 'remainingMicrocycles' -> Front Squat
    const mesoRemainingSwap = swapExerciseInSlot(meso, {
      workoutId: week2Day1.id,
      exerciseSlotId: slotW2D1.id,
      newExerciseId: frontSquat.id,
      scope: 'remainingMicrocycles',
      historicalSeed: { targetLoad: 185, targetReps: 8 },
      now: '2026-06-08T08:12:00.000Z',
    });

    // Week 1 (completed) remains Squat; Week 2, Week 3, Week 4 Day 1 Slot 1 all become Front Squat
    expect(
      mesoRemainingSwap.microcycles[0].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(squat.id);
    expect(
      mesoRemainingSwap.microcycles[1].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(frontSquat.id);
    expect(
      mesoRemainingSwap.microcycles[2].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(frontSquat.id);
    expect(
      mesoRemainingSwap.microcycles[3].workouts[0].exerciseSlots[0].exerciseId
    ).toBe(frontSquat.id);
    // Day 2 slots remain untouched
    expect(
      mesoRemainingSwap.microcycles[1].workouts[1].exerciseSlots[0].exerciseId
    ).toBe(squat.id);
    // Historical seed applied to swapped slots
    expect(
      mesoRemainingSwap.microcycles[1].workouts[0].exerciseSlots[0].setRows[0]
        .prescription
    ).toEqual({
      targetRir: 2,
      targetLoad: 185,
      targetReps: 8,
    });
  });
});






