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
  SORENESS_RATING_LABELS,
  JOINT_PAIN_RATING_LABELS,
  PUMP_RATING_LABELS,
  WORKLOAD_RATING_LABELS,
  needsPreExerciseSorenessPrompt,
  logPreExerciseSoreness,
  evaluateSorenessCoachingAlert,
  applySorenessSetReduction,
  needsPostExerciseBiofeedbackPrompt,
  evaluateJointPainCoachingAlert,
  calculateNextWeekPrescription,
  computeLoadAndRepProgression,
  calculateVolumeSetDelta,
  previewNextWeekAutoregulation,
  submitPostExerciseBiofeedback,
  applyExerciseSlotAutoregulation,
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

describe('Seam 1: Slice 4 (JEF-8) — Pre-Exercise Soreness, Post-Exercise Biofeedback & Autoregulation Progression Engine', () => {
  it('prompts for pre-exercise Soreness before the first ExerciseSlot targeting a PrimaryMuscleGroup in a Workout, records the rating (1–4), and offers a one-tap working set reduction when soreness === 4 (Still sore today) while enforcing a 1-set floor', () => {
    expect(SORENESS_RATING_LABELS).toEqual({
      1: 'Never got sore',
      2: 'Healed a couple days ago',
      3: 'Healed just on time',
      4: 'Still sore today',
    });

    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize',
      Hamstrings: 'Grow',
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const hackSquat = SEEDED_EXERCISES.find((e) => e.name === 'Hack Squat')!;
    const legCurl = SEEDED_EXERCISES.find(
      (e) => e.name === 'Seated Leg Curl'
    )!;

    let meso = createMaterializedMesocycle({
      name: 'Biofeedback Block',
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
              id: 'bf-s1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
            {
              id: 'bf-s2',
              orderIndex: 2,
              muscleGroup: 'Quads',
              exerciseId: hackSquat.id,
              week1SetCount: 1,
              deloadSetCount: 1,
            },
            {
              id: 'bf-s3',
              orderIndex: 3,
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
              id: 'bf-s4',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
          ],
        },
      ],
      now: '2026-07-01T08:00:00.000Z',
    });

    const w1d1 = meso.microcycles[0].workouts[0];
    const quadSlot1 = w1d1.exerciseSlots[0];
    const quadSlot2 = w1d1.exerciseSlots[1];
    const hamSlot = w1d1.exerciseSlots[2];

    // Before Soreness is rated, the first ExerciseSlot targeting Quads and the first ExerciseSlot targeting Hamstrings require a Soreness prompt
    expect(needsPreExerciseSorenessPrompt(w1d1, quadSlot1.id)).toBe(true);
    // The second ExerciseSlot targeting Quads does not prompt initially (prompt happens on the first slot for that PrimaryMuscleGroup)
    expect(needsPreExerciseSorenessPrompt(w1d1, quadSlot2.id)).toBe(false);
    expect(needsPreExerciseSorenessPrompt(w1d1, hamSlot.id)).toBe(true);

    // Rate Hamstrings soreness = 2 (Healed a couple days ago) -> no coaching reduction alert
    meso = logPreExerciseSoreness(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Hamstrings',
      soreness: 2,
      now: '2026-07-01T08:02:00.000Z',
    });
    const w1d1AfterHam = meso.microcycles[0].workouts[0];
    expect(w1d1AfterHam.sorenessRatings?.Hamstrings).toBe(2);
    expect(needsPreExerciseSorenessPrompt(w1d1AfterHam, hamSlot.id)).toBe(
      false
    );
    expect(
      evaluateSorenessCoachingAlert(w1d1AfterHam, 'Hamstrings')
    ).toBeNull();

    // Rate Quads soreness = 4 (Still sore today) -> surfaces a non-blocking coaching alert offering a one-tap working set reduction
    meso = logPreExerciseSoreness(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Quads',
      soreness: 4,
      now: '2026-07-01T08:03:00.000Z',
    });
    const w1d1AfterQuads = meso.microcycles[0].workouts[0];
    expect(w1d1AfterQuads.sorenessRatings?.Quads).toBe(4);
    expect(needsPreExerciseSorenessPrompt(w1d1AfterQuads, quadSlot1.id)).toBe(
      false
    );

    const quadsAlert = evaluateSorenessCoachingAlert(w1d1AfterQuads, 'Quads');
    expect(quadsAlert).toMatchObject({
      muscleGroup: 'Quads',
      soreness: 4,
      recommendedSetReduction: 1,
    });

    // Apply one-tap soreness set reduction for Quads in today's Workout:
    // Slot 1 (Squat, 3 sets) reduces to 2 active sets (1 soft-deleted); Slot 2 (Hack Squat, 1 set) stays at 1 set due to the 1-set floor!
    meso = applySorenessSetReduction(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Quads',
      now: '2026-07-01T08:04:00.000Z',
    });

    const reducedW1D1 = meso.microcycles[0].workouts[0];
    const reducedQuadSlot1Active = reducedW1D1.exerciseSlots[0].setRows.filter(
      (sr) => sr.deletedAt === null
    );
    const reducedQuadSlot2Active = reducedW1D1.exerciseSlots[1].setRows.filter(
      (sr) => sr.deletedAt === null
    );
    const hamSlotActive = reducedW1D1.exerciseSlots[2].setRows.filter(
      (sr) => sr.deletedAt === null
    );

    expect(reducedQuadSlot1Active.length).toBe(2);
    expect(reducedQuadSlot1Active.map((sr) => sr.setNumber)).toEqual([1, 2]);
    expect(reducedQuadSlot2Active.length).toBe(1);
    expect(hamSlotActive.length).toBe(2);

    // Week 2 Day 1 Quads slots are untouched by today's single-workout soreness reduction
    expect(
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows.filter(
        (sr) => sr.deletedAt === null
      ).length
    ).toBe(3);
  });

  it('triggers post-exercise Biofeedback when the final working SetRow of an ExerciseSlot is completed, surfaces a coaching alert on severe Joint Pain (2), and computes Week W+1 load vs. rep prescriptions using the 7.5% minimum load increment threshold', () => {
    expect(JOINT_PAIN_RATING_LABELS).toEqual({
      0: 'None',
      1: 'Mild',
      2: 'Severe',
    });
    expect(PUMP_RATING_LABELS).toEqual({
      1: 'Low',
      2: 'Moderate',
      3: 'Amazing',
    });
    expect(WORKLOAD_RATING_LABELS).toEqual({
      1: 'Easy',
      2: 'Good',
      3: 'Pushed to limits',
      4: 'Too much',
    });

    // 1. <= 7.5% minimum increment rule:
    // High Bar Back Squat: workingLoad = 220 lbs, workingReps = 8, minLoadIncrement = 5 lbs (5 / 220 = 2.27% <= 7.5%)
    // Target reps achieved, jointPain = 0 -> steps up Target Load by +5 lbs (225) at same Target Reps (8)
    const squatStepUp = calculateNextWeekPrescription({
      workingLoad: 220,
      workingReps: 8,
      targetLoad: 220,
      targetReps: 8,
      minLoadIncrement: 5,
      nextWeekTargetRir: 2,
      jointPain: 0,
      workload: 2,
    });
    expect(squatStepUp).toMatchObject({
      targetLoad: 225,
      targetReps: 8,
      targetRir: 2,
      decision: 'StepUpLoad',
    });

    // Exact 7.5% boundary: workingLoad = 100 lbs, minLoadIncrement = 7.5 lbs (7.5 / 100 = 7.5% <= 7.5%) -> steps up load to 107.5 lbs
    const boundaryStepUp = computeLoadAndRepProgression({
      workingLoad: 100,
      workingReps: 10,
      minLoadIncrement: 7.5,
      nextWeekTargetRir: 2,
      jointPain: 0,
    });
    expect(boundaryStepUp).toMatchObject({
      targetLoad: 107.5,
      targetReps: 10,
      targetRir: 2,
      decision: 'StepUpLoad',
    });

    // 2. > 7.5% minimum increment rule:
    // Dumbbell Lateral Raise: workingLoad = 25 lbs, workingReps = 12, minLoadIncrement = 5 lbs (5 / 25 = 20% > 7.5%)
    // Target reps achieved, jointPain = 0 -> holds Target Load at 25 lbs and steps up Target Reps by +1 (13)
    const lateralRaiseStepUp = calculateNextWeekPrescription({
      workingLoad: 25,
      workingReps: 12,
      targetLoad: 25,
      targetReps: 12,
      minLoadIncrement: 5,
      nextWeekTargetRir: 2,
      jointPain: 0,
      workload: 2,
    });
    expect(lateralRaiseStepUp).toMatchObject({
      targetLoad: 25,
      targetReps: 13,
      targetRir: 2,
      decision: 'StepUpReps',
    });

    // Bayesian Cable Lateral Raise: workingLoad = 30 lbs, workingReps = 14, minLoadIncrement = 2.5 lbs (2.5 / 30 = 8.33% > 7.5%) -> 30 lbs x 15 reps
    const cableRaiseStepUp = calculateNextWeekPrescription({
      workingLoad: 30,
      workingReps: 14,
      minLoadIncrement: 2.5,
      nextWeekTargetRir: 1,
      jointPain: 1, // Mild joint pain still allows rep step-up when reps hit
    });
    expect(cableRaiseStepUp).toMatchObject({
      targetLoad: 30,
      targetReps: 15,
      targetRir: 1,
      decision: 'StepUpReps',
    });

    // Bodyweight movement (workingLoad = 0): steps up reps by +1
    const bodyweightStepUp = calculateNextWeekPrescription({
      workingLoad: 0,
      workingReps: 10,
      minLoadIncrement: 2.5,
      nextWeekTargetRir: 2,
      jointPain: 0,
    });
    expect(bodyweightStepUp).toMatchObject({
      targetLoad: 0,
      targetReps: 11,
      targetRir: 2,
      decision: 'StepUpReps',
    });

    // 3. Missed target reps (logged 6 reps vs prescribed targetReps 8) with no severe joint pain -> holds load & target reps steady
    const missedRepsHold = calculateNextWeekPrescription({
      workingLoad: 225,
      workingReps: 6,
      targetLoad: 225,
      targetReps: 8,
      minLoadIncrement: 5,
      nextWeekTargetRir: 1,
      jointPain: 0,
      workload: 3,
    });
    expect(missedRepsHold).toMatchObject({
      targetLoad: 225,
      targetReps: 8,
      targetRir: 1,
      decision: 'HoldSteady',
    });

    // 4. Severe Joint Pain (jointPain = 2) -> surfaces coaching alert AND reduces load by 1 minimum increment
    expect(
      evaluateJointPainCoachingAlert({
        jointPain: 0,
        pump: 2,
        workload: 2,
      })
    ).toBeNull();
    expect(
      evaluateJointPainCoachingAlert({
        jointPain: 1,
        pump: 2,
        workload: 2,
      })
    ).toBeNull();

    const severePainAlert = evaluateJointPainCoachingAlert({
      jointPain: 2,
      pump: 2,
      workload: 3,
    });
    expect(severePainAlert).toMatchObject({
      jointPain: 2,
      recommendedActions: ['SwapExercise', 'ReduceLoadAndSets'],
    });

    const severePainPrescription = calculateNextWeekPrescription({
      workingLoad: 225,
      workingReps: 8,
      targetLoad: 225,
      targetReps: 8,
      minLoadIncrement: 5,
      nextWeekTargetRir: 1,
      jointPain: 2,
      workload: 3,
    });
    expect(severePainPrescription).toMatchObject({
      targetLoad: 220,
      targetReps: 8,
      targetRir: 1,
      decision: 'ReduceLoadForJointPain',
    });
  });

  it('computes the Biofeedback Volume Autoregulation Matrix (-1, 0, +1, +2) across Emphasize, Grow, and Maintain priorities without hard-clamping at static population MRV while enforcing a 1-set floor, and immediately updates Week W+1 SetRows and Prescriptions on submitPostExerciseBiofeedback', () => {
    // 1. Safety / Overreaching Reductions (-1) across any MusclePriority
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 4, // Still sore today
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(-1);

    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 2,
        jointPain: 2, // Severe joint pain
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(-1);

    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 4, // Too much workload
        targetRepsAchieved: true,
      })
    ).toBe(-1);

    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: false, // Missed target reps
      })
    ).toBe(-1);

    // 2. Maintain Priority: holds volume steady (0) unless biofeedback requires a reduction (-1)
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Maintain',
        soreness: 1,
        jointPain: 0,
        pump: 1,
        workload: 1,
        targetRepsAchieved: true,
      })
    ).toBe(0);

    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Maintain',
        soreness: 4,
        jointPain: 0,
        pump: 2,
        workload: 3,
        targetRepsAchieved: true,
      })
    ).toBe(-1);

    // 3. Grow Priority:
    // Recovered well (soreness <= 3), manageable workload (workload <= 2), low/moderate pump (pump <= 2), jointPain = 0 -> +1 set
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(1);

    // Soreness = 3 (Healed just on time) with Pump = 3 (Amazing) -> holds steady (0)
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 3,
        jointPain: 0,
        pump: 3,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(0);

    // Workload = 3 (Pushed to limits) or JointPain = 1 (Mild) -> holds steady (0)
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 3,
        targetRepsAchieved: true,
      })
    ).toBe(0);

    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 2,
        jointPain: 1,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(0);

    // 4. Emphasize Priority:
    // Under-stimulated & well-recovered (soreness = 1, pump = 1, workload = 1, jointPain = 0) -> +2 sets
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 1,
        jointPain: 0,
        pump: 1,
        workload: 1,
        targetRepsAchieved: true,
      })
    ).toBe(2);

    // Well-recovered (soreness = 2, pump = 2, workload = 2, jointPain = 0) -> +1 set
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(1);

    // Soreness = 3 (Healed just on time) + workload <= 2 + pump <= 2 + jointPain = 0 -> +1 set
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 3,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(1);

    // Soreness = 3 + pump = 3 (Amazing) -> holds steady (0)
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 3,
        jointPain: 0,
        pump: 3,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(0);

    // 5. CRITICAL SPEC INVARIANT: Seeded population MRV NEVER hard-clamps upward volume progression!
    // Create a Mesocycle where Chest (Emphasize, seeded population MRV = 18 sets/wk) is already at 18 sets/wk in Week 1
    // (two Chest slots of 9 sets each = 18 sets/wk = DEFAULT_VOLUME_LANDMARKS.Chest.mrv),
    // and Calves (Maintain) has a 1-set ExerciseSlot to verify the 1-set floor on -1 reduction,
    // and Side Delts (Grow) has a light isolation Exercise (Bayesian Cable Lateral Raise, minLoadIncrement = 2.5 lbs, workingLoad = 30 lbs -> 8.33% > 7.5% -> +1 rep progression).
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      'Side Delts': 'Grow',
      Calves: 'Maintain',
    });

    const barbellBench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!; // minLoadIncrement: 5
    const inclineDb = SEEDED_EXERCISES.find(
      (e) => e.name === 'Incline Dumbbell Bench Press'
    )!; // minLoadIncrement: 5
    const bayesianRaise = SEEDED_EXERCISES.find(
      (e) => e.name === 'Bayesian Cable Lateral Raise'
    )!; // minLoadIncrement: 2.5
    const calfRaise = SEEDED_EXERCISES.find(
      (e) => e.name === 'Standing Calf Raise'
    )!; // minLoadIncrement: 5

    let meso = createMaterializedMesocycle({
      name: 'Autoregulation Progression Block',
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
              id: 'ar-s1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: barbellBench.id,
              week1SetCount: 9,
              deloadSetCount: 4,
            },
            {
              id: 'ar-s2',
              orderIndex: 2,
              muscleGroup: 'Side Delts',
              exerciseId: bayesianRaise.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
            {
              id: 'ar-s3',
              orderIndex: 3,
              muscleGroup: 'Calves',
              exerciseId: calfRaise.id,
              week1SetCount: 1, // Already at the 1-set minimum floor!
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Upper B',
          slots: [
            {
              id: 'ar-s4',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: inclineDb.id,
              week1SetCount: 9,
              deloadSetCount: 4,
            },
          ],
        },
      ],
      now: '2026-07-10T08:00:00.000Z',
    });

    // Verify Week 1 Chest weekly direct sets start at 18 (which equals DEFAULT_VOLUME_LANDMARKS.Chest.mrv = 18)
    expect(DEFAULT_VOLUME_LANDMARKS.Chest.mrv).toBe(18);
    expect(
      calculateWeeklyDirectSets(meso.microcycles[0], SEEDED_EXERCISES).Chest
    ).toBe(18);

    const w1d1 = meso.microcycles[0].workouts[0];
    meso = startWorkout(meso, w1d1.id, '2026-07-10T08:01:00.000Z');

    // Rate Pre-Exercise Soreness for Chest = 1 (Never got sore), Side Delts = 2 (Healed a couple days ago), Calves = 4 (Still sore today)
    meso = logPreExerciseSoreness(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Chest',
      soreness: 1,
      now: '2026-07-10T08:02:00.000Z',
    });
    meso = logPreExerciseSoreness(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Side Delts',
      soreness: 2,
      now: '2026-07-10T08:02:30.000Z',
    });
    meso = logPreExerciseSoreness(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Calves',
      soreness: 4,
      now: '2026-07-10T08:03:00.000Z',
    });

    // Log all 9 sets of Barbell Bench Press at 200 lbs x 8 reps (5 / 200 = 2.5% <= 7.5% -> Week 2 should prescribe 205 lbs x 8 reps @ 2 RIR)
    const benchSlotW1 = meso.microcycles[0].workouts[0].exerciseSlots[0];
    expect(needsPostExerciseBiofeedbackPrompt(benchSlotW1)).toBe(false);

    for (const sr of benchSlotW1.setRows) {
      meso = logSetRow(
        meso,
        sr.id,
        { loggedLoad: 200, loggedReps: 8, completed: true },
        '2026-07-10T08:15:00.000Z'
      );
    }

    const benchSlotAfterSets = meso.microcycles[0].workouts[0].exerciseSlots[0];
    // Final working SetRow is completed and biofeedback is not yet logged -> needsPostExerciseBiofeedbackPrompt is true!
    expect(needsPostExerciseBiofeedbackPrompt(benchSlotAfterSets)).toBe(true);

    // Preview engine forecast before saving: soreness=1, jointPain=0, pump=1, workload=1 on Emphasize -> +2 sets (9 -> 11 sets, total Chest sets 20 > 18 MRV!) and 205 lbs x 8 @ 2 RIR
    const benchForecast = previewNextWeekAutoregulation(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: benchSlotAfterSets.id,
      biofeedback: { jointPain: 0, pump: 1, workload: 1 },
    });
    expect(benchForecast).toMatchObject({
      nextWeekNumber: 2,
      isNextWeekDeload: false,
      setDelta: 2,
      currentSetCount: 9,
      nextSetCount: 11,
      nextPrescription: {
        targetRir: 2,
        targetLoad: 205,
        targetReps: 8,
        decision: 'StepUpLoad',
      },
      coachingAlert: null,
    });

    // Submit post-exercise biofeedback for Barbell Bench Press
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: benchSlotAfterSets.id,
      biofeedback: { jointPain: 0, pump: 1, workload: 1 },
      now: '2026-07-10T08:16:00.000Z',
    });

    const benchSlotW1Saved = meso.microcycles[0].workouts[0].exerciseSlots[0];
    expect(benchSlotW1Saved.biofeedback).toEqual({
      jointPain: 0,
      pump: 1,
      workload: 1,
    });
    expect(needsPostExerciseBiofeedbackPrompt(benchSlotW1Saved)).toBe(false);

    // Verify Week 2 Barbell Bench Press slot now has 11 working sets (9 + 2 = 11), pushing Week 2 Chest direct sets to 20 sets/wk (> 18 static MRV!)
    const benchSlotW2 = meso.microcycles[1].workouts[0].exerciseSlots[0];
    const activeBenchRowsW2 = benchSlotW2.setRows.filter(
      (sr) => sr.deletedAt === null
    );
    expect(activeBenchRowsW2.length).toBe(11);
    expect(activeBenchRowsW2.map((sr) => sr.setNumber)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    for (const sr of activeBenchRowsW2) {
      expect(sr.prescription).toEqual({
        targetRir: 2,
        targetLoad: 205,
        targetReps: 8,
      });
    }
    expect(
      calculateWeeklyDirectSets(meso.microcycles[1], SEEDED_EXERCISES).Chest
    ).toBe(20);
    expect(
      calculateWeeklyDirectSets(meso.microcycles[1], SEEDED_EXERCISES).Chest
    ).toBeGreaterThan(DEFAULT_VOLUME_LANDMARKS.Chest.mrv);

    // Now log all 3 sets of Bayesian Cable Lateral Raise at 30 lbs x 14 reps (minLoadIncrement = 2.5 -> 2.5 / 30 = 8.33% > 7.5% -> +1 rep progression to 30 lbs x 15 reps @ 2 RIR)
    const sideDeltSlotW1 = meso.microcycles[0].workouts[0].exerciseSlots[1];
    for (const sr of sideDeltSlotW1.setRows) {
      meso = logSetRow(
        meso,
        sr.id,
        { loggedLoad: 30, loggedReps: 14, completed: true },
        '2026-07-10T08:25:00.000Z'
      );
    }
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: sideDeltSlotW1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
      now: '2026-07-10T08:26:00.000Z',
    });

    const sideDeltSlotW2 = meso.microcycles[1].workouts[0].exerciseSlots[1];
    const activeSideDeltRowsW2 = sideDeltSlotW2.setRows.filter(
      (sr) => sr.deletedAt === null
    );
    expect(activeSideDeltRowsW2.length).toBe(4); // 3 + 1 = 4 sets (Grow priority, soreness=2, pump=2, workload=2)
    for (const sr of activeSideDeltRowsW2) {
      expect(sr.prescription).toEqual({
        targetRir: 2,
        targetLoad: 30,
        targetReps: 15,
      });
    }

    // Now log the single set of Standing Machine Calf Raise at 160 lbs x 15 reps and submit severe jointPain = 2, soreness = 4, workload = 4
    // Volume delta is -1, but since currentSetCount is 1, Week 2 MUST enforce the minimum floor of 1 working set (never 0 sets), while reducing load by minLoadIncrement (160 - 10 = 150 lbs)!
    const calfSlotW1 = meso.microcycles[0].workouts[0].exerciseSlots[2];
    meso = logSetRow(
      meso,
      calfSlotW1.setRows[0].id,
      { loggedLoad: 160, loggedReps: 15, completed: true },
      '2026-07-10T08:35:00.000Z'
    );
    meso = applyExerciseSlotAutoregulation(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: calfSlotW1.id,
      biofeedback: { jointPain: 2, pump: 1, workload: 4 },
      now: '2026-07-10T08:36:00.000Z',
    });

    const calfSlotW2 = meso.microcycles[1].workouts[0].exerciseSlots[2];
    const activeCalfRowsW2 = calfSlotW2.setRows.filter(
      (sr) => sr.deletedAt === null
    );
    expect(activeCalfRowsW2.length).toBe(1); // 1-set minimum floor enforced!
    expect(activeCalfRowsW2[0].prescription).toEqual({
      targetRir: 2,
      targetLoad: 155,
      targetReps: 15,
    });
  });
});







