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


