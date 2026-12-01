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



