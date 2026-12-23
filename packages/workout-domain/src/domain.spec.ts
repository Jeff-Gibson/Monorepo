import { describe, it, expect } from 'vitest';
import {
  MUSCLE_GROUPS,
  EQUIPMENT_TYPES,
  DEFAULT_VOLUME_LANDMARKS,
  DraftScheduledWorkout,
  Exercise,
  ExerciseBiofeedback,
  ExerciseSlot,
  Mesocycle,
  MuscleGroup,
  MusclePriority,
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
  WEEK1_SETS_PER_EXERCISE,
  calculateDeloadSetCount,
  getWeek1ExerciseCount,
  MUSCLE_PRIORITY_WEEKLY_SET_DELTAS,
  MAX_EMPHASIZED_FREQUENCY_DAYS_PER_WEEK,
  calculateVolumeRampCeiling,
  calculateMuscleVolumeTrajectory,
  PRIORITIZED_VOLUME_CEILINGS,
  generateDraftWorkoutSchedule,
  autoFillExerciseSlots,
  removeExerciseSlotFromDraftWorkout,
  replaceExerciseInDraftSlot,
  appendExerciseSlotToDraftWorkout,
  reorderExerciseSlotsInDraftWorkout,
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
  calculateVolumeLandmarkAnalytics,
  calculateEstimated1RM,
  calculateExerciseProgressionAnalytics,
  getExerciseHistoricalPerformance,
  calculateBiofeedbackTrends,
  extractClonedDraftScheduleFromMesocycle,
  rolloverMesocycle,
  cloneMesocycleWithRollover,
  evaluateWorkoutFinishGate,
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
      mv: 4,
      mev: 6,
      mav: 6,
      mrv: 16,
    });
    expect(DEFAULT_VOLUME_LANDMARKS.Quads).toEqual({
      mv: 4,
      mev: 6,
      mav: 6,
      mrv: 14,
    });
    expect(DEFAULT_VOLUME_LANDMARKS.Back).toEqual({
      mv: 6,
      mev: 8,
      mav: 8,
      mrv: 20,
    });
    expect(DEFAULT_VOLUME_LANDMARKS['Side Delts']).toEqual({
      mv: 6,
      mev: 8,
      mav: 8,
      mrv: 24,
    });

    // Band-derived points stay monotone for zone classification. MAV may
    // EQUAL MEV where the published bands touch (e.g. Chest MEV 4-6, MAV
    // 6-16 — the adaptive zone starts the moment effectiveness does), but
    // never precede it, and MRV stays strictly above MAV.
    for (const muscleGroup of MUSCLE_GROUPS) {
      const landmarks = DEFAULT_VOLUME_LANDMARKS[muscleGroup];
      expect(landmarks).toBeDefined();
      expect(landmarks.mv).toBeGreaterThanOrEqual(0);
      expect(landmarks.mev).toBeGreaterThanOrEqual(landmarks.mv);
      expect(landmarks.mav).toBeGreaterThanOrEqual(landmarks.mev);
      expect(landmarks.mrv).toBeGreaterThan(landmarks.mav);
    }
  });

  it('provides a seeded hypertrophy Exercise catalog covering all 14 Muscle Groups and 5 Equipment Types with UUIDv4 ids, sync timestamps, and no rep range tier', () => {
    expect(SEEDED_EXERCISES.length).toBe(90);

    for (const muscleGroup of MUSCLE_GROUPS) {
      for (const equipmentType of EQUIPMENT_TYPES) {
        const pairMatches = SEEDED_EXERCISES.filter(
          (ex) =>
            ex.primaryMuscleGroup === muscleGroup &&
            ex.equipmentType === equipmentType
        );
        expect(pairMatches.length).toBeGreaterThanOrEqual(1);
      }
    }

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
      expect(
        'repRangeTier' in (exercise as unknown as Record<string, unknown>)
      ).toBe(false);
      expect(
        'repRange' in (exercise as unknown as Record<string, unknown>)
      ).toBe(false);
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
      'Cable Belt Squat',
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

  it('matches search as a case-insensitive name substring only (AND with filters, Custom included)', () => {
    // Name-only: 'cable' as a query must not match every Cable exercise,
    // only names containing 'cable'.
    const cableByName = filterExercises(SEEDED_EXERCISES, {
      searchQuery: 'cable',
    });
    expect(cableByName.length).toBeGreaterThan(0);
    for (const exercise of cableByName) {
      expect(exercise.name.toLowerCase()).toContain('cable');
    }
    expect(
      cableByName.some((exercise) => exercise.equipmentType !== 'Cable')
    ).toBe(false);

    const upperBench = filterExercises(SEEDED_EXERCISES, {
      searchQuery: 'BENCH',
    });
    expect(upperBench.length).toBeGreaterThan(0);
    for (const exercise of upperBench) {
      expect(exercise.name.toLowerCase()).toContain('bench');
    }

    // AND composition: search narrows within the muscle scope.
    const chestBench = filterExercises(SEEDED_EXERCISES, {
      searchQuery: 'bench',
      primaryMuscleGroup: 'Chest',
    });
    expect(chestBench.length).toBeGreaterThan(0);
    for (const exercise of chestBench) {
      expect(exercise.primaryMuscleGroup).toBe('Chest');
      expect(exercise.name.toLowerCase()).toContain('bench');
    }
    expect(chestBench.length).toBeLessThanOrEqual(upperBench.length);

    // Custom Exercises are first-class in search.
    const custom = createCustomExercise({
      name: 'My Custom Bench Special',
      primaryMuscleGroup: 'Chest',
      equipmentType: 'Dumbbell',
      minLoadIncrement: 2.5,
    });
    expect(
      filterExercises([...SEEDED_EXERCISES, custom], {
        searchQuery: 'custom bench',
      }).map((exercise) => exercise.id)
    ).toContain(custom.id);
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

  it('seeds Week 1 direct working set counts from Volume Landmarks (MV band top for Maintain, MEV band top for Grow/Emphasize, closest multiple of three), auto-fills slots by Equipment Profile, and materializes the full Mesocycle grid with rounded-half Deload sets and direct-set matrix summaries', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize', // MEV band top 6 -> seed 6
      Quads: 'Emphasize', // MEV band top 6 -> seed 6
      'Side Delts': 'Emphasize', // MEV band top 8 -> seed 9
      Back: 'Grow', // MEV band top 8 -> seed 9
      Hamstrings: 'Grow', // MEV band top 4 -> seed 3
      Biceps: 'Maintain', // MV band top 8 -> seed 9
      Triceps: 'Maintain', // MV band top 4 -> seed 3
      Calves: 'Maintain', // MV band top 4 -> seed 3
      'Rear Delts': 'Maintain', // MV band top 4 -> seed 3
      Forearms: 'Maintain', // MV band top 4 -> seed 3
      Glutes: 'Maintain', // MV band top 6 -> seed 6
      'Front Delts': 'Maintain', // MV band top 2 -> seed 3
      Traps: 'Maintain', // MV band top 4 -> seed 3
      Abs: 'Maintain', // MV band top 4 -> seed 3
    });

    expect(getWeek1TargetDirectSets('Chest', priorities.Chest)).toBe(6);
    expect(getWeek1TargetDirectSets('Quads', priorities.Quads)).toBe(6);
    expect(getWeek1TargetDirectSets('Back', priorities.Back)).toBe(9);
    expect(getWeek1TargetDirectSets('Hamstrings', priorities.Hamstrings)).toBe(
      3
    );
    expect(getWeek1TargetDirectSets('Biceps', priorities.Biceps)).toBe(9);
    expect(getWeek1TargetDirectSets('Glutes', priorities.Glutes)).toBe(6);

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

    // Verify strict EquipmentProfile filtering in autoFillExerciseSlots:
    // 1. Every single-equipment profile can auto-fill all 14 Muscle Groups from SEEDED_EXERCISES
    for (const singleEquipment of EQUIPMENT_TYPES) {
      const singleEqProfile = createDefaultEquipmentProfile({
        availableEquipmentTypes: [singleEquipment],
      });
      const allGrowPriorities = getDefaultMusclePriorities('Grow');
      const fullSchedule = generateDraftWorkoutSchedule({
        workoutsPerWeek: 3,
        startMethod: 'PrebuiltTemplate',
        templateId: 'FullBody',
        musclePriorities: allGrowPriorities,
      });
      const filledSingleEq = autoFillExerciseSlots(fullSchedule, {
        exercises: SEEDED_EXERCISES,
        equipmentProfile: singleEqProfile,
      });
      for (const workout of filledSingleEq) {
        for (const slot of workout.slots) {
          expect(slot.exerciseId).toBeTruthy();
          const chosen = SEEDED_EXERCISES.find((e) => e.id === slot.exerciseId);
          expect(chosen?.equipmentType).toBe(singleEquipment);
        }
      }
    }

    // 2. When a custom catalog has NO exercise matching the user's EquipmentProfile,
    // autoFillExerciseSlots NEVER falls back to an excluded EquipmentType (leaves exerciseId null)
    const barbellOnlyCatalog = SEEDED_EXERCISES.filter(
      (ex) => ex.equipmentType === 'Barbell'
    );
    const cableOnlyProfile = createDefaultEquipmentProfile({
      availableEquipmentTypes: ['Cable'],
    });
    const unmatchedFilled = autoFillExerciseSlots(draftSchedule, {
      exercises: barbellOnlyCatalog,
      equipmentProfile: cableOnlyProfile,
    });
    for (const workout of unmatchedFilled) {
      for (const slot of workout.slots) {
        expect(slot.exerciseId).toBeNull();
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

    // Verify Week 1 direct sets per Primary Muscle Group match the landmark
    // seeds (MV band top for Maintain, MEV band top for Grow/Emphasize, closest
    // multiple of three). Every muscle now carries direct work — Maintain no
    // longer erases a muscle from the plan — and Secondary Muscle Groups still
    // contribute 0 (each count below comes only from that muscle's own slots).
    const week1DirectSets = calculateWeeklyDirectSets(
      mesocycle.microcycles[0],
      SEEDED_EXERCISES
    );
    expect(week1DirectSets).toEqual({
      Chest: 6,
      Back: 9,
      Quads: 6,
      Hamstrings: 3,
      Glutes: 6,
      Calves: 3,
      'Front Delts': 3,
      'Side Delts': 9,
      'Rear Delts': 3,
      Biceps: 9,
      Triceps: 3,
      Traps: 3,
      Forearms: 3,
      Abs: 3,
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

    // Verify Week 5 Deload cuts every slot to a rounded half of its Week-1
    // sets (a 3-set Exercise deloads at 2) and prescribes 4 RIR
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
    // Every Week-1 slot holds exactly 3 sets, so the Deload grid holds
    // exactly two thirds as many set rows — a real half per Exercise
    // (calculateDeloadSetCount(3) === 2), not a two-thirds cut.
    expect(deloadTotalSets).toBe(Math.round(week1TotalSets * (2 / 3)));

    for (const workout of deloadMicrocycle.workouts) {
      for (const slot of workout.exerciseSlots) {
        expect(slot.setRows.length).toBe(2);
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
    expect(matrixSummary.weeklyDirectSetsByWeek[1].Chest).toBe(6);
    expect(matrixSummary.weeklyDirectSetsByWeek[1]['Front Delts']).toBe(3);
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
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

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
    const prevPerf = getPreviousExerciseSlotPerformance(mesoWithWeek1Logged, {
      weekNumber: 2,
      dayNumber: 2,
      orderIndex: week2Day2Slot1.orderIndex,
      exerciseId: week2Day2Slot1.exerciseId,
    });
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
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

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

    const updatedSquatSlot = meso.microcycles[0].workouts[0].exerciseSlots[0];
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
    expect(
      completedSquatRows.map((r) => ({
        load: r.loggedLoad,
        reps: r.loggedReps,
        completed: r.completed,
      }))
    ).toEqual([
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

    // Same-exercise swap is a safe no-op that returns the mesocycle unchanged without resetting logged sets
    const sameExerciseNoOp = swapExerciseInSlot(meso, {
      workoutId: week2Day1.id,
      exerciseSlotId: slotW2D1.id,
      newExerciseId: squat.id,
      scope: 'todayOnly',
      now: '2026-06-08T08:09:00.000Z',
    });
    expect(sameExerciseNoOp).toBe(meso);
    expect(
      sameExerciseNoOp.microcycles[1].workouts[0].exerciseSlots[0].setRows[0]
        .loggedLoad
    ).toBe(225);
    expect(
      sameExerciseNoOp.microcycles[1].workouts[0].exerciseSlots[0].setRows[0]
        .completed
    ).toBe(true);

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
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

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

    // 3. Grow Priority: adds a set only on clear under-stimulation (last
    // resort). Triple-1s (soreness = 1, pump = 1, workload = 1,
    // jointPain = 0) -> +1 set; a merely "good" week holds steady (0) and
    // progresses load/reps instead.
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 1,
        jointPain: 0,
        pump: 1,
        workload: 1,
        targetRepsAchieved: true,
      })
    ).toBe(1);

    // Recovered but adequately stimulated (soreness = 2, pump = 2,
    // workload = 2) -> holds steady (0): the stimulus landed, so volume
    // stays while load/reps progress.
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Grow',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(0);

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

    // 4. Emphasize Priority: +2 only on strict triple-1s (under-stimulated &
    // well-recovered); +1 on narrow low-stimulus (pump = 1, workload <= 2,
    // soreness <= 2); everything else with adequate stimulus holds (0).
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

    // Merely "good" weeks hold steady (0): adequate stimulus, so load/reps
    // progress instead of volume.
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 2,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(0);

    // Soreness = 3 (Healed just on time) + workload <= 2 + pump <= 2 + jointPain = 0 -> holds steady (0):
    // adequate stimulus at this soreness never adds under last-resort rules
    expect(
      calculateVolumeSetDelta({
        musclePriority: 'Emphasize',
        soreness: 3,
        jointPain: 0,
        pump: 2,
        workload: 2,
        targetRepsAchieved: true,
      })
    ).toBe(0);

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
    // Create a Mesocycle where Chest (Emphasize, seeded population MRV = 16 sets/wk) already sits at 18 sets/wk in Week 1
    // (two Chest slots of 9 sets each = 18 sets/wk > DEFAULT_VOLUME_LANDMARKS.Chest.mrv = 16),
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

    // Verify Week 1 Chest weekly direct sets start at 18 (already above DEFAULT_VOLUME_LANDMARKS.Chest.mrv = 16)
    expect(DEFAULT_VOLUME_LANDMARKS.Chest.mrv).toBe(16);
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

    // Preview engine forecast before saving: soreness=1, jointPain=0, pump=1, workload=1 on Emphasize -> +2 sets (9 -> 11 sets, total Chest sets 20 > 16 MRV!) and 205 lbs x 8 @ 2 RIR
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

    // Verify Week 2 Barbell Bench Press slot now has 11 working sets (9 + 2 = 11), pushing Week 2 Chest direct sets to 20 sets/wk (> 16 static MRV!)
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

    // Now log all 3 sets of Bayesian Cable Lateral Raise at 30 lbs x 14 reps (2.5 / 30 = 8.33% > 7.5% -> +1 rep progression to 30 lbs x 15 reps @ 2 RIR).
    // Volume holds at 3 sets under last-resort rules (Grow adds only on
    // triple-1s; soreness = 2, pump = 2, workload = 2 is adequate stimulus).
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
    expect(activeSideDeltRowsW2.length).toBe(3); // holds at 3 sets (adequate stimulus); load/reps still progress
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

describe('Seam 1: Slice 5 (JEF-9) — Volume Landmarks Analytics, e1RM Progression, Biofeedback Trends & Mesocycle Rollover', () => {
  it('computes Weekly Direct Sets vs. Volume Landmarks across all 14 Muscle Groups with strict 1:1 PrimaryMuscleGroup accounting (0 SecondaryMuscleGroup contribution) and classifies volume zones including AboveMRV', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize', // MV: 4, MEV: 6, MAV: 6, MRV: 16
      Quads: 'Emphasize', // MV: 4, MEV: 6, MAV: 6, MRV: 14
      Back: 'Grow', // MV: 6, MEV: 8, MAV: 8, MRV: 20
      Hamstrings: 'Grow', // MV: 2, MEV: 4, MAV: 4, MRV: 8
      Biceps: 'Maintain', // MV: 8, MEV: 10, MAV: 14, MRV: 20
      Calves: 'Maintain', // MV: 4, MEV: 6, MAV: 6, MRV: 16
    });

    // Incline Dumbbell Bench Press: Primary = Chest, Secondary = ['Front Delts', 'Triceps']
    const inclineDb = SEEDED_EXERCISES.find(
      (e) => e.name === 'Incline Dumbbell Bench Press'
    )!;
    // High Bar Back Squat: Primary = Quads, Secondary = ['Glutes']
    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    // Neutral Grip Lat Pulldown: Primary = Back, Secondary = ['Biceps', 'Rear Delts']
    const latPulldown = SEEDED_EXERCISES.find(
      (e) => e.name === 'Neutral Grip Lat Pulldown'
    )!;
    // Seated Leg Curl: Primary = Hamstrings, Secondary = []
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;
    // Standing Calf Raise: Primary = Calves, Secondary = []
    const calfRaise = SEEDED_EXERCISES.find(
      (e) => e.name === 'Standing Calf Raise'
    )!;

    let meso = createMaterializedMesocycle({
      name: 'Analytics Block',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: priorities,
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Full Body A',
          slots: [
            {
              id: 'an-s1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: inclineDb.id,
              week1SetCount: 20, // 20 direct sets -> AboveMRV (Chest MRV = 16)
              deloadSetCount: 10,
            },
            {
              id: 'an-s2',
              orderIndex: 2,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 15, // 15 direct sets -> AboveMRV (Quads MRV = 14)
              deloadSetCount: 7,
            },
            {
              id: 'an-s3',
              orderIndex: 3,
              muscleGroup: 'Back',
              exerciseId: latPulldown.id,
              week1SetCount: 11, // 11 direct sets -> MAV_to_MRV (Back MAV=8, MRV=20)
              deloadSetCount: 5,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Full Body B',
          slots: [
            {
              id: 'an-s4',
              orderIndex: 1,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 5, // 5 direct sets -> MAV_to_MRV (Hamstrings MAV=4, MRV=8)
              deloadSetCount: 2,
            },
            {
              id: 'an-s5',
              orderIndex: 2,
              muscleGroup: 'Calves',
              exerciseId: calfRaise.id,
              week1SetCount: 4, // 4 direct sets -> MV_to_MEV (Calves MV=4, MEV=6)
              deloadSetCount: 2,
            },
          ],
        },
      ],
      now: '2026-08-01T08:00:00.000Z',
    });

    // Complete 14 of the 20 scheduled Chest sets in Week 1, and all 15 Quads sets
    const w1d1 = meso.microcycles[0].workouts[0];
    for (let i = 0; i < 14; i++) {
      meso = logSetRow(
        meso,
        w1d1.exerciseSlots[0].setRows[i].id,
        { loggedLoad: 80, loggedReps: 10, completed: true },
        '2026-08-01T08:10:00.000Z'
      );
    }
    for (const sr of w1d1.exerciseSlots[1].setRows) {
      meso = logSetRow(
        meso,
        sr.id,
        { loggedLoad: 225, loggedReps: 8, completed: true },
        '2026-08-01T08:25:00.000Z'
      );
    }

    const report = calculateVolumeLandmarkAnalytics(meso, 1, SEEDED_EXERCISES);

    expect(report.weekNumber).toBe(1);
    expect(report.isDeload).toBe(false);
    expect(report.items.length).toBe(14);

    // Chest: 20 scheduled sets (AboveMRV), 14 completed sets (MAV_to_MRV)
    expect(report.byMuscleGroup.Chest).toMatchObject({
      muscleGroup: 'Chest',
      musclePriority: 'Emphasize',
      landmarks: { mv: 4, mev: 6, mav: 6, mrv: 16 },
      scheduledDirectSets: 20,
      completedDirectSets: 14,
      scheduledVolumeZone: 'AboveMRV',
      completedVolumeZone: 'MAV_to_MRV',
    });

    // Quads: 15 scheduled & 15 completed -> AboveMRV
    expect(report.byMuscleGroup.Quads).toMatchObject({
      muscleGroup: 'Quads',
      musclePriority: 'Emphasize',
      landmarks: { mv: 4, mev: 6, mav: 6, mrv: 14 },
      scheduledDirectSets: 15,
      completedDirectSets: 15,
      scheduledVolumeZone: 'AboveMRV',
      completedVolumeZone: 'AboveMRV',
    });

    // Back: 11 scheduled, 0 completed -> scheduled MAV_to_MRV, completed BelowMV
    expect(report.byMuscleGroup.Back).toMatchObject({
      muscleGroup: 'Back',
      musclePriority: 'Grow',
      landmarks: { mv: 6, mev: 8, mav: 8, mrv: 20 },
      scheduledDirectSets: 11,
      completedDirectSets: 0,
      scheduledVolumeZone: 'MAV_to_MRV',
      completedVolumeZone: 'BelowMV',
    });

    // Hamstrings: 5 scheduled -> MAV_to_MRV (MAV=4, MRV=8)
    expect(report.byMuscleGroup.Hamstrings).toMatchObject({
      muscleGroup: 'Hamstrings',
      musclePriority: 'Grow',
      landmarks: { mv: 2, mev: 4, mav: 4, mrv: 8 },
      scheduledDirectSets: 5,
      completedDirectSets: 0,
      scheduledVolumeZone: 'MAV_to_MRV',
    });

    // Calves: 4 scheduled -> MV_to_MEV (MV=4, MEV=6)
    expect(report.byMuscleGroup.Calves).toMatchObject({
      muscleGroup: 'Calves',
      musclePriority: 'Maintain',
      landmarks: { mv: 4, mev: 6, mav: 6, mrv: 16 },
      scheduledDirectSets: 4,
      completedDirectSets: 0,
      scheduledVolumeZone: 'MV_to_MEV',
    });

    // Secondary Muscle Groups of Incline DB Press (Front Delts, Triceps), Squat (Glutes), and Lat Pulldown (Biceps, Rear Delts)
    // MUST receive 0 direct sets!
    expect(report.byMuscleGroup['Front Delts'].scheduledDirectSets).toBe(0);
    expect(report.byMuscleGroup['Front Delts'].completedDirectSets).toBe(0);
    expect(report.byMuscleGroup.Triceps.scheduledDirectSets).toBe(0);
    expect(report.byMuscleGroup.Triceps.completedDirectSets).toBe(0);
    expect(report.byMuscleGroup.Glutes.scheduledDirectSets).toBe(0);
    expect(report.byMuscleGroup.Glutes.completedDirectSets).toBe(0);
    expect(report.byMuscleGroup.Biceps.scheduledDirectSets).toBe(0);
    expect(report.byMuscleGroup.Biceps.completedDirectSets).toBe(0);
    expect(report.byMuscleGroup['Rear Delts'].scheduledDirectSets).toBe(0);
  });

  it('calculates Estimated 1RM (e1RM) using the Epley formula, tracks week-over-week Exercise strength/rep progression & e1RM delta, and returns Exercise historical performance across Mesocycles', () => {
    // Concrete worked examples for Epley formula: load * (1 + reps / 30)
    // 225 lbs x 8 reps -> 225 * (1 + 8/30) = 225 * 38 / 30 = 285 lbs
    expect(calculateEstimated1RM(225, 8)).toBe(285);
    // 215 lbs x 8 reps -> 215 * 38 / 30 = 272.33 lbs
    expect(calculateEstimated1RM(215, 8)).toBe(272.33);
    // 220 lbs x 8 reps -> 220 * 38 / 30 = 278.67 lbs
    expect(calculateEstimated1RM(220, 8)).toBe(278.67);
    // 130 lbs x 12 reps -> 130 * (1 + 12/30) = 130 * 1.4 = 182 lbs
    expect(calculateEstimated1RM(130, 12)).toBe(182);
    expect(calculateEstimated1RM(0, 10)).toBe(0);

    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize',
      Hamstrings: 'Grow',
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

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
              id: 'pr-s1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
            {
              id: 'pr-s2',
              orderIndex: 2,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower Body B',
          slots: [
            {
              id: 'pr-s3',
              orderIndex: 1,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-08-05T08:00:00.000Z',
    });

    // Week 1 Squat: 215 lbs x 8 reps (e1RM = 272.33)
    for (const sr of meso.microcycles[0].workouts[0].exerciseSlots[0].setRows) {
      meso = logSetRow(
        meso,
        sr.id,
        { loggedLoad: 215, loggedReps: 8, completed: true },
        '2026-08-05T08:10:00.000Z'
      );
    }
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: meso.microcycles[0].workouts[0].id,
      exerciseSlotId: meso.microcycles[0].workouts[0].exerciseSlots[0].id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
      now: '2026-08-05T08:12:00.000Z',
    });

    // Week 2 Squat: 220 lbs x 8 reps (e1RM = 278.67)
    for (const sr of meso.microcycles[1].workouts[0].exerciseSlots[0].setRows) {
      meso = logSetRow(
        meso,
        sr.id,
        { loggedLoad: 220, loggedReps: 8, completed: true },
        '2026-08-12T08:10:00.000Z'
      );
    }
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: meso.microcycles[1].workouts[0].id,
      exerciseSlotId: meso.microcycles[1].workouts[0].exerciseSlots[0].id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
      now: '2026-08-12T08:12:00.000Z',
    });

    // Week 3 Squat: 225 lbs x 8 reps (e1RM = 285)
    for (const sr of meso.microcycles[2].workouts[0].exerciseSlots[0].setRows) {
      meso = logSetRow(
        meso,
        sr.id,
        { loggedLoad: 225, loggedReps: 8, completed: true },
        '2026-08-19T08:10:00.000Z'
      );
    }

    const progression = calculateExerciseProgressionAnalytics(
      meso,
      SEEDED_EXERCISES
    );
    const squatProgression = progression.find(
      (item) => item.exerciseId === squat.id
    );
    expect(squatProgression).toBeDefined();
    expect(squatProgression?.exerciseName).toBe('High Bar Back Squat');
    expect(squatProgression?.primaryMuscleGroup).toBe('Quads');
    expect(
      squatProgression?.weeks.map((w) => ({
        weekNumber: w.weekNumber,
        workingLoad: w.workingLoad,
        workingReps: w.workingReps,
        targetRir: w.targetRir,
        estimated1RM: w.estimated1RM,
        completedSetCount: w.completedSetCount,
      }))
    ).toEqual([
      {
        weekNumber: 1,
        workingLoad: 215,
        workingReps: 8,
        targetRir: 3,
        estimated1RM: 272.33,
        completedSetCount: 3,
      },
      {
        weekNumber: 2,
        workingLoad: 220,
        workingReps: 8,
        targetRir: 2,
        estimated1RM: 278.67,
        completedSetCount: 3,
      },
      {
        weekNumber: 3,
        workingLoad: 225,
        workingReps: 8,
        targetRir: 1,
        estimated1RM: 285,
        completedSetCount: 3,
      },
      {
        weekNumber: 4,
        workingLoad: null,
        workingReps: null,
        targetRir: 4,
        estimated1RM: null,
        completedSetCount: 0,
      },
    ]);
    // e1RM delta from Week 1 (272.33) to Week 3 (285) = +12.67 lbs
    expect(squatProgression?.e1RMDelta).toBe(12.67);
    expect(squatProgression?.latestEstimated1RM).toBe(285);

    const history = getExerciseHistoricalPerformance([meso], squat.id);
    expect(history.exerciseId).toBe(squat.id);
    expect(history.totalCompletedSets).toBe(9); // 3 + 3 + 3 (volume holds; strength progresses via load)
    expect(history.personalBest1RM).toBe(285);
    expect(history.entries.length).toBe(3);
    expect(history.entries[2]).toMatchObject({
      mesocycleName: 'Block #2',
      weekNumber: 3,
      dayNumber: 1,
      workingLoad: 225,
      workingReps: 8,
      estimated1RM: 285,
      completedSets: 3,
    });
  });

  it('aggregates Biofeedback trends (average Soreness, Pump, Workload, and Joint Pain) per Muscle Group and Exercise across Microcycles', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize',
      Hamstrings: 'Grow',
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const hackSquat = SEEDED_EXERCISES.find((e) => e.name === 'Hack Squat')!;
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;

    let meso = createMaterializedMesocycle({
      name: 'Biofeedback Trends Block',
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
              id: 'bt-s1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
            {
              id: 'bt-s2',
              orderIndex: 2,
              muscleGroup: 'Hamstrings',
              exerciseId: legCurl.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower B',
          slots: [
            {
              id: 'bt-s3',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: hackSquat.id,
              week1SetCount: 3,
              deloadSetCount: 2,
            },
          ],
        },
      ],
      now: '2026-08-10T08:00:00.000Z',
    });

    // Week 1 Day 1: Quads Soreness = 2, Squat Biofeedback = { jointPain: 0, pump: 2, workload: 2 }
    // Hamstrings Soreness = 3, Leg Curl Biofeedback = { jointPain: 1, pump: 3, workload: 3 }
    meso = logPreExerciseSoreness(meso, {
      workoutId: meso.microcycles[0].workouts[0].id,
      muscleGroup: 'Quads',
      soreness: 2,
    });
    meso = logPreExerciseSoreness(meso, {
      workoutId: meso.microcycles[0].workouts[0].id,
      muscleGroup: 'Hamstrings',
      soreness: 3,
    });
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: meso.microcycles[0].workouts[0].id,
      exerciseSlotId: meso.microcycles[0].workouts[0].exerciseSlots[0].id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: meso.microcycles[0].workouts[0].id,
      exerciseSlotId: meso.microcycles[0].workouts[0].exerciseSlots[1].id,
      biofeedback: { jointPain: 1, pump: 3, workload: 3 },
    });

    // Week 1 Day 2: Quads Soreness = 4, Hack Squat Biofeedback = { jointPain: 2, pump: 3, workload: 4 }
    meso = logPreExerciseSoreness(meso, {
      workoutId: meso.microcycles[0].workouts[1].id,
      muscleGroup: 'Quads',
      soreness: 4,
    });
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: meso.microcycles[0].workouts[1].id,
      exerciseSlotId: meso.microcycles[0].workouts[1].exerciseSlots[0].id,
      biofeedback: { jointPain: 2, pump: 3, workload: 4 },
    });

    const trends = calculateBiofeedbackTrends(meso, SEEDED_EXERCISES);

    // Quads averages: Soreness = (2 + 4) / 2 = 3.0, Pump = (2 + 3) / 2 = 2.5, Workload = (2 + 4) / 2 = 3.0, JointPain = (0 + 2) / 2 = 1.0
    expect(trends.byMuscleGroup.Quads).toMatchObject({
      muscleGroup: 'Quads',
      musclePriority: 'Emphasize',
      sorenessSampleCount: 2,
      exerciseSampleCount: 2,
      averageSoreness: 3,
      averagePump: 2.5,
      averageWorkload: 3,
      averageJointPain: 1,
    });

    // Hamstrings averages: Soreness = 3, Pump = 3, Workload = 3, JointPain = 1
    expect(trends.byMuscleGroup.Hamstrings).toMatchObject({
      muscleGroup: 'Hamstrings',
      musclePriority: 'Grow',
      sorenessSampleCount: 1,
      exerciseSampleCount: 1,
      averageSoreness: 3,
      averagePump: 3,
      averageWorkload: 3,
      averageJointPain: 1,
    });

    // Unlogged muscle (e.g. Chest) has null averages and 0 samples
    expect(trends.byMuscleGroup.Chest).toMatchObject({
      muscleGroup: 'Chest',
      sorenessSampleCount: 0,
      exerciseSampleCount: 0,
      averageSoreness: null,
      averagePump: null,
      averageWorkload: null,
      averageJointPain: null,
    });

    // No unrequested per-exercise array on the biofeedback trends report
    expect('byExercise' in (trends as unknown as Record<string, unknown>)).toBe(
      false
    );
  });

  it('rolls over or clones a Mesocycle into a new training block that carries forward learned working weights and reps from the most recent non-deload working sets into Week 1 Prescriptions while resetting Week 1 set volume to Volume Landmarks and ignoring Deload reductions', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Quads: 'Emphasize', // MEV band top 6 -> seed 6
      Hamstrings: 'Grow', // MEV band top 4 -> seed 3
      Calves: 'Maintain', // MV band top 4 -> seed 3
    });

    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;
    const hackSquat = SEEDED_EXERCISES.find((e) => e.name === 'Hack Squat')!;
    const legCurl = SEEDED_EXERCISES.find((e) => e.name === 'Seated Leg Curl')!;
    const calfRaise = SEEDED_EXERCISES.find(
      (e) => e.name === 'Standing Calf Raise'
    )!;

    let block2 = createMaterializedMesocycle({
      name: 'Upper / Lower Block #2',
      workoutsPerWeek: 2,
      microcycleCount: 4, // W1..W3 accumulation, W4 Deload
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
              id: 'ro-s1',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 4,
              deloadSetCount: 2,
            },
            {
              id: 'ro-s2',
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
              id: 'ro-s3',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: hackSquat.id,
              week1SetCount: 4,
              deloadSetCount: 2,
            },
            {
              id: 'ro-s4',
              orderIndex: 2,
              muscleGroup: 'Calves',
              exerciseId: calfRaise.id,
              week1SetCount: 6,
              deloadSetCount: 3,
            },
          ],
        },
      ],
      now: '2026-08-01T08:00:00.000Z',
    });

    // Week 1 Squat: 215 x 8; Week 3 (final non-deload accumulation week) Squat: 225 x 8 across 6 ramped sets
    // Week 3 Seated Leg Curl: 130 x 12
    // Week 3 Hack Squat: 315 x 10
    for (const sr of block2.microcycles[0].workouts[0].exerciseSlots[0]
      .setRows) {
      block2 = logSetRow(block2, sr.id, {
        loggedLoad: 215,
        loggedReps: 8,
        completed: true,
      });
    }

    // Add 2 autoregulated sets to Week 3 Squat (total 6 sets in Week 3) and log 225 x 8
    const w3d1SquatSlotId =
      block2.microcycles[2].workouts[0].exerciseSlots[0].id;
    block2 = addSetRowToSlot(block2, w3d1SquatSlotId);
    block2 = addSetRowToSlot(block2, w3d1SquatSlotId);
    for (const sr of block2.microcycles[2].workouts[0].exerciseSlots[0]
      .setRows) {
      block2 = logSetRow(block2, sr.id, {
        loggedLoad: 225,
        loggedReps: 8,
        completed: true,
      });
    }
    for (const sr of block2.microcycles[2].workouts[0].exerciseSlots[1]
      .setRows) {
      block2 = logSetRow(block2, sr.id, {
        loggedLoad: 130,
        loggedReps: 12,
        completed: true,
      });
    }
    for (const sr of block2.microcycles[2].workouts[1].exerciseSlots[0]
      .setRows) {
      block2 = logSetRow(block2, sr.id, {
        loggedLoad: 315,
        loggedReps: 10,
        completed: true,
      });
    }

    // Week 4 (Deload!): lifter logs lighter deload sets (Squat 155 x 8, Leg Curl 90 x 12)
    // Rollover MUST ignore Deload Week 4 and carry forward Week 3's 225 x 8 and 130 x 12!
    for (const sr of block2.microcycles[3].workouts[0].exerciseSlots[0]
      .setRows) {
      block2 = logSetRow(block2, sr.id, {
        loggedLoad: 155,
        loggedReps: 8,
        completed: true,
      });
    }
    for (const sr of block2.microcycles[3].workouts[0].exerciseSlots[1]
      .setRows) {
      block2 = logSetRow(block2, sr.id, {
        loggedLoad: 90,
        loggedReps: 12,
        completed: true,
      });
    }

    // Also verify uncompleted pre-filled SetRows in Week 3 Calves are NOT treated as completed working sets
    const w3d2CalfRow1 =
      block2.microcycles[2].workouts[1].exerciseSlots[1].setRows[0];
    block2 = updateSetRow(block2, w3d2CalfRow1.id, {
      loggedLoad: 999,
      loggedReps: 99,
      completed: false,
    });

    const rolloverResult = rolloverMesocycle(block2, {
      name: 'Upper / Lower Block #3',
      now: '2026-09-01T08:00:00.000Z',
    });

    // Source mesocycle is marked Completed
    expect(rolloverResult.completedSourceMesocycle.status).toBe('Completed');
    expect(rolloverResult.completedSourceMesocycle.updatedAt).toBe(
      '2026-09-01T08:00:00.000Z'
    );

    const block3 = rolloverResult.nextMesocycle;
    expect(block3.name).toBe('Upper / Lower Block #3');
    expect(block3.status).toBe('Active');
    expect(block3.startMethod).toBe('ClonePreviousMesocycle');
    expect(block3.sourceMesocycleId).toBe(block2.id);
    expect(block3.workoutsPerWeek).toBe(2);
    expect(block3.microcycleCount).toBe(4);

    // Week 1 set counts in Block #3 reset to the landmark seeds (Quads Emphasize seeds at 6
    // split 3 + 3 across Day 1 Squat and Day 2 Hack Squat, NOT Week 3's ramped 6 sets on Squat!)
    const b3W1D1SquatSlot = block3.microcycles[0].workouts[0].exerciseSlots[0];
    const b3W1D1CurlSlot = block3.microcycles[0].workouts[0].exerciseSlots[1];
    const b3W1D2HackSlot = block3.microcycles[0].workouts[1].exerciseSlots[0];
    const b3W1D2CalfSlot = block3.microcycles[0].workouts[1].exerciseSlots[1];

    expect(b3W1D1SquatSlot.exerciseId).toBe(squat.id);
    expect(b3W1D1SquatSlot.setRows.length).toBe(3);
    expect(b3W1D1SquatSlot.setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: 225, // Carried forward from Week 3 non-deload (ignored Week 4 deload 155 lbs!)
      targetReps: 8,
    });

    expect(b3W1D1CurlSlot.exerciseId).toBe(legCurl.id);
    expect(b3W1D1CurlSlot.setRows.length).toBe(3);
    expect(b3W1D1CurlSlot.setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: 130, // Carried forward from Week 3 non-deload (ignored Week 4 deload 90 lbs!)
      targetReps: 12,
    });

    expect(b3W1D2HackSlot.exerciseId).toBe(hackSquat.id);
    expect(b3W1D2HackSlot.setRows.length).toBe(3);
    expect(b3W1D2HackSlot.setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: 315,
      targetReps: 10,
    });

    // Calves had no completed working sets in Block #2 (only an uncompleted row), so it stays unseeded in Week 1 of Block #3
    expect(b3W1D2CalfSlot.exerciseId).toBe(calfRaise.id);
    expect(b3W1D2CalfSlot.setRows.length).toBe(3);
    expect(b3W1D2CalfSlot.setRows[0].prescription).toEqual({
      targetRir: 3,
      targetLoad: null,
      targetReps: null,
    });

    // Also verify cloneMesocycleWithRollover returns the new Mesocycle directly
    const cloned = cloneMesocycleWithRollover(block2, {
      name: 'Cloned Block #3',
    });
    expect(cloned.startMethod).toBe('ClonePreviousMesocycle');
    expect(cloned.sourceMesocycleId).toBe(block2.id);
    expect(
      cloned.microcycles[0].workouts[0].exerciseSlots[0].setRows[0].prescription
    ).toEqual({
      targetRir: 3,
      targetLoad: 225,
      targetReps: 8,
    });
  });
});

