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

/**
 * Band-derived landmark points from the verified RP 2024 per-muscle guides
 * (docs/contexts/workout/research/hypertrophy-template-prescription-patterns.md):
 * MV and MEV sit at the TOP of their published bands, MAV and MRV at the
 * BOTTOM of theirs. Week-1 seeds are the closest multiple of three to the
 * MV band top (Maintain) or MEV band top (Grow/Emphasize), so a muscle's
 * published bands — not a magic floor — decide its starting volume, and
 * every suggested Exercise prefills at exactly
 * WEEK1_SETS_PER_EXERCISE sets. Hamstrings' MAV band bottom (2) is lifted
 * to its MEV point (4) so the four points stay monotone for zone
 * classification; every other muscle publishes monotone bands outright.
 */
export const DEFAULT_VOLUME_LANDMARKS: Readonly<
  Record<MuscleGroup, VolumeLandmarks>
> = {
  Chest: { mv: 4, mev: 6, mav: 6, mrv: 16 },
  Back: { mv: 6, mev: 8, mav: 8, mrv: 20 },
  Quads: { mv: 4, mev: 6, mav: 6, mrv: 14 },
  Hamstrings: { mv: 2, mev: 4, mav: 4, mrv: 8 },
  Glutes: { mv: 6, mev: 8, mav: 8, mrv: 24 },
  Calves: { mv: 4, mev: 6, mav: 6, mrv: 16 },
  'Front Delts': { mv: 2, mev: 2, mav: 4, mrv: 8 },
  'Side Delts': { mv: 6, mev: 8, mav: 8, mrv: 24 },
  'Rear Delts': { mv: 4, mev: 4, mav: 4, mrv: 12 },
  Biceps: { mv: 8, mev: 10, mav: 14, mrv: 20 },
  Triceps: { mv: 4, mev: 6, mav: 6, mrv: 16 },
  Traps: { mv: 4, mev: 4, mav: 4, mrv: 12 },
  Forearms: { mv: 4, mev: 8, mav: 8, mrv: 24 },
  Abs: { mv: 4, mev: 4, mav: 4, mrv: 12 },
};

export interface PrioritizedVolumeCeilings {
  /**
   * MAV*P — where a prioritized muscle's adaptive zone begins. On the
   * guides that publish priority bands this equals the muscle's normal
   * MRV point: prioritizing a muscle moves its productive zone up to
   * where its normal recovery ceiling was.
   */
  readonly prioritizedMav: number;
  /**
   * MRV*P — the prioritized recoverable ceiling an Emphasized muscle
   * ramps toward. Equals the TOP of the normal MRV band on every guide
   * that publishes priority bands.
   */
  readonly prioritizedMrv: number;
}

/**
 * Emphasize's ramp targets, recorded from the guides' prioritized ceiling
 * bands (MAV*P / MRV*P). RP publishes explicit priority bands for Chest
 * (16-24 / 24-32+), Back (20-26 / 26-34+), and Side Delts (24-30 /
 * 30-40+); the remaining muscles follow the same structure those three
 * establish — MAV*P spans the normal MRV band and MRV*P starts at its
 * top — so every Emphasized muscle ramps toward a ceiling one full band
 * above its normal MRV point.
 */
/**
 * Every suggested Exercise prefills at exactly this many Week-1 sets.
 * Week-1 targets are multiples of it, so Exercise counts come out whole:
 * target divided by three, three sets each.
 */
export const WEEK1_SETS_PER_EXERCISE = 3;

export const PRIORITIZED_VOLUME_CEILINGS: Readonly<
  Record<MuscleGroup, PrioritizedVolumeCeilings>
> = {
  Chest: { prioritizedMav: 16, prioritizedMrv: 24 },
  Back: { prioritizedMav: 20, prioritizedMrv: 26 },
  Quads: { prioritizedMav: 14, prioritizedMrv: 18 },
  Hamstrings: { prioritizedMav: 8, prioritizedMrv: 14 },
  Glutes: { prioritizedMav: 24, prioritizedMrv: 30 },
  Calves: { prioritizedMav: 16, prioritizedMrv: 24 },
  'Front Delts': { prioritizedMav: 8, prioritizedMrv: 12 },
  'Side Delts': { prioritizedMav: 24, prioritizedMrv: 30 },
  'Rear Delts': { prioritizedMav: 12, prioritizedMrv: 20 },
  Biceps: { prioritizedMav: 20, prioritizedMrv: 26 },
  Triceps: { prioritizedMav: 16, prioritizedMrv: 20 },
  Traps: { prioritizedMav: 12, prioritizedMrv: 20 },
  Forearms: { prioritizedMav: 24, prioritizedMrv: 30 },
  Abs: { prioritizedMav: 12, prioritizedMrv: 20 },
};
