export const MUSCLE_GROUPS = [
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
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export type PrimaryMuscleGroup = MuscleGroup;
export type SecondaryMuscleGroup = MuscleGroup;

export const EQUIPMENT_TYPES = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Bodyweight',
] as const;

export type EquipmentType = (typeof EQUIPMENT_TYPES)[number];

export const MUSCLE_PRIORITIES = ['Emphasize', 'Grow', 'Maintain'] as const;
export type MusclePriority = (typeof MUSCLE_PRIORITIES)[number];

export interface VolumeLandmarks {
  readonly mv: number;
  readonly mev: number;
  readonly mav: number;
  readonly mrv: number;
}

export const DEFAULT_VOLUME_LANDMARKS: Readonly<
  Record<MuscleGroup, VolumeLandmarks>
> = {
  Chest: { mv: 6, mev: 10, mav: 14, mrv: 18 },
  Back: { mv: 6, mev: 10, mav: 14, mrv: 18 },
  Quads: { mv: 6, mev: 8, mav: 12, mrv: 16 },
  Hamstrings: { mv: 4, mev: 6, mav: 10, mrv: 14 },
  Glutes: { mv: 0, mev: 4, mav: 8, mrv: 12 },
  Calves: { mv: 6, mev: 8, mav: 12, mrv: 16 },
  'Front Delts': { mv: 0, mev: 4, mav: 8, mrv: 12 },
  'Side Delts': { mv: 6, mev: 10, mav: 16, mrv: 20 },
  'Rear Delts': { mv: 4, mev: 8, mav: 12, mrv: 16 },
  Biceps: { mv: 6, mev: 8, mav: 12, mrv: 16 },
  Triceps: { mv: 6, mev: 8, mav: 12, mrv: 16 },
  Traps: { mv: 0, mev: 4, mav: 8, mrv: 12 },
  Forearms: { mv: 2, mev: 4, mav: 8, mrv: 12 },
  Abs: { mv: 0, mev: 6, mav: 12, mrv: 16 },
};