describe('Seam 1: Slice 6 (JEF-15) — User-Removable Exercise Slots in Mesocycle Draft Building', () => {
  it('removes an Exercise Slot from a draft Workout and leaves it out, compacting remaining slot order so the materialized plan drops that muscle work entirely (e.g. forearm work) while untouched days keep their volume', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize', // seed 6
      Quads: 'Emphasize', // seed 6
      'Side Delts': 'Emphasize', // seed 9
      Back: 'Grow', // seed 9
      Hamstrings: 'Grow', // seed 3
    });

    const draftSchedule = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });
    const filledDraft = autoFillExerciseSlots(draftSchedule, {
      exercises: SEEDED_EXERCISES,
    });

    // Upper Body A (Day 1) holds the upper-body Muscle Groups in generation
    // order, with Grow Back spread 2 + 1 across the two Upper days and every
    // slot carrying exactly 3 sets
    const upperBodyA = filledDraft.find((d) => d.label === 'Upper Body A')!;
    expect(upperBodyA.slots.map((s) => s.muscleGroup)).toEqual([
      'Chest',
      'Back',
      'Back',
      'Side Delts',
      'Rear Delts',
      'Biceps',
      'Triceps',
      'Forearms',
    ]);
    for (const slot of upperBodyA.slots) {
      expect(slot.week1SetCount).toBe(3);
      expect(slot.deloadSetCount).toBe(2);
    }

    // Rear Delt work lives in a single Day 1 slot under the new frequency rules
    const rearDeltSlotIdDay1 = upperBodyA.slots.find(
      (s) => s.muscleGroup === 'Rear Delts'
    )!.id;
    const forearmSlotId = upperBodyA.slots.find(
      (s) => s.muscleGroup === 'Forearms'
    )!.id;

    // Removing a slot that does not exist is a no-op returning the same draft
    const missingSlotNoOp = removeExerciseSlotFromDraftWorkout(filledDraft, {
      dayNumber: 1,
      slotId: 'does-not-exist',
    });
    expect(missingSlotNoOp).toBe(filledDraft);

    // The user removes rear delt work from the block: the slots after it compact to contiguous orderIndex
    const draftAfterRearDeltRemoval = removeExerciseSlotFromDraftWorkout(
      filledDraft,
      { dayNumber: 1, slotId: rearDeltSlotIdDay1 }
    );
    expect(draftAfterRearDeltRemoval).not.toBe(filledDraft);

    const upperAAfterRearDelt = draftAfterRearDeltRemoval.find(
      (d) => d.label === 'Upper Body A'
    )!;
    expect(upperAAfterRearDelt.slots.map((s) => s.muscleGroup)).toEqual([
      'Chest',
      'Back',
      'Back',
      'Side Delts',
      'Biceps',
      'Triceps',
      'Forearms',
    ]);
    expect(upperAAfterRearDelt.slots.map((s) => s.orderIndex)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);

    // The removal is pure: the original draft still holds all 8 slots
    expect(upperBodyA.slots.length).toBe(8);

    // The user then drops forearm work entirely
    const draftAfterForearmRemoval = removeExerciseSlotFromDraftWorkout(
      draftAfterRearDeltRemoval,
      { dayNumber: 1, slotId: forearmSlotId }
    );

    const upperAAfterForearm = draftAfterForearmRemoval.find(
      (d) => d.label === 'Upper Body A'
    )!;
    expect(upperAAfterForearm.slots.map((s) => s.muscleGroup)).toEqual([
      'Chest',
      'Back',
      'Back',
      'Side Delts',
      'Biceps',
      'Triceps',
    ]);
    expect(upperAAfterForearm.slots.map((s) => s.orderIndex)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);

    const draftAfterAllRemovals = draftAfterForearmRemoval;

    const upperBAfterRemovals = draftAfterAllRemovals.find(
      (d) => d.label === 'Upper Body B'
    )!;
    expect(upperBAfterRemovals.slots.map((s) => s.muscleGroup)).toEqual([
      'Chest',
      'Back',
      'Front Delts',
      'Side Delts',
      'Biceps',
      'Biceps',
      'Traps',
    ]);
    expect(upperBAfterRemovals.slots.map((s) => s.orderIndex)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);

    // Untouched days keep their slots and the very same workout objects
    expect(draftAfterAllRemovals.find((d) => d.dayNumber === 2)).toBe(
      filledDraft.find((d) => d.dayNumber === 2)
    );
    expect(
      draftAfterAllRemovals
        .find((d) => d.dayNumber === 2)!
        .slots.map((s) => s.muscleGroup)
    ).toEqual(['Quads', 'Hamstrings', 'Glutes', 'Side Delts']);
    expect(
      draftAfterAllRemovals
        .find((d) => d.dayNumber === 4)!
        .slots.map((s) => s.muscleGroup)
    ).toEqual(['Quads', 'Glutes', 'Calves', 'Abs']);

    // Materialize the curated draft: user-removed slots never reach the plan in any week
    const mesocycle = createMaterializedMesocycle({
      name: 'Upper / Lower Block #3',
      workoutsPerWeek: 4,
      microcycleCount: 5,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: draftAfterAllRemovals,
      now: '2026-10-01T08:00:00.000Z',
    });

    for (const microcycle of mesocycle.microcycles) {
      for (const workout of microcycle.workouts) {
        expect(
          workout.exerciseSlots.some(
            (s) =>
              s.muscleGroup === 'Rear Delts' || s.muscleGroup === 'Forearms'
          )
        ).toBe(false);
      }

      const day1 = microcycle.workouts.find((w) => w.dayNumber === 1)!;
      expect(day1.exerciseSlots.map((s) => s.muscleGroup)).toEqual([
        'Chest',
        'Back',
        'Back',
        'Side Delts',
        'Biceps',
        'Triceps',
      ]);
      expect(day1.exerciseSlots.map((s) => s.orderIndex)).toEqual([
        1, 2, 3, 4, 5, 6,
      ]);

      const day3 = microcycle.workouts.find((w) => w.dayNumber === 3)!;
      expect(day3.exerciseSlots.map((s) => s.muscleGroup)).toEqual([
        'Chest',
        'Back',
        'Front Delts',
        'Side Delts',
        'Biceps',
        'Biceps',
        'Traps',
      ]);
      expect(day3.exerciseSlots.map((s) => s.orderIndex)).toEqual([
        1, 2, 3, 4, 5, 6, 7,
      ]);
    }

    // Week 1 direct sets: Rear Delts and Forearms dropped to 0 while every kept muscle holds its landmark-seeded volume
    const week1DirectSets = calculateWeeklyDirectSets(
      mesocycle.microcycles[0],
      SEEDED_EXERCISES
    );
    expect(week1DirectSets).toEqual({
      Chest: 6,
      Back: 9,
      Quads: 6,
      Hamstrings: 3,
      Glutes: 6,
      Calves: 3,
      'Front Delts': 3,
      'Side Delts': 9,
      'Rear Delts': 0,
      Biceps: 9,
      Triceps: 3,
      Traps: 3,
      Forearms: 0,
      Abs: 3,
    });
  });

  it('removes the Exercise from a draft Exercise Slot and replaces it with a different Exercise, realigning the slot to the replacement Exercise’s Primary Muscle Group while keeping its position and planned set counts', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const draftSchedule = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });
    const filledDraft = autoFillExerciseSlots(draftSchedule, {
      exercises: SEEDED_EXERCISES,
    });

    const upperBodyA = filledDraft.find((d) => d.label === 'Upper Body A')!;
    const forearmSlot = upperBodyA.slots.find(
      (s) => s.muscleGroup === 'Forearms'
    )!;
    const barbellWristCurl = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Wrist Curl'
    )!;
    const cableReverseCurl = SEEDED_EXERCISES.find(
      (e) => e.name === 'Cable Reverse Curl'
    )!;
    const cableCrunch = SEEDED_EXERCISES.find(
      (e) => e.name === 'Kneeling Cable Crunch'
    )!;

    // autoFillExerciseSlots assigned the first Forearms candidate to the slot
    expect(forearmSlot.exerciseId).toBe(barbellWristCurl.id);
    expect(forearmSlot.week1SetCount).toBe(3);
    expect(forearmSlot.deloadSetCount).toBe(2);

    // Replacing with the Exercise already in the slot is a no-op returning the same draft
    const sameExerciseNoOp = replaceExerciseInDraftSlot(filledDraft, {
      dayNumber: 1,
      slotId: forearmSlot.id,
      newExerciseId: barbellWristCurl.id,
      exercises: SEEDED_EXERCISES,
    });
    expect(sameExerciseNoOp).toBe(filledDraft);

    // The user swaps the auto-filled Barbell Wrist Curl for Cable Reverse Curl: same Muscle Group, different Exercise, same slot identity and set plan
    const draftWithCableCurl = replaceExerciseInDraftSlot(filledDraft, {
      dayNumber: 1,
      slotId: forearmSlot.id,
      newExerciseId: cableReverseCurl.id,
      exercises: SEEDED_EXERCISES,
    });

    const slotAfterCableCurl = draftWithCableCurl
      .find((d) => d.label === 'Upper Body A')!
      .slots.find((s) => s.id === forearmSlot.id)!;
    expect(slotAfterCableCurl.exerciseId).toBe(cableReverseCurl.id);
    expect(slotAfterCableCurl.muscleGroup).toBe('Forearms');
    expect(slotAfterCableCurl.orderIndex).toBe(forearmSlot.orderIndex);
    expect(slotAfterCableCurl.week1SetCount).toBe(forearmSlot.week1SetCount);
    expect(slotAfterCableCurl.deloadSetCount).toBe(forearmSlot.deloadSetCount);
    expect(
      draftWithCableCurl.find((d) => d.label === 'Upper Body A')!.slots.length
    ).toBe(upperBodyA.slots.length);

    // Untouched days share the very same workout objects
    expect(draftWithCableCurl.find((d) => d.dayNumber === 2)).toBe(
      filledDraft.find((d) => d.dayNumber === 2)
    );

    // The user then trades forearm work for ab work: the slot realigns to the replacement’s Primary Muscle Group
    const draftWithCrunch = replaceExerciseInDraftSlot(draftWithCableCurl, {
      dayNumber: 1,
      slotId: forearmSlot.id,
      newExerciseId: cableCrunch.id,
      exercises: SEEDED_EXERCISES,
    });

    const slotAfterCrunch = draftWithCrunch
      .find((d) => d.label === 'Upper Body A')!
      .slots.find((s) => s.id === forearmSlot.id)!;
    expect(slotAfterCrunch.exerciseId).toBe(cableCrunch.id);
    expect(slotAfterCrunch.muscleGroup).toBe('Abs');
    expect(slotAfterCrunch.orderIndex).toBe(forearmSlot.orderIndex);
    expect(slotAfterCrunch.week1SetCount).toBe(3);
    expect(slotAfterCrunch.deloadSetCount).toBe(2);

    // Materialize the replaced draft: the slot keeps its tail position but now trains Abs
    const mesocycle = createMaterializedMesocycle({
      name: 'Upper / Lower Block #4',
      workoutsPerWeek: 4,
      microcycleCount: 5,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: draftWithCrunch,
      now: '2026-10-15T08:00:00.000Z',
    });

    const week1Day1 = mesocycle.microcycles[0].workouts.find(
      (w) => w.dayNumber === 1
    )!;
    expect(week1Day1.exerciseSlots.map((s) => s.muscleGroup)).toEqual([
      'Chest',
      'Back',
      'Back',
      'Side Delts',
      'Rear Delts',
      'Biceps',
      'Triceps',
      'Abs',
    ]);
    expect(week1Day1.exerciseSlots[7]).toMatchObject({
      orderIndex: 8,
      muscleGroup: 'Abs',
      exerciseId: cableCrunch.id,
    });
    expect(week1Day1.exerciseSlots[7].setRows.length).toBe(3);

    // The slot's 3 weekly sets now count as direct Ab sets instead of Forearm
    // sets (joining the generator's own Abs slot on the Lower day), while
    // kept slots hold their volume
    const week1DirectSets = calculateWeeklyDirectSets(
      mesocycle.microcycles[0],
      SEEDED_EXERCISES
    );
    expect(week1DirectSets.Forearms).toBe(0);
    expect(week1DirectSets.Abs).toBe(6);
    expect(week1DirectSets['Rear Delts']).toBe(3);
    expect(week1DirectSets.Biceps).toBe(9);
    expect(week1DirectSets.Chest).toBe(6);
  });

  it('appends a chosen Exercise as a new slot at the end of the day with the inferred Muscle Group and standard set defaults, round-trips remove-then-re-add, and leaves a zero-slot Workout valid', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const draftSchedule = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });
    const filledDraft = autoFillExerciseSlots(draftSchedule, {
      exercises: SEEDED_EXERCISES,
    });

    const cableCrunch = SEEDED_EXERCISES.find(
      (e) => e.name === 'Kneeling Cable Crunch'
    )!;
    // The standard per-Exercise Week-1 set count: every added slot prefills
    // at exactly three sets regardless of muscle or priority, with a
    // Deload count from the same rounding rule the generator uses.
    const expectedWeek1 = WEEK1_SETS_PER_EXERCISE;
    const expectedDeload = calculateDeloadSetCount(expectedWeek1);

    // Append lands at the end with the next orderIndex, leaving existing order untouched
    const dayOneBefore = filledDraft.find((d) => d.dayNumber === 1)!;
    const appended = appendExerciseSlotToDraftWorkout(filledDraft, {
      dayNumber: 1,
      exerciseId: cableCrunch.id,
      exercises: SEEDED_EXERCISES,
    });
    expect(appended).not.toBe(filledDraft);
    const dayOneAfter = appended.find((d) => d.dayNumber === 1)!;
    expect(dayOneAfter.slots.length).toBe(dayOneBefore.slots.length + 1);
    const addedSlot = dayOneAfter.slots[dayOneAfter.slots.length - 1]!;
    expect(addedSlot.orderIndex).toBe(dayOneBefore.slots.length + 1);
    expect(addedSlot.exerciseId).toBe(cableCrunch.id);
    expect(addedSlot.muscleGroup).toBe(cableCrunch.primaryMuscleGroup);
    expect(addedSlot.week1SetCount).toBe(expectedWeek1);
    expect(addedSlot.deloadSetCount).toBe(expectedDeload);
    // Untouched days keep their object identity
    expect(appended.find((d) => d.dayNumber === 2)).toBe(
      filledDraft.find((d) => d.dayNumber === 2)
    );

    // Remove-then-re-add round-trips back to an equivalent tail slot
    const afterRemove = removeExerciseSlotFromDraftWorkout(appended, {
      dayNumber: 1,
      slotId: addedSlot.id,
    });
    expect(afterRemove.find((d) => d.dayNumber === 1)!.slots.length).toBe(
      dayOneBefore.slots.length
    );
    const reAdded = appendExerciseSlotToDraftWorkout(afterRemove, {
      dayNumber: 1,
      exerciseId: cableCrunch.id,
      exercises: SEEDED_EXERCISES,
    });
    const reAddedTail = reAdded.find((d) => d.dayNumber === 1)!.slots;
    const reAddedSlot = reAddedTail[reAddedTail.length - 1]!;
    expect(reAddedSlot.exerciseId).toBe(cableCrunch.id);
    expect(reAddedSlot.muscleGroup).toBe(cableCrunch.primaryMuscleGroup);
    expect(reAddedSlot.week1SetCount).toBe(expectedWeek1);
    expect(reAddedSlot.deloadSetCount).toBe(expectedDeload);

    // Emptying every slot on a day stays valid and saves fine
    let emptied = appended;
    for (const slot of [...dayOneAfter.slots]) {
      emptied = removeExerciseSlotFromDraftWorkout(emptied, {
        dayNumber: 1,
        slotId: slot.id,
      });
    }
    expect(emptied.find((d) => d.dayNumber === 1)!.slots).toEqual([]);
    const mesocycle = createMaterializedMesocycle({
      name: 'Upper / Lower Block #5',
      workoutsPerWeek: 4,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: emptied,
      now: '2026-10-20T08:00:00.000Z',
    });
    expect(
      mesocycle.microcycles[0]!.workouts.find((w) => w.dayNumber === 1)!
        .exerciseSlots
    ).toEqual([]);

    // Added slots persist through Save with week-1 and deload set counts
    const saved = createMaterializedMesocycle({
      name: 'Upper / Lower Block #6',
      workoutsPerWeek: 4,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: appended,
      now: '2026-10-20T08:00:00.000Z',
    });
    const week1Day1 = saved.microcycles[0]!.workouts.find(
      (w) => w.dayNumber === 1
    )!;
    const savedTail =
      week1Day1.exerciseSlots[week1Day1.exerciseSlots.length - 1]!;
    expect(savedTail.exerciseId).toBe(cableCrunch.id);
    expect(savedTail.muscleGroup).toBe(cableCrunch.primaryMuscleGroup);
    expect(savedTail.setRows.length).toBe(expectedWeek1);
    const deloadDay1 = saved.microcycles[
      saved.microcycles.length - 1
    ]!.workouts.find((w) => w.dayNumber === 1)!;
    const deloadTail =
      deloadDay1.exerciseSlots[deloadDay1.exerciseSlots.length - 1]!;
    expect(deloadTail.setRows.length).toBe(expectedDeload);
  });

  it('carries added slots through Save into Today and through Clone Previous into the next block', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const draftSchedule = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });
    const filledDraft = autoFillExerciseSlots(draftSchedule, {
      exercises: SEEDED_EXERCISES,
    });

    // The added slot prefills at the standard per-Exercise Week-1 count —
    // three sets with a rounded-half Deload — whatever the muscle or
    // priority, so a user addition is predictable and easy to adjust.
    const addition = SEEDED_EXERCISES.find(
      (e) => e.name === 'Incline Dumbbell Bench Press'
    )!;
    const dayOneBefore = filledDraft.find((d) => d.dayNumber === 1)!;
    const appended = appendExerciseSlotToDraftWorkout(filledDraft, {
      dayNumber: 1,
      exerciseId: addition.id,
      exercises: SEEDED_EXERCISES,
    });

    // Save: the added slot lands at the end of day 1 with week-1 set rows —
    // the same materialized aggregate Today renders, so what was planned is
    // what is trained.
    const saved = createMaterializedMesocycle({
      name: 'Upper / Lower Block #6',
      workoutsPerWeek: 4,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: appended,
      now: '2026-10-20T08:00:00.000Z',
    });
    const savedDay1 = saved.microcycles[0]!.workouts.find(
      (w) => w.dayNumber === 1
    )!;
    expect(savedDay1.exerciseSlots.length).toBe(dayOneBefore.slots.length + 1);
    const savedTail =
      savedDay1.exerciseSlots[savedDay1.exerciseSlots.length - 1]!;
    expect(savedTail.exerciseId).toBe(addition.id);
    expect(savedTail.muscleGroup).toBe(addition.primaryMuscleGroup);
    expect(savedTail.orderIndex).toBe(dayOneBefore.slots.length + 1);
    expect(savedTail.setRows.length).toBe(3); // standard per-Exercise Week-1 count
    const savedDeloadDay1 = saved.microcycles[
      saved.microcycles.length - 1
    ]!.workouts.find((w) => w.dayNumber === 1)!;
    const savedDeloadTail =
      savedDeloadDay1.exerciseSlots[savedDeloadDay1.exerciseSlots.length - 1]!;
    expect(savedDeloadTail.exerciseId).toBe(addition.id);
    expect(savedDeloadTail.setRows.length).toBe(2); // rounded half of three

    // Clone Previous: the extracted draft schedule keeps the added slot at
    // the end of day 1, so the custom layout survives into the next block.
    const clonedDraft = extractClonedDraftScheduleFromMesocycle(
      saved,
      priorities
    );
    const clonedDay1 = clonedDraft.find((d) => d.dayNumber === 1)!;
    expect(clonedDay1.slots.length).toBe(dayOneBefore.slots.length + 1);
    const clonedTail = clonedDay1.slots[clonedDay1.slots.length - 1]!;
    expect(clonedTail.exerciseId).toBe(addition.id);
    expect(clonedTail.muscleGroup).toBe(addition.primaryMuscleGroup);
    expect(clonedTail.orderIndex).toBe(dayOneBefore.slots.length + 1);

    // Full rollover path: the next block's week-1 day 1 still trains the
    // added Exercise at the end of the day.
    const next = cloneMesocycleWithRollover(saved, {
      name: 'Upper / Lower Block #7',
      now: '2026-11-20T08:00:00.000Z',
    });
    const nextDay1 = next.microcycles[0]!.workouts.find(
      (w) => w.dayNumber === 1
    )!;
    expect(nextDay1.exerciseSlots.map((slot) => slot.exerciseId)).toContain(
      addition.id
    );
    const nextTail = nextDay1.exerciseSlots[nextDay1.exerciseSlots.length - 1]!;
    expect(nextTail.exerciseId).toBe(addition.id);
    expect(nextTail.setRows.length).toBeGreaterThan(0);
  });

  it('reorders Exercise Slots within one draft Workout into the requested permutation with contiguous order, changing nothing but position, and stays compact through remove interplay into Save and Today', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    });

    const draftSchedule = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });
    const filledDraft = autoFillExerciseSlots(draftSchedule, {
      exercises: SEEDED_EXERCISES,
    });

    const dayOneBefore = filledDraft.find((d) => d.dayNumber === 1)!;
    expect(dayOneBefore.slots.length).toBeGreaterThan(2);
    const beforeIds = dayOneBefore.slots.map((s) => s.id);
    const beforeById = new Map(dayOneBefore.slots.map((s) => [s.id, s]));

    // Missing day and already-ordered requests are no-ops returning the same draft
    expect(
      reorderExerciseSlotsInDraftWorkout(filledDraft, {
        dayNumber: 99,
        orderedSlotIds: [...beforeIds].reverse(),
      })
    ).toBe(filledDraft);
    expect(
      reorderExerciseSlotsInDraftWorkout(filledDraft, {
        dayNumber: 1,
        orderedSlotIds: beforeIds,
      })
    ).toBe(filledDraft);

    // Invalid permutations throw rather than silently dropping work
    expect(() =>
      reorderExerciseSlotsInDraftWorkout(filledDraft, {
        dayNumber: 1,
        orderedSlotIds: beforeIds.slice(0, -1),
      })
    ).toThrow(/permutation/i);
    expect(() =>
      reorderExerciseSlotsInDraftWorkout(filledDraft, {
        dayNumber: 1,
        orderedSlotIds: [...beforeIds.slice(0, -1), beforeIds[0]!],
      })
    ).toThrow(/duplicate/i);
    expect(() =>
      reorderExerciseSlotsInDraftWorkout(filledDraft, {
        dayNumber: 1,
        orderedSlotIds: [...beforeIds.slice(1), 'does-not-exist'],
      })
    ).toThrow(/Unknown slot id/i);

    // Reverse the day: main lift last becomes first, isolation first becomes last
    const reversedIds = [...beforeIds].reverse();
    const reordered = reorderExerciseSlotsInDraftWorkout(filledDraft, {
      dayNumber: 1,
      orderedSlotIds: reversedIds,
    });
    expect(reordered).not.toBe(filledDraft);

    const dayOneAfter = reordered.find((d) => d.dayNumber === 1)!;
    expect(dayOneAfter.slots.map((s) => s.id)).toEqual(reversedIds);
    expect(dayOneAfter.slots.map((s) => s.orderIndex)).toEqual(
      reversedIds.map((_, index) => index + 1)
    );

    // Reordering changes nothing but position: identity, muscle, Exercise, and
    // planned set counts ride along untouched
    for (const slot of dayOneAfter.slots) {
      const before = beforeById.get(slot.id)!;
      expect(slot.muscleGroup).toBe(before.muscleGroup);
      expect(slot.exerciseId).toBe(before.exerciseId);
      expect(slot.week1SetCount).toBe(before.week1SetCount);
      expect(slot.deloadSetCount).toBe(before.deloadSetCount);
    }

    // Untouched days keep their object identity
    expect(reordered.find((d) => d.dayNumber === 2)).toBe(
      filledDraft.find((d) => d.dayNumber === 2)
    );

    // Removal and reorder interplay stays compact: drop the new head, then move
    // the tail to the front — indices stay contiguous 1..n
    const droppedHead = removeExerciseSlotFromDraftWorkout(reordered, {
      dayNumber: 1,
      slotId: reversedIds[0]!,
    });
    const afterDrop = droppedHead.find((d) => d.dayNumber === 1)!;
    expect(afterDrop.slots.map((s) => s.orderIndex)).toEqual(
      afterDrop.slots.map((_, index) => index + 1)
    );
    const tailFirstIds = [
      afterDrop.slots[afterDrop.slots.length - 1]!.id,
      ...afterDrop.slots.slice(0, -1).map((s) => s.id),
    ];
    const tailFirst = reorderExerciseSlotsInDraftWorkout(droppedHead, {
      dayNumber: 1,
      orderedSlotIds: tailFirstIds,
    });
    const dayOneFinal = tailFirst.find((d) => d.dayNumber === 1)!;
    expect(dayOneFinal.slots.map((s) => s.id)).toEqual(tailFirstIds);
    expect(dayOneFinal.slots.map((s) => s.orderIndex)).toEqual(
      tailFirstIds.map((_, index) => index + 1)
    );

    // The saved order appears in Today in the planned order
    const saved = createMaterializedMesocycle({
      name: 'Upper / Lower Block #8',
      workoutsPerWeek: 4,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
      draftWorkouts: tailFirst,
      now: '2026-10-25T08:00:00.000Z',
    });
    const savedDay1 = saved.microcycles[0]!.workouts.find(
      (w) => w.dayNumber === 1
    )!;
    expect(savedDay1.exerciseSlots.map((s) => s.exerciseId)).toEqual(
      dayOneFinal.slots.map((s) => s.exerciseId)
    );
    expect(savedDay1.exerciseSlots.map((s) => s.orderIndex)).toEqual(
      dayOneFinal.slots.map((_, index) => index + 1)
    );
    const today = getTodayWorkoutContext(saved, SEEDED_EXERCISES);
    // Today renders Week 1 Day 1 first (nothing completed yet)
    expect(today?.workout.dayNumber).toBe(1);
    expect(today?.slots.map((s) => s.slot.exerciseId)).toEqual(
      dayOneFinal.slots.map((s) => s.exerciseId)
    );
  });
});

describe('Seam 1: JEF-42 — RP-2024 Generation Laws: Seeds, Frequency, Deload, and Trajectory', () => {
  it('seeds Week 1 at the closest multiple of three to the verified band tops, so targets are multiples of three, Exercise counts are whole, and no muscle vanishes at Maintain', () => {
    // The verified seed table: week-1 weekly sets per priority level
    // (Maintain / Grow = Emphasize; each Exercise carries three sets, so
    // Exercises = sets / 3).
    const expectedSeeds: Readonly<
      Record<MuscleGroup, readonly [number, number]>
    > = {
      Chest: [3, 6],
      Back: [6, 9],
      Quads: [3, 6],
      Hamstrings: [3, 3],
      Glutes: [6, 9],
      Calves: [3, 6],
      'Front Delts': [3, 3],
      'Side Delts': [6, 9],
      'Rear Delts': [3, 3],
      Biceps: [9, 9],
      Triceps: [3, 6],
      Traps: [3, 3],
      Forearms: [3, 9],
      Abs: [3, 3],
    };

    for (const muscle of MUSCLE_GROUPS) {
      const [maintainSeed, growSeed] = expectedSeeds[muscle]!;

      expect(getWeek1TargetDirectSets(muscle, 'Maintain')).toBe(maintainSeed);
      expect(getWeek1TargetDirectSets(muscle, 'Grow')).toBe(growSeed);
      expect(getWeek1TargetDirectSets(muscle, 'Emphasize')).toBe(growSeed);

      // Targets are multiples of three and Exercise counts are whole
      for (const priority of ['Maintain', 'Grow', 'Emphasize'] as const) {
        const target = getWeek1TargetDirectSets(muscle, priority);
        expect(target % WEEK1_SETS_PER_EXERCISE).toBe(0);
        expect(Number.isInteger(getWeek1ExerciseCount(target))).toBe(true);
      }

      // No muscle vanishes: Maintain always seeds direct work
      expect(
        getWeek1TargetDirectSets(muscle, 'Maintain')
      ).toBeGreaterThanOrEqual(WEEK1_SETS_PER_EXERCISE);
    }

    // Where Maintain and Grow coincide, that is deliberate: those
    // published MV and MEV bands genuinely overlap for muscles fed
    // heavily by indirect work. Differentiation is ramp-only.
    expect(getWeek1TargetDirectSets('Hamstrings', 'Maintain')).toBe(
      getWeek1TargetDirectSets('Hamstrings', 'Grow')
    );
    expect(getWeek1TargetDirectSets('Biceps', 'Grow')).toBe(
      getWeek1TargetDirectSets('Biceps', 'Emphasize')
    );
  });

  it('generates every suggested Exercise at exactly three sets with a rounded-half Deload count and honors every weekly seed', () => {
    const priorities = getDefaultMusclePriorities('Emphasize');
    const draft = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: priorities,
    });

    for (const day of draft) {
      expect(day.slots.length).toBeGreaterThan(0);
      for (const slot of day.slots) {
        expect(slot.week1SetCount).toBe(WEEK1_SETS_PER_EXERCISE);
        expect(slot.deloadSetCount).toBe(2);
      }
    }

    // The deload rule is a real rounded half: 3 -> 2, 5 -> 3, 4 -> 2, 2 -> 1
    expect(calculateDeloadSetCount(3)).toBe(2);
    expect(calculateDeloadSetCount(5)).toBe(3);
    expect(calculateDeloadSetCount(4)).toBe(2);
    expect(calculateDeloadSetCount(2)).toBe(1);
    expect(calculateDeloadSetCount(1)).toBe(1);

    // An all-Emphasize Upper/Lower plan lands every muscle's weekly seed
    const weeklySets = {} as Record<MuscleGroup, number>;
    for (const muscle of MUSCLE_GROUPS) {
      weeklySets[muscle] = 0;
    }
    for (const day of draft) {
      for (const slot of day.slots) {
        weeklySets[slot.muscleGroup] += slot.week1SetCount;
      }
    }
    for (const muscle of MUSCLE_GROUPS) {
      expect(weeklySets[muscle]).toBe(
        getWeek1TargetDirectSets(muscle, 'Emphasize')
      );
    }
  });

  it('spreads an Emphasized muscle across at most three days — focus days first, then the least-loaded other days — while Grow and Maintain stay on their split focus days', () => {
    // Push/Pull/Legs at three days: Chest Emphasize has one focus day
    // (Push A), so its two Exercises spill onto the least-loaded other
    // days rather than stacking a single session.
    const pplPriorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Back: 'Grow',
    });
    const pplDraft = generateDraftWorkoutSchedule({
      workoutsPerWeek: 3,
      startMethod: 'PrebuiltTemplate',
      templateId: 'PushPullLegs',
      musclePriorities: pplPriorities,
    });

    const daysHolding = (
      draft: readonly DraftScheduledWorkout[],
      muscle: MuscleGroup
    ): number[] =>
      draft
        .filter((day) => day.slots.some((s) => s.muscleGroup === muscle))
        .map((day) => day.dayNumber);

    // Chest Emphasize reaches exactly two days, the Push focus day plus
    // one least-loaded other day — never more than three, never one.
    expect(daysHolding(pplDraft, 'Chest')).toHaveLength(2);
    expect(daysHolding(pplDraft, 'Chest')).toContain(1);

    // Grow Back stays on its focus day only (the Pull day), keeping the
    // split's character unchanged.
    expect(daysHolding(pplDraft, 'Back')).toEqual([2]);

    // Full Body at six days: every day is a focus day, so an Emphasized
    // muscle caps at three days even with six available — Biceps
    // Emphasize (9 sets = 3 Exercises) uses exactly three, while Chest
    // (6 sets = 2 Exercises) uses two.
    const sixDayDraft = generateDraftWorkoutSchedule({
      workoutsPerWeek: 6,
      startMethod: 'PrebuiltTemplate',
      templateId: 'FullBody',
      musclePriorities: getDefaultMusclePriorities('Maintain', {
        Chest: 'Emphasize',
        Biceps: 'Emphasize',
      }),
    });
    expect(daysHolding(sixDayDraft, 'Chest')).toHaveLength(2);
    expect(daysHolding(sixDayDraft, 'Biceps')).toHaveLength(
      MAX_EMPHASIZED_FREQUENCY_DAYS_PER_WEEK
    );

    // Upper/Lower at four days: Maintain Chest keeps a single focus day
    // while Emphasized Side Delts use both Upper days plus one
    // least-loaded Lower day.
    const ulDraft = generateDraftWorkoutSchedule({
      workoutsPerWeek: 4,
      startMethod: 'PrebuiltTemplate',
      templateId: 'UpperLower',
      musclePriorities: getDefaultMusclePriorities('Maintain', {
        'Side Delts': 'Emphasize',
      }),
    });
    expect(daysHolding(ulDraft, 'Chest')).toHaveLength(1);
    expect(daysHolding(ulDraft, 'Chest')).toEqual([1]);
    expect(daysHolding(ulDraft, 'Side Delts')).toHaveLength(
      MAX_EMPHASIZED_FREQUENCY_DAYS_PER_WEEK
    );

    // No single day drowns in one muscle: the even spread keeps every
    // day's slot count for any muscle within one of the others, and a
    // six-set muscle never lands as one six-set Exercise.
    const bicepsSlotCounts = ulDraft.map(
      (day) => day.slots.filter((s) => s.muscleGroup === 'Biceps').length
    );
    const used = bicepsSlotCounts.filter((count) => count > 0);
    expect(Math.max(...used) - Math.min(...used)).toBeLessThanOrEqual(1);
    for (const day of ulDraft) {
      for (const slot of day.slots) {
        expect(slot.week1SetCount).toBe(WEEK1_SETS_PER_EXERCISE);
      }
    }
  });

  it('ramps weekly sets by priority (+0 Maintain, +1 Grow, +2 Emphasize) toward the MRV point for Grow and the prioritized ceiling for Emphasize, ending in a rounded-half Deload', () => {
    expect(MUSCLE_PRIORITY_WEEKLY_SET_DELTAS).toEqual({
      Maintain: 0,
      Grow: 1,
      Emphasize: 2,
    });

    // Ramp ceilings: Grow targets the normal MRV point; Emphasize targets
    // the guides' prioritized MRV*P; Maintain holds its seed.
    expect(calculateVolumeRampCeiling('Chest', 'Grow')).toBe(16);
    expect(calculateVolumeRampCeiling('Chest', 'Emphasize')).toBe(24);
    expect(calculateVolumeRampCeiling('Back', 'Emphasize')).toBe(26);
    expect(calculateVolumeRampCeiling('Chest', 'Maintain')).toBe(
      getWeek1TargetDirectSets('Chest', 'Maintain')
    );

    // The published priority bands are recorded for the muscles that
    // publish them (Chest 16-24 / 24-32+, Back 20-26 / 26-34+, Side
    // Delts 24-30 / 30-40+); every prioritized ceiling tops the normal one.
    expect(PRIORITIZED_VOLUME_CEILINGS.Chest).toEqual({
      prioritizedMav: 16,
      prioritizedMrv: 24,
    });
    expect(PRIORITIZED_VOLUME_CEILINGS.Back).toEqual({
      prioritizedMav: 20,
      prioritizedMrv: 26,
    });
    expect(PRIORITIZED_VOLUME_CEILINGS['Side Delts']).toEqual({
      prioritizedMav: 24,
      prioritizedMrv: 30,
    });
    for (const muscle of MUSCLE_GROUPS) {
      expect(
        PRIORITIZED_VOLUME_CEILINGS[muscle].prioritizedMrv
      ).toBeGreaterThan(DEFAULT_VOLUME_LANDMARKS[muscle].mrv);
    }

    // A 4-week Chest block: Emphasize visibly out-ramps Grow even though
    // both seed week 1 identically at 6, and Maintain holds flat.
    expect(
      calculateMuscleVolumeTrajectory('Chest', 'Maintain', 4).map(
        (p) => p.targetSets
      )
    ).toEqual([3, 3, 3, 2]);
    expect(
      calculateMuscleVolumeTrajectory('Chest', 'Grow', 4).map(
        (p) => p.targetSets
      )
    ).toEqual([6, 7, 8, 4]);
    expect(
      calculateMuscleVolumeTrajectory('Chest', 'Emphasize', 4).map(
        (p) => p.targetSets
      )
    ).toEqual([6, 8, 10, 5]);

    // The Deload point closes the arc at half the last accumulation week,
    // rounded, and carries the deload flag.
    const emphasized = calculateMuscleVolumeTrajectory('Chest', 'Emphasize', 4);
    expect(emphasized[3]).toEqual({
      weekNumber: 4,
      targetSets: 5,
      isDeload: true,
    });

    // An 8-week Emphasized Back ramps two per week without reaching its
    // prioritized ceiling of 26.
    expect(
      calculateMuscleVolumeTrajectory('Back', 'Emphasize', 8).map(
        (p) => p.targetSets
      )
    ).toEqual([9, 11, 13, 15, 17, 19, 21, 11]);

    // The ceiling genuinely caps a long ramp: Hamstrings Grow seeds at 3
    // and would pass its MRV point (8) in week 7, so week 7 holds at 8
    // and the Deload halves it.
    expect(
      calculateMuscleVolumeTrajectory('Hamstrings', 'Grow', 8).map(
        (p) => p.targetSets
      )
    ).toEqual([3, 4, 5, 6, 7, 8, 8, 4]);
  });
});

describe('Seam 1: Slice JEF-41 — Prescriptions follow logged sets into next week', () => {
  it('mirrors Add Set additions: logging four sets yields a four-set prescription next week, and fewer completed sets are mirrored per Exercise Slot per day', () => {
    const priorities = getDefaultMusclePriorities('Maintain');
    const bench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!;
    const squat = SEEDED_EXERCISES.find(
      (e) => e.name === 'High Bar Back Squat'
    )!;

    let meso = createMaterializedMesocycle({
      name: 'JEF-41 Carry Block',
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
              id: 'j41-s1',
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
              id: 'j41-s2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-01T08:00:00.000Z',
    });

    const w1d1 = meso.microcycles[0].workouts[0];
    const slotId = meso.microcycles[0].workouts[0].exerciseSlots[0].id;
    for (const sr of meso.microcycles[0].workouts[0].exerciseSlots[0].setRows) {
      meso = logSetRow(meso, sr.id, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }
    meso = addSetRowToSlot(meso, slotId);
    const addedId =
      meso.microcycles[0].workouts[0].exerciseSlots[0].setRows.find(
        (r) => r.deletedAt === null && !r.completed
      )!.id;
    meso = logSetRow(meso, addedId, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });

    const updatedD1 = meso.microcycles[0].workouts[0].exerciseSlots[0];
    expect(
      updatedD1.setRows.filter((r) => r.deletedAt === null && r.completed)
        .length
    ).toBe(4);

    const forecastD1 = previewNextWeekAutoregulation(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: updatedD1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(forecastD1?.setDelta).toBe(0);
    expect(forecastD1?.nextSetCount).toBe(4);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: updatedD1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows.filter(
        (r) => r.deletedAt === null
      ).length
    ).toBe(4);
    expect(
      meso.microcycles[1].workouts[1].exerciseSlots[0].setRows.filter(
        (r) => r.deletedAt === null
      ).length
    ).toBe(3);

    const w1d2 = meso.microcycles[0].workouts[1];
    const slotD2 = meso.microcycles[0].workouts[1].exerciseSlots[0];
    for (let i = 0; i < 2; i++) {
      meso = logSetRow(meso, slotD2.setRows[i].id, {
        loggedLoad: 225,
        loggedReps: 8,
        completed: true,
      });
    }
    const updatedD2 = meso.microcycles[0].workouts[1].exerciseSlots[0];
    const forecastD2 = previewNextWeekAutoregulation(meso, {
      workoutId: w1d2.id,
      exerciseSlotId: updatedD2.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(forecastD2?.nextSetCount).toBe(2);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w1d2.id,
      exerciseSlotId: updatedD2.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(
      meso.microcycles[1].workouts[1].exerciseSlots[0].setRows.filter(
        (r) => r.deletedAt === null
      ).length
    ).toBe(2);
  });

  it('keeps the prior prescription when a Workout is missed or unstarted (zero completed sets)', () => {
    const priorities = getDefaultMusclePriorities('Maintain');
    const bench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!;

    let meso = createMaterializedMesocycle({
      name: 'JEF-41 Missed Block',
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
              id: 'j41-m1',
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
              id: 'j41-m2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: SEEDED_EXERCISES.find(
                (e) => e.name === 'High Bar Back Squat'
              )!.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-02T08:00:00.000Z',
    });

    const w1d1 = meso.microcycles[0].workouts[0];
    const slotW1 = meso.microcycles[0].workouts[0].exerciseSlots[0];

    const forecast = previewNextWeekAutoregulation(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: slotW1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(forecast?.setDelta).toBe(0);
    expect(forecast?.nextSetCount).toBe(3);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: slotW1.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows.filter(
        (r) => r.deletedAt === null
      ).length
    ).toBe(3);
  });

  it('applies biofeedback deltas on top of the logged baseline and derives the Deload count from the current prescription', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Grow',
    });
    const bench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!;

    let meso = createMaterializedMesocycle({
      name: 'JEF-41 Delta Block',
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
              id: 'j41-d1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: bench.id,
              week1SetCount: 4,
              deloadSetCount: 2,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower A',
          slots: [
            {
              id: 'j41-d2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: SEEDED_EXERCISES.find(
                (e) => e.name === 'High Bar Back Squat'
              )!.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-03T08:00:00.000Z',
    });

    const w1d1 = meso.microcycles[0].workouts[0];
    const slotW1 = meso.microcycles[0].workouts[0].exerciseSlots[0];
    for (let i = 0; i < 2; i++) {
      meso = logSetRow(meso, slotW1.setRows[i].id, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }
    // Triple-1s: clearly under-stimulated but recovered -> Grow +1 on top of
    // the logged baseline of 2 (not the scheduled 4).
    meso = logPreExerciseSoreness(meso, {
      workoutId: w1d1.id,
      muscleGroup: 'Chest',
      soreness: 1,
    });
    const updatedW1 = meso.microcycles[0].workouts[0].exerciseSlots[0];
    const forecastW2 = previewNextWeekAutoregulation(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: updatedW1.id,
      biofeedback: { jointPain: 0, pump: 1, workload: 1 },
    });
    expect(forecastW2?.setDelta).toBe(1);
    expect(forecastW2?.nextSetCount).toBe(3);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: updatedW1.id,
      biofeedback: { jointPain: 0, pump: 1, workload: 1 },
    });
    expect(
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows.filter(
        (r) => r.deletedAt === null
      ).length
    ).toBe(3);
    expect(
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows[0].prescription
    ).toEqual({ targetRir: 2, targetLoad: 205, targetReps: 8 });

    const w3d1 = meso.microcycles[2].workouts[0];
    const slotW3 = meso.microcycles[2].workouts[0].exerciseSlots[0];
    for (let i = 0; i < 2; i++) {
      meso = logSetRow(meso, slotW3.setRows[i].id, {
        loggedLoad: 205,
        loggedReps: 8,
        completed: true,
      });
    }
    const updatedW3 = meso.microcycles[2].workouts[0].exerciseSlots[0];
    const forecastDeload = previewNextWeekAutoregulation(meso, {
      workoutId: w3d1.id,
      exerciseSlotId: updatedW3.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(forecastDeload?.isNextWeekDeload).toBe(true);
    expect(forecastDeload?.nextSetCount).toBe(1);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: w3d1.id,
      exerciseSlotId: updatedW3.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(
      meso.microcycles[3].workouts[0].exerciseSlots[0].setRows.filter(
        (r) => r.deletedAt === null
      ).length
    ).toBe(1);

    meso = finishWorkout(meso, meso.microcycles[0].workouts[0].id);
    meso = finishWorkout(meso, meso.microcycles[0].workouts[1].id);
    const today = getTodayWorkoutContext(meso, SEEDED_EXERCISES);
    expect(today?.microcycle.weekNumber).toBe(2);
    expect(today?.slots[0].setCount).toBe(3);
  });

  it('ignores blank completes: only completed sets with weight/reps carry into next week', () => {
    const priorities = getDefaultMusclePriorities('Maintain');
    const bench = SEEDED_EXERCISES.find(
      (e) => e.name === 'Barbell Bench Press'
    )!;

    let meso = createMaterializedMesocycle({
      name: 'JEF-41 Blank Block',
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
              id: 'j41-b1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: bench.id,
              week1SetCount: 4,
              deloadSetCount: 2,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Lower A',
          slots: [
            {
              id: 'j41-b2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: SEEDED_EXERCISES.find(
                (e) => e.name === 'High Bar Back Squat'
              )!.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-04T08:00:00.000Z',
    });

    const w1d1 = meso.microcycles[0].workouts[0];
    const slotW1 = meso.microcycles[0].workouts[0].exerciseSlots[0];
    for (let i = 0; i < 2; i++) {
      meso = logSetRow(meso, slotW1.setRows[i].id, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }
    // Blank complete: completed true but no weight/reps — must not inflate baseline
    meso = updateSetRow(
      meso,
      slotW1.setRows[2].id,
      { loggedLoad: null, loggedReps: null, completed: true },
      '2026-12-04T08:10:00.000Z'
    );

    const updated = meso.microcycles[0].workouts[0].exerciseSlots[0];
    const forecast = previewNextWeekAutoregulation(meso, {
      workoutId: w1d1.id,
      exerciseSlotId: updated.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    expect(forecast?.nextSetCount).toBe(2);
  });
});

describe('Seam 1: Slice JEF-46 — Re-prompt Biofeedback on edit & gated finish', () => {
  const bench = SEEDED_EXERCISES.find((e) => e.name === 'Barbell Bench Press')!;
  const squat = SEEDED_EXERCISES.find((e) => e.name === 'High Bar Back Squat')!;
  const inclineBench = SEEDED_EXERCISES.find(
    (e) => e.name === 'Incline Dumbbell Bench Press'
  )!;
  const chestDip = SEEDED_EXERCISES.find((e) => e.name === 'Chest Dip')!;

  interface SlotSpec {
    readonly exercise: Exercise;
    readonly setCount: number;
  }

  interface BlockOptions {
    readonly chestPriority?: MusclePriority;
    // Day 1 Exercise Slots in order; defaults to one three-set Barbell Bench
    // Press Exercise Slot.
    readonly day1Slots?: readonly SlotSpec[];
  }

  // A two-day block: Day 1 holds the requested Chest Exercise Slots, Day 2
  // one High Bar Back Squat Exercise Slot.
  function buildBlock(options: BlockOptions = {}): Mesocycle {
    const day1Slots = options.day1Slots ?? [{ exercise: bench, setCount: 3 }];
    return createMaterializedMesocycle({
      name: 'JEF-46 Re-prompt Block',
      workoutsPerWeek: 2,
      microcycleCount: 4,
      loadUnit: 'lbs',
      startMethod: 'CustomPriorities',
      musclePriorities: getDefaultMusclePriorities('Maintain', {
        Chest: options.chestPriority ?? 'Maintain',
      }),
      draftWorkouts: [
        {
          dayNumber: 1,
          label: 'Upper A',
          slots: day1Slots.map((spec, idx) => ({
            id: `j46-s${idx + 1}`,
            orderIndex: idx + 1,
            muscleGroup: spec.exercise.primaryMuscleGroup,
            exerciseId: spec.exercise.id,
            week1SetCount: spec.setCount,
            deloadSetCount: calculateDeloadSetCount(spec.setCount),
          })),
        },
        {
          dayNumber: 2,
          label: 'Lower A',
          slots: [
            {
              id: 'j46-s2',
              orderIndex: 1,
              muscleGroup: 'Quads',
              exerciseId: squat.id,
              week1SetCount: 3,
              deloadSetCount: 1,
            },
          ],
        },
      ],
      now: '2026-12-10T08:00:00.000Z',
    });
  }

  const day1Workout = (meso: Mesocycle) => meso.microcycles[0].workouts[0];
  const day1Slot = (meso: Mesocycle): ExerciseSlot =>
    day1Workout(meso).exerciseSlots[0];

  // Logs every Day 1 Set Row at 200 lbs x 8 reps, then saves Post-Exercise
  // Biofeedback on the Day 1 Exercise Slot — the state Today is in once the
  // prompt has been answered.
  function logDay1AndSaveBiofeedback(
    meso: Mesocycle,
    biofeedback: ExerciseBiofeedback = { jointPain: 0, pump: 2, workload: 2 }
  ): Mesocycle {
    const workoutId = day1Workout(meso).id;
    for (const setRow of day1Slot(meso).setRows) {
      meso = logSetRow(meso, setRow.id, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }
    return submitPostExerciseBiofeedback(meso, {
      workoutId,
      exerciseSlotId: day1Slot(meso).id,
      biofeedback,
    });
  }

  it('clears saved Post-Exercise Biofeedback when a logged load or reps is edited afterwards, so Today prompts again before the Workout can be finished', () => {
    let meso = logDay1AndSaveBiofeedback(buildBlock());
    let slot = day1Slot(meso);
    expect(slot.biofeedback).toEqual({ jointPain: 0, pump: 2, workload: 2 });
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(false);

    meso = updateSetRow(meso, slot.setRows[1].id, { loggedLoad: 210 });

    slot = day1Slot(meso);
    expect(slot.setRows[1].loggedLoad).toBe(210);
    expect(slot.biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);

    // The same law holds for a reps edit once the prompt is answered again.
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId: day1Workout(meso).id,
      exerciseSlotId: slot.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });
    slot = day1Slot(meso);
    meso = updateSetRow(meso, slot.setRows[2].id, { loggedReps: 9 });

    slot = day1Slot(meso);
    expect(slot.biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);
  });

  it('clears saved Post-Exercise Biofeedback when a Set Row is toggled uncompleted, and re-prompts once every Set Row is completed again', () => {
    let meso = logDay1AndSaveBiofeedback(buildBlock());
    let slot = day1Slot(meso);

    meso = updateSetRow(meso, slot.setRows[2].id, { completed: false });

    slot = day1Slot(meso);
    expect(slot.setRows[2].completed).toBe(false);
    expect(slot.biofeedback).toBeNull();
    // One Set Row is no longer completed: nothing to rate yet.
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(false);

    meso = updateSetRow(meso, slot.setRows[2].id, { completed: true });

    slot = day1Slot(meso);
    expect(slot.biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);
  });

  it('clears saved Post-Exercise Biofeedback when a Set Row is added, so the extra work is rated before the Workout can be finished', () => {
    let meso = logDay1AndSaveBiofeedback(buildBlock());
    let slot = day1Slot(meso);

    meso = addSetRowToSlot(meso, slot.id);

    slot = day1Slot(meso);
    expect(slot.setRows.filter((sr) => sr.deletedAt === null)).toHaveLength(4);
    expect(slot.biofeedback).toBeNull();
    // The added Set Row is not completed yet: the slot prompts once it is.
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(false);

    const addedRow = slot.setRows.find((sr) => !sr.completed)!;
    meso = logSetRow(meso, addedRow.id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });

    slot = day1Slot(meso);
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);
  });

  it('clears saved Post-Exercise Biofeedback when a Set Row is removed, and re-prompts right away when the remaining Set Rows are completed', () => {
    let meso = logDay1AndSaveBiofeedback(buildBlock());
    let slot = day1Slot(meso);

    meso = removeSetRowFromSlot(meso, slot.id, slot.setRows[2].id);

    slot = day1Slot(meso);
    const activeRows = slot.setRows.filter((sr) => sr.deletedAt === null);
    expect(activeRows).toHaveLength(2);
    expect(activeRows.map((sr) => sr.setNumber)).toEqual([1, 2]);
    expect(slot.biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);
  });

  it('keeps saved Post-Exercise Biofeedback when a mutation changes no active Set Row: a patch equal to the current values, an unknown Set Row, an already-removed Set Row, or a refused removal of the last Set Row', () => {
    const saved: ExerciseBiofeedback = { jointPain: 0, pump: 2, workload: 2 };
    let meso = buildBlock({ day1Slots: [{ exercise: bench, setCount: 2 }] });
    const workoutId = day1Workout(meso).id;
    let slot = day1Slot(meso);
    const removedRowId = slot.setRows[1].id;
    // Cut Set 2 before any Biofeedback exists, leaving a one-row Exercise Slot.
    meso = removeSetRowFromSlot(meso, slot.id, removedRowId);

    const remainingRow = day1Slot(meso).setRows.find(
      (sr) => sr.deletedAt === null
    )!;
    meso = logSetRow(meso, remainingRow.id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId,
      exerciseSlotId: slot.id,
      biofeedback: saved,
    });

    slot = day1Slot(meso);
    meso = updateSetRow(meso, remainingRow.id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });
    meso = updateSetRow(meso, 'no-such-set-row', { loggedLoad: 210 });
    meso = updateSetRow(meso, removedRowId, {
      loggedLoad: 210,
      completed: true,
    });
    meso = removeSetRowFromSlot(meso, slot.id, remainingRow.id);

    slot = day1Slot(meso);
    expect(slot.biofeedback).toEqual(saved);
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(false);
  });

  const activeSetCount = (
    meso: Mesocycle,
    weekNumber: number,
    dayNumber = 1
  ): number =>
    meso.microcycles[weekNumber - 1].workouts[
      dayNumber - 1
    ].exerciseSlots[0].setRows.filter((sr) => sr.deletedAt === null).length;

  it('overwrites Week N+1 and the later Deload when Post-Exercise Biofeedback is re-submitted after an edit: the latest logged sets win, never compounding on the earlier prescription', () => {
    // Soreness 1 + pump 1 + workload 1 on a Grow muscle adds exactly one set
    // over the logged baseline.
    const underStimulated: ExerciseBiofeedback = {
      jointPain: 0,
      pump: 1,
      workload: 1,
    };
    let meso = buildBlock({
      chestPriority: 'Grow',
      day1Slots: [{ exercise: bench, setCount: 4 }],
    });
    const workoutId = day1Workout(meso).id;
    meso = logPreExerciseSoreness(meso, {
      workoutId,
      muscleGroup: 'Chest',
      soreness: 1,
    });
    meso = logDay1AndSaveBiofeedback(meso, underStimulated);

    // Four logged sets + one: Week 2 prescribes five sets, and the Deload
    // week halves that to three.
    expect(activeSetCount(meso, 2)).toBe(5);
    expect(activeSetCount(meso, 4)).toBe(3);
    expect(
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows[0].prescription
    ).toEqual({ targetRir: 2, targetLoad: 205, targetReps: 8 });

    // The lifter edits after submitting: a heavier load on Set 1, then cuts
    // Sets 3 and 4. The slot asks for Biofeedback again.
    let slot = day1Slot(meso);
    meso = updateSetRow(meso, slot.setRows[0].id, { loggedLoad: 210 });
    slot = day1Slot(meso);
    meso = removeSetRowFromSlot(meso, slot.id, slot.setRows[3].id);
    slot = day1Slot(meso);
    meso = removeSetRowFromSlot(meso, slot.id, slot.setRows[2].id);
    slot = day1Slot(meso);
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId,
      exerciseSlotId: slot.id,
      biofeedback: underStimulated,
    });

    // Two logged sets + one: Week 2 is rewritten to three sets — not the
    // five it already held plus one — at the newly logged load, and the
    // Deload week follows the rewritten prescription down to two.
    expect(day1Slot(meso).biofeedback).toEqual(underStimulated);
    expect(activeSetCount(meso, 2)).toBe(3);
    const week2SetRows =
      meso.microcycles[1].workouts[0].exerciseSlots[0].setRows;
    expect(
      week2SetRows
        .filter((sr) => sr.deletedAt === null)
        .map((sr) => sr.prescription)
    ).toEqual([
      { targetRir: 2, targetLoad: 215, targetReps: 8 },
      { targetRir: 2, targetLoad: 215, targetReps: 8 },
      { targetRir: 2, targetLoad: 215, targetReps: 8 },
    ]);
    expect(week2SetRows.filter((sr) => sr.deletedAt !== null)).toHaveLength(2);
    expect(activeSetCount(meso, 4)).toBe(2);

    // Day 2 was never rated: its Week 2 prescription is left alone.
    expect(activeSetCount(meso, 2, 2)).toBe(3);
  });

  it('never rewrites a Week N+1 Workout that is already Completed when Post-Exercise Biofeedback is re-submitted', () => {
    const saved: ExerciseBiofeedback = { jointPain: 0, pump: 2, workload: 2 };
    let meso = logDay1AndSaveBiofeedback(buildBlock());
    const workoutId = day1Workout(meso).id;
    const deloadSetCountBefore = activeSetCount(meso, 4);

    // Week 2 Day 1 has already been trained and finished.
    meso = finishWorkout(
      meso,
      meso.microcycles[1].workouts[0].id,
      '2026-12-17T09:00:00.000Z'
    );
    const completedWeek2Day1 = meso.microcycles[1].workouts[0];
    expect(completedWeek2Day1.status).toBe('Completed');
    expect(activeSetCount(meso, 2)).toBe(3);

    // The lifter then cuts Week 1 Day 1 down to two sets and rates it again.
    let slot = day1Slot(meso);
    meso = updateSetRow(meso, slot.setRows[2].id, { completed: false });
    slot = day1Slot(meso);
    meso = removeSetRowFromSlot(meso, slot.id, slot.setRows[2].id);
    slot = day1Slot(meso);
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(true);

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId,
      exerciseSlotId: slot.id,
      biofeedback: saved,
    });

    // Two logged sets would prescribe two sets, but the trained Week 2 Day 1
    // keeps the three sets it was finished with, untouched.
    expect(day1Slot(meso).biofeedback).toEqual(saved);
    expect(meso.microcycles[1].workouts[0]).toEqual(completedWeek2Day1);
    // The re-submit still ran: the untrained Deload week follows down.
    expect(activeSetCount(meso, 4)).toBe(deloadSetCountBefore - 1);
  });

  it('blocks finishing while an Exercise Slot still needs Post-Exercise Biofeedback, and names the Exercise Slots that are pending', () => {
    let meso = buildBlock({
      day1Slots: [
        { exercise: bench, setCount: 3 },
        { exercise: inclineBench, setCount: 2 },
      ],
    });
    const workoutId = day1Workout(meso).id;
    const benchSlot = day1Slot(meso);
    for (const setRow of benchSlot.setRows) {
      meso = logSetRow(meso, setRow.id, {
        loggedLoad: 200,
        loggedReps: 8,
        completed: true,
      });
    }

    // Barbell Bench Press is fully completed but unrated. The untouched
    // Incline Dumbbell Bench Press rows come later: Biofeedback gates first.
    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toEqual({
      outcome: 'Blocked',
      pendingBiofeedbackSlots: [day1Slot(meso)],
      message:
        'Finish is blocked until Post-Exercise Biofeedback is saved for: Barbell Bench Press.',
    });

    meso = submitPostExerciseBiofeedback(meso, {
      workoutId,
      exerciseSlotId: benchSlot.id,
      biofeedback: { jointPain: 0, pump: 2, workload: 2 },
    });

    expect(evaluateWorkoutFinishGate(day1Workout(meso)).outcome).not.toBe(
      'Blocked'
    );
  });

  it('blocks finishing while an Exercise Slot has some logged Set Rows and no Post-Exercise Biofeedback, even though not every Set Row is completed', () => {
    let meso = buildBlock();
    const slot = day1Slot(meso);
    meso = logSetRow(meso, slot.setRows[0].id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });

    // Mid-exercise: Set 1 is logged, Sets 2 and 3 are blank and nothing is
    // rated. The inline prompt waits for every Set Row; the gate does not.
    expect(needsPostExerciseBiofeedbackPrompt(day1Slot(meso))).toBe(false);
    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toEqual({
      outcome: 'Blocked',
      pendingBiofeedbackSlots: [day1Slot(meso)],
      message:
        'Finish is blocked until Post-Exercise Biofeedback is saved for: Barbell Bench Press.',
    });
  });

  it('does not block finishing for an Exercise Slot with nothing logged: its Set Rows are only confirmed as skipped', () => {
    const meso = buildBlock();

    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toMatchObject({
      outcome: 'NeedsSkippedConfirmation',
      message:
        "These sets have no weight or reps, or aren't marked done. They'll be logged as skipped and won't count toward next week: Barbell Bench Press — sets 1, 2, 3.",
    });
  });

  it('blocks finishing again once a Set Row is unticked after its Exercise Slot was rated, and lets Week N+1 follow the cut once the Biofeedback is re-submitted', () => {
    const saved: ExerciseBiofeedback = { jointPain: 0, pump: 2, workload: 2 };
    let meso = logDay1AndSaveBiofeedback(buildBlock(), saved);
    const workoutId = day1Workout(meso).id;
    let slot = day1Slot(meso);
    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toEqual({
      outcome: 'Ready',
    });
    expect(activeSetCount(meso, 2)).toBe(3);

    // The lifter unticks Set 3 after rating. The edit clears the saved
    // Biofeedback, and with a Set Row no longer completed the inline prompt
    // stays closed — only the finish gate can ask for it again.
    meso = updateSetRow(meso, slot.setRows[2].id, { completed: false });

    slot = day1Slot(meso);
    expect(slot.biofeedback).toBeNull();
    expect(needsPostExerciseBiofeedbackPrompt(slot)).toBe(false);
    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toEqual({
      outcome: 'Blocked',
      pendingBiofeedbackSlots: [slot],
      message:
        'Finish is blocked until Post-Exercise Biofeedback is saved for: Barbell Bench Press.',
    });

    // Finish opens that Exercise Slot's Biofeedback sheet; saving it
    // re-submits for the two Set Rows still logged. The unticked Set 3 is
    // then only something to confirm as skipped.
    meso = submitPostExerciseBiofeedback(meso, {
      workoutId,
      exerciseSlotId: slot.id,
      biofeedback: saved,
    });

    expect(day1Slot(meso).biofeedback).toEqual(saved);
    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toMatchObject({
      outcome: 'NeedsSkippedConfirmation',
      message:
        "These sets have no weight or reps, or aren't marked done. They'll be logged as skipped and won't count toward next week: Barbell Bench Press — set 3.",
    });
    expect(activeSetCount(meso, 2)).toBe(2);
  });

  it('asks to confirm the sets that will be logged as skipped, grouped per Exercise Slot: a blank complete and an uncompleted Set Row are skipped even with weight and reps, while a completed Set Row at 0 load is logged', () => {
    let meso = buildBlock({
      day1Slots: [
        { exercise: bench, setCount: 3 },
        { exercise: chestDip, setCount: 2 },
      ],
    });
    const [benchSlot, dipSlot] = day1Workout(meso).exerciseSlots;
    const [benchSet1, benchSet2, benchSet3] = benchSlot.setRows;
    const [dipSet1] = dipSlot.setRows;

    meso = updateSetRow(meso, benchSet1.id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: true,
    });
    // Marked done with no weight or reps.
    meso = updateSetRow(meso, benchSet2.id, {
      loggedLoad: null,
      loggedReps: null,
      completed: true,
    });
    // Weight and reps carried forward from Set 1, but not marked done.
    meso = updateSetRow(meso, benchSet3.id, {
      loggedLoad: 200,
      loggedReps: 8,
      completed: false,
    });
    // A bodyweight Exercise logs 0 load.
    meso = updateSetRow(meso, dipSet1.id, {
      loggedLoad: 0,
      loggedReps: 12,
      completed: true,
    });

    // Both Exercise Slots logged a Set Row, so each is rated before Finish
    // gets as far as the skipped-sets confirmation.
    const workoutId = day1Workout(meso).id;
    for (const slot of [benchSlot, dipSlot]) {
      meso = submitPostExerciseBiofeedback(meso, {
        workoutId,
        exerciseSlotId: slot.id,
        biofeedback: { jointPain: 0, pump: 2, workload: 2 },
      });
    }

    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toEqual({
      outcome: 'NeedsSkippedConfirmation',
      skippedSets: [
        {
          exerciseSlotId: benchSlot.id,
          exerciseName: 'Barbell Bench Press',
          setNumbers: [2, 3],
        },
        {
          exerciseSlotId: dipSlot.id,
          exerciseName: 'Chest Dip',
          setNumbers: [2],
        },
      ],
      message:
        "These sets have no weight or reps, or aren't marked done. They'll be logged as skipped and won't count toward next week: Barbell Bench Press — sets 2, 3; Chest Dip — set 2.",
    });
  });

  it('is ready to finish once every Exercise Slot is rated and every Set Row is logged', () => {
    let meso = buildBlock({
      day1Slots: [
        { exercise: bench, setCount: 2 },
        { exercise: chestDip, setCount: 1 },
      ],
    });
    const workoutId = day1Workout(meso).id;
    for (const slot of day1Workout(meso).exerciseSlots) {
      for (const setRow of slot.setRows) {
        meso = logSetRow(meso, setRow.id, {
          loggedLoad: slot.exerciseId === chestDip.id ? 0 : 200,
          loggedReps: 8,
          completed: true,
        });
      }
      meso = submitPostExerciseBiofeedback(meso, {
        workoutId,
        exerciseSlotId: slot.id,
        biofeedback: { jointPain: 0, pump: 2, workload: 2 },
      });
    }

    expect(evaluateWorkoutFinishGate(day1Workout(meso))).toEqual({
      outcome: 'Ready',
    });
  });
});
