import { Exercise, SEEDED_EXERCISES } from './catalog';
import { EquipmentProfile, filterExercises, generateUuidV4 } from './exercises';
import {
  DEFAULT_VOLUME_LANDMARKS,
  MUSCLE_GROUPS,
  MuscleGroup,
  MusclePriority,
  PrimaryMuscleGroup,
  PRIORITIZED_VOLUME_CEILINGS,
  PrioritizedVolumeCeilings,
  VolumeLandmarks,
  WEEK1_SETS_PER_EXERCISE,
} from './types';

export type LoadUnit = 'lbs' | 'kg';

export const PREBUILT_TEMPLATE_IDS = [
  'FullBody',
  'UpperLower',
  'PushPullLegs',
] as const;

export type PrebuiltTemplateId = (typeof PREBUILT_TEMPLATE_IDS)[number];

export type MesocycleStartMethod =
  'CustomPriorities' | 'PrebuiltTemplate' | 'ClonePreviousMesocycle';

export type MesocycleStatus = 'Active' | 'Completed';
export type WorkoutStatus = 'Planned' | 'InProgress' | 'Completed';

export type SorenessRating = 1 | 2 | 3 | 4;
export type JointPainRating = 0 | 1 | 2;
export type PumpRating = 1 | 2 | 3;
export type WorkloadRating = 1 | 2 | 3 | 4;

export const SORENESS_RATING_LABELS: Readonly<Record<SorenessRating, string>> =
  {
    1: 'Never got sore',
    2: 'Healed a couple days ago',
    3: 'Healed just on time',
    4: 'Still sore today',
  };

export const JOINT_PAIN_RATING_LABELS: Readonly<
  Record<JointPainRating, string>
> = {
  0: 'None',
  1: 'Mild',
  2: 'Severe',
};

export const PUMP_RATING_LABELS: Readonly<Record<PumpRating, string>> = {
  1: 'Low',
  2: 'Moderate',
  3: 'Amazing',
};

export const WORKLOAD_RATING_LABELS: Readonly<Record<WorkloadRating, string>> =
  {
    1: 'Easy',
    2: 'Good',
    3: 'Pushed to limits',
    4: 'Too much',
  };

export interface ExerciseBiofeedback {
  readonly jointPain: JointPainRating;
  readonly pump: PumpRating;
  readonly workload: WorkloadRating;
}

export interface Prescription {
  readonly targetRir: number;
  readonly targetLoad: number | null;
  readonly targetReps: number | null;
}

export interface SetRow {
  readonly id: string;
  readonly exerciseSlotId: string;
  readonly setNumber: number;
  readonly prescription: Prescription;
  readonly loggedLoad: number | null;
  readonly loggedReps: number | null;
  readonly completed: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface ExerciseSlot {
  readonly id: string;
  readonly workoutId: string;
  readonly orderIndex: number;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseId: string;
  readonly setRows: readonly SetRow[];
  readonly biofeedback?: ExerciseBiofeedback | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface Workout {
  readonly id: string;
  readonly microcycleId: string;
  readonly dayNumber: number;
  readonly label: string;
  readonly status: WorkoutStatus;
  readonly exerciseSlots: readonly ExerciseSlot[];
  readonly sorenessRatings?: Partial<Record<MuscleGroup, SorenessRating>>;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface Microcycle {
  readonly id: string;
  readonly mesocycleId: string;
  readonly weekNumber: number;
  readonly targetRir: number;
  readonly isDeload: boolean;
  readonly workouts: readonly Workout[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface Mesocycle {
  readonly id: string;
  readonly name: string;
  readonly workoutsPerWeek: number;
  readonly microcycleCount: number;
  readonly loadUnit: LoadUnit;
  readonly startMethod: MesocycleStartMethod;
  readonly templateId?: PrebuiltTemplateId | null;
  readonly sourceMesocycleId?: string | null;
  readonly musclePriorities: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly status: MesocycleStatus;
  readonly microcycles: readonly Microcycle[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface PrebuiltSplitWorkoutBlueprint {
  readonly label: string;
  readonly focusMuscles: readonly MuscleGroup[];
}

export interface PrebuiltSplitTemplate {
  readonly id: PrebuiltTemplateId;
  readonly name: string;
  readonly description: string;
  readonly recommendedWorkoutsPerWeek: number;
  readonly defaultMusclePriorities: Readonly<
    Record<MuscleGroup, MusclePriority>
  >;
  readonly workoutBlueprintsByFrequency: Readonly<
    Record<number, readonly PrebuiltSplitWorkoutBlueprint[]>
  >;
}

export const MUSCLE_PRIORITY_RECOVERY_POINTS: Readonly<
  Record<MusclePriority, number>
> = {
  Maintain: 1,
  Grow: 2,
  Emphasize: 3,
};

export const DEFAULT_RECOVERY_BUDGET_MAX_POINTS = 22;

export interface RecoveryBudgetValidationResult {
  readonly usedPoints: number;
  readonly maxPoints: number;
  readonly remainingPoints: number;
  readonly isWithinBudget: boolean;
  readonly counts: Readonly<Record<MusclePriority, number>>;
}

export function getDefaultMusclePriorities(
  defaultPriority: MusclePriority = 'Maintain',
  overrides?: Partial<Record<MuscleGroup, MusclePriority>>
): Record<MuscleGroup, MusclePriority> {
  const result = {} as Record<MuscleGroup, MusclePriority>;
  for (const muscle of MUSCLE_GROUPS) {
    result[muscle] = overrides?.[muscle] ?? defaultPriority;
  }
  return result;
}

export function validateRecoveryBudget(
  priorities: Readonly<Record<MuscleGroup, MusclePriority>>,
  maxPoints: number = DEFAULT_RECOVERY_BUDGET_MAX_POINTS
): RecoveryBudgetValidationResult {
  let usedPoints = 0;
  const counts: Record<MusclePriority, number> = {
    Emphasize: 0,
    Grow: 0,
    Maintain: 0,
  };

  for (const muscle of MUSCLE_GROUPS) {
    const priority = priorities[muscle] ?? 'Maintain';
    counts[priority] += 1;
    usedPoints += MUSCLE_PRIORITY_RECOVERY_POINTS[priority];
  }

  const remainingPoints = maxPoints - usedPoints;

  return {
    usedPoints,
    maxPoints,
    remainingPoints,
    isWithinBudget: usedPoints <= maxPoints,
    counts,
  };
}

export const calculateRecoveryBudget = validateRecoveryBudget;

const UPPER_MUSCLES: readonly MuscleGroup[] = [
  'Chest',
  'Back',
  'Front Delts',
  'Side Delts',
  'Rear Delts',
  'Biceps',
  'Triceps',
  'Traps',
  'Forearms',
];

const LOWER_MUSCLES: readonly MuscleGroup[] = [
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Abs',
];

const PUSH_MUSCLES: readonly MuscleGroup[] = [
  'Chest',
  'Front Delts',
  'Side Delts',
  'Triceps',
];

const PULL_MUSCLES: readonly MuscleGroup[] = [
  'Back',
  'Rear Delts',
  'Biceps',
  'Traps',
  'Forearms',
];

const LEGS_MUSCLES: readonly MuscleGroup[] = [
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Abs',
];

export const PREBUILT_SPLIT_TEMPLATES: readonly PrebuiltSplitTemplate[] = [
  {
    id: 'FullBody',
    name: 'Full Body',
    description:
      'High-frequency full-body sessions hitting upper and lower muscles each training day.',
    recommendedWorkoutsPerWeek: 3,
    defaultMusclePriorities: getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
      'Side Delts': 'Grow',
      Glutes: 'Grow',
    }),
    workoutBlueprintsByFrequency: {
      2: [
        { label: 'Full Body A', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body B', focusMuscles: [...MUSCLE_GROUPS] },
      ],
      3: [
        { label: 'Full Body A', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body B', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body C', focusMuscles: [...MUSCLE_GROUPS] },
      ],
      4: [
        { label: 'Full Body A', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body B', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body C', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body D', focusMuscles: [...MUSCLE_GROUPS] },
      ],
      5: [
        { label: 'Full Body A', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body B', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body C', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body D', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body E', focusMuscles: [...MUSCLE_GROUPS] },
      ],
      6: [
        { label: 'Full Body A', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body B', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body C', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body D', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body E', focusMuscles: [...MUSCLE_GROUPS] },
        { label: 'Full Body F', focusMuscles: [...MUSCLE_GROUPS] },
      ],
    },
  },
  {
    id: 'UpperLower',
    name: 'Upper / Lower',
    description:
      'Balanced 2x-3x weekly frequency alternating Upper Body and Lower Body sessions.',
    recommendedWorkoutsPerWeek: 4,
    defaultMusclePriorities: getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Quads: 'Emphasize',
      'Side Delts': 'Emphasize',
      Back: 'Grow',
      Hamstrings: 'Grow',
    }),
    workoutBlueprintsByFrequency: {
      2: [
        { label: 'Upper Body A', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body A', focusMuscles: LOWER_MUSCLES },
      ],
      3: [
        { label: 'Upper Body A', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body A', focusMuscles: LOWER_MUSCLES },
        { label: 'Upper Body B', focusMuscles: UPPER_MUSCLES },
      ],
      4: [
        { label: 'Upper Body A', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body A', focusMuscles: LOWER_MUSCLES },
        { label: 'Upper Body B', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body B', focusMuscles: LOWER_MUSCLES },
      ],
      5: [
        { label: 'Upper Body A', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body A', focusMuscles: LOWER_MUSCLES },
        { label: 'Upper Body B', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body B', focusMuscles: LOWER_MUSCLES },
        { label: 'Upper Body C', focusMuscles: UPPER_MUSCLES },
      ],
      6: [
        { label: 'Upper Body A', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body A', focusMuscles: LOWER_MUSCLES },
        { label: 'Upper Body B', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body B', focusMuscles: LOWER_MUSCLES },
        { label: 'Upper Body C', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body C', focusMuscles: LOWER_MUSCLES },
      ],
    },
  },
  {
    id: 'PushPullLegs',
    name: 'Push / Pull / Legs',
    description:
      'Dedicated Push, Pull, and Lower/Legs days ideal for 3 to 6 workouts per week.',
    recommendedWorkoutsPerWeek: 6,
    defaultMusclePriorities: getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Back: 'Emphasize',
      Quads: 'Grow',
      Hamstrings: 'Grow',
      'Side Delts': 'Grow',
      Triceps: 'Grow',
    }),
    workoutBlueprintsByFrequency: {
      2: [
        {
          label: 'Upper Push / Pull',
          focusMuscles: [...PUSH_MUSCLES, ...PULL_MUSCLES],
        },
        { label: 'Legs & Core', focusMuscles: LEGS_MUSCLES },
      ],
      3: [
        { label: 'Push A', focusMuscles: PUSH_MUSCLES },
        { label: 'Pull A', focusMuscles: PULL_MUSCLES },
        { label: 'Legs A', focusMuscles: LEGS_MUSCLES },
      ],
      4: [
        { label: 'Push A', focusMuscles: PUSH_MUSCLES },
        { label: 'Pull A', focusMuscles: PULL_MUSCLES },
        { label: 'Legs A', focusMuscles: LEGS_MUSCLES },
        { label: 'Full Body / Weak Points', focusMuscles: [...MUSCLE_GROUPS] },
      ],
      5: [
        { label: 'Push A', focusMuscles: PUSH_MUSCLES },
        { label: 'Pull A', focusMuscles: PULL_MUSCLES },
        { label: 'Legs A', focusMuscles: LEGS_MUSCLES },
        { label: 'Upper Body B', focusMuscles: UPPER_MUSCLES },
        { label: 'Lower Body B', focusMuscles: LOWER_MUSCLES },
      ],
      6: [
        { label: 'Push A', focusMuscles: PUSH_MUSCLES },
        { label: 'Pull A', focusMuscles: PULL_MUSCLES },
        { label: 'Legs A', focusMuscles: LEGS_MUSCLES },
        { label: 'Push B', focusMuscles: PUSH_MUSCLES },
        { label: 'Pull B', focusMuscles: PULL_MUSCLES },
        { label: 'Legs B', focusMuscles: LEGS_MUSCLES },
      ],
    },
  },
];

export function getPrebuiltSplitTemplate(
  templateId: PrebuiltTemplateId
): PrebuiltSplitTemplate {
  const found = PREBUILT_SPLIT_TEMPLATES.find((t) => t.id === templateId);
  if (!found) {
    throw new Error(`Unknown PrebuiltTemplateId: ${templateId}`);
  }
  return found;
}

export interface MicrocycleRirScheduleItem {
  readonly weekNumber: number;
  readonly targetRir: number;
  readonly isDeload: boolean;
}

export function calculateRirSchedule(
  microcycleCount: number
): MicrocycleRirScheduleItem[] {
  if (
    !Number.isInteger(microcycleCount) ||
    microcycleCount < 4 ||
    microcycleCount > 8
  ) {
    throw new Error('microcycleCount must be an integer between 4 and 8');
  }

  const accumulationWeeks = microcycleCount - 1;
  const endRir = accumulationWeeks === 3 ? 1 : 0;
  const startRir = 3;

  const schedule: MicrocycleRirScheduleItem[] = [];
  for (let i = 0; i < accumulationWeeks; i++) {
    const progress = accumulationWeeks > 1 ? i / (accumulationWeeks - 1) : 0;
    const rawRir = startRir - progress * (startRir - endRir);
    const targetRir = Math.round(rawRir);
    schedule.push({
      weekNumber: i + 1,
      targetRir,
      isDeload: false,
    });
  }

  schedule.push({
    weekNumber: microcycleCount,
    targetRir: 4,
    isDeload: true,
  });

  return schedule;
}

export function getMicrocycleTargetRir(
  weekNumber: number,
  microcycleCount: number
): MicrocycleRirScheduleItem {
  const schedule = calculateRirSchedule(microcycleCount);
  const item = schedule.find((s) => s.weekNumber === weekNumber);
  if (!item) {
    throw new Error(
      `Invalid weekNumber ${weekNumber} for microcycleCount ${microcycleCount}`
    );
  }
  return item;
}

export function getWeek1TargetDirectSets(
  muscleGroup: MuscleGroup,
  priority: MusclePriority,
  landmarksMap: Readonly<
    Record<MuscleGroup, VolumeLandmarks>
  > = DEFAULT_VOLUME_LANDMARKS
): number {
  // Week-1 seeds sit at the closest multiple of three to the published
  // band top — MV for Maintain, MEV for Grow and Emphasize alike. The
  // multiple-of-three rule is what makes every suggested Exercise start
  // at exactly WEEK1_SETS_PER_EXERCISE sets and keeps Exercise counts
  // whole. No artificial floor: the verified band tops all seed at
  // three or more, so no muscle vanishes at Maintain.
  const landmarks = landmarksMap[muscleGroup];
  const bandTop = priority === 'Maintain' ? landmarks.mv : landmarks.mev;
  return (
    Math.round(bandTop / WEEK1_SETS_PER_EXERCISE) * WEEK1_SETS_PER_EXERCISE
  );
}

/**
 * The standard Deload cut: half the current set count, rounded, with a
 * one-set floor. Rounding — not flooring — is the convention, so a
 * 3-set Exercise deloads at 2 sets, a real half rather than a
 * two-thirds cut. Loads stay near week-1 values and the Deload week
 * targets 4 RIR.
 */
export function calculateDeloadSetCount(setCount: number): number {
  return Math.max(1, Math.round(setCount / 2));
}

/**
 * How many Exercises a muscle's Week-1 target seeds: the target is a
 * multiple of three by landmark law, and each Exercise carries exactly
 * three sets, so the count is the target divided by three.
 */
export function getWeek1ExerciseCount(targetWeeklySets: number): number {
  return Math.floor(targetWeeklySets / WEEK1_SETS_PER_EXERCISE);
}

/**
 * Per-priority weekly set ramp: Maintain never ramps, Grow adds one set
 * per week, Emphasize adds two. These deltas also drive the live
 * biofeedback autoregulation (calculateVolumeSetDelta).
 */
export const MUSCLE_PRIORITY_WEEKLY_SET_DELTAS: Readonly<
  Record<MusclePriority, number>
> = {
  Maintain: 0,
  Grow: 1,
  Emphasize: 2,
};

/**
 * An Emphasized muscle distributes its Exercises across at most this
 * many days per week — focus days first, then the least-loaded other
 * days, capped by the plan's weekly Workout count.
 */
export const MAX_EMPHASIZED_FREQUENCY_DAYS_PER_WEEK = 3;

/**
 * Where a muscle's weekly ramp stops: Grow ramps toward the normal MRV
 * point; Emphasize ramps toward the prioritized MRV*P ceiling. Maintain
 * never ramps, so its ceiling is its own seed.
 */
export function calculateVolumeRampCeiling(
  muscleGroup: MuscleGroup,
  priority: MusclePriority,
  landmarksMap: Readonly<
    Record<MuscleGroup, VolumeLandmarks>
  > = DEFAULT_VOLUME_LANDMARKS,
  prioritizedCeilingsMap: Readonly<
    Record<MuscleGroup, PrioritizedVolumeCeilings>
  > = PRIORITIZED_VOLUME_CEILINGS
): number {
  if (priority === 'Emphasize') {
    return prioritizedCeilingsMap[muscleGroup].prioritizedMrv;
  }
  if (priority === 'Grow') {
    return landmarksMap[muscleGroup].mrv;
  }
  return getWeek1TargetDirectSets(muscleGroup, 'Maintain', landmarksMap);
}

export interface WeeklyVolumeTrajectoryPoint {
  readonly weekNumber: number;
  readonly targetSets: number;
  readonly isDeload: boolean;
}

/**
 * The week-by-week set arc a priority buys: the Week-1 seed, the
 * per-priority ramp (+0 / +1 / +2 sets per accumulation week) capped at
 * the priority's ramp ceiling, and the final Deload week at half the
 * last accumulation target, rounded. This is the planning trajectory the
 * Budget step shows so the levels visibly differ at selection time;
 * live weeks still autoregulate off biofeedback.
 */
export function calculateMuscleVolumeTrajectory(
  muscleGroup: MuscleGroup,
  priority: MusclePriority,
  microcycleCount: number,
  landmarksMap: Readonly<
    Record<MuscleGroup, VolumeLandmarks>
  > = DEFAULT_VOLUME_LANDMARKS,
  prioritizedCeilingsMap: Readonly<
    Record<MuscleGroup, PrioritizedVolumeCeilings>
  > = PRIORITIZED_VOLUME_CEILINGS
): readonly WeeklyVolumeTrajectoryPoint[] {
  const rirSchedule = calculateRirSchedule(microcycleCount);
  const seed = getWeek1TargetDirectSets(muscleGroup, priority, landmarksMap);
  const delta = MUSCLE_PRIORITY_WEEKLY_SET_DELTAS[priority];
  const ceiling = calculateVolumeRampCeiling(
    muscleGroup,
    priority,
    landmarksMap,
    prioritizedCeilingsMap
  );

  const points: WeeklyVolumeTrajectoryPoint[] = [];
  let lastAccumulationSets = seed;
  for (const item of rirSchedule) {
    if (item.isDeload) {
      points.push({
        weekNumber: item.weekNumber,
        targetSets: calculateDeloadSetCount(lastAccumulationSets),
        isDeload: true,
      });
      continue;
    }
    const rampedSets =
      item.weekNumber === 1
        ? seed
        : Math.min(ceiling, seed + delta * (item.weekNumber - 1));
    lastAccumulationSets = rampedSets;
    points.push({
      weekNumber: item.weekNumber,
      targetSets: rampedSets,
      isDeload: false,
    });
  }
  return points;
}

export interface DraftExerciseSlot {
  readonly id: string;
  readonly orderIndex: number;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseId: string | null;
  readonly week1SetCount: number;
  readonly deloadSetCount: number;
}

export interface DraftScheduledWorkout {
  readonly dayNumber: number;
  readonly label: string;
  readonly slots: readonly DraftExerciseSlot[];
}

export interface GenerateDraftScheduleInput {
  readonly workoutsPerWeek: number;
  readonly startMethod: MesocycleStartMethod;
  readonly templateId?: PrebuiltTemplateId | null;
  readonly musclePriorities: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly volumeLandmarks?: Readonly<Record<MuscleGroup, VolumeLandmarks>>;
}

function getSplitWorkoutBlueprints(
  workoutsPerWeek: number,
  templateId?: PrebuiltTemplateId | null
): readonly PrebuiltSplitWorkoutBlueprint[] {
  const resolvedId: PrebuiltTemplateId =
    templateId ??
    (workoutsPerWeek <= 3
      ? 'FullBody'
      : workoutsPerWeek === 4
        ? 'UpperLower'
        : 'PushPullLegs');
  const template = getPrebuiltSplitTemplate(resolvedId);
  return (
    template.workoutBlueprintsByFrequency[workoutsPerWeek] ??
    template.workoutBlueprintsByFrequency[4]
  );
}

export function generateDraftWorkoutSchedule(
  input: GenerateDraftScheduleInput
): DraftScheduledWorkout[] {
  if (
    !Number.isInteger(input.workoutsPerWeek) ||
    input.workoutsPerWeek < 2 ||
    input.workoutsPerWeek > 6
  ) {
    throw new Error('workoutsPerWeek must be an integer between 2 and 6');
  }

  const landmarksMap = input.volumeLandmarks ?? DEFAULT_VOLUME_LANDMARKS;
  const workoutBlueprints = getSplitWorkoutBlueprints(
    input.workoutsPerWeek,
    input.templateId
  );

  const workoutSlots: {
    muscleGroup: PrimaryMuscleGroup;
    week1SetCount: number;
  }[][] = workoutBlueprints.map(() => []);

  // Day-selection order for a muscle's Exercises: least-loaded day
  // first, ties keeping blueprint order.
  const byLeastLoadedDay = (a: number, b: number): number =>
    workoutSlots[a]!.length - workoutSlots[b]!.length || a - b;

  for (const muscle of MUSCLE_GROUPS) {
    const priority = input.musclePriorities[muscle] ?? 'Maintain';
    const targetSets = getWeek1TargetDirectSets(muscle, priority, landmarksMap);
    if (targetSets <= 0) {
      continue;
    }

    // Week-1 targets are multiples of three by landmark law, so the
    // Exercise count is whole and every Exercise starts at exactly
    // WEEK1_SETS_PER_EXERCISE sets.
    const exerciseCount = getWeek1ExerciseCount(targetSets);

    const focusDayIndices: number[] = [];
    const otherDayIndices: number[] = [];
    workoutBlueprints.forEach((bp, idx) => {
      if (bp.focusMuscles.includes(muscle)) {
        focusDayIndices.push(idx);
      } else {
        otherDayIndices.push(idx);
      }
    });

    // Grow and Maintain keep the split's character: their Exercises stay
    // on the split's focus days. An Emphasized muscle spreads across up
    // to three days — focus days first, then the least-loaded other
    // days — capped by the plan's weekly Workout count. Oversize
    // single-day stacks become impossible by construction: no day can
    // hold more Exercises of one muscle than the even spread allows.
    let candidateDayIndices: number[];
    if (priority === 'Emphasize') {
      const dayCap = Math.min(
        MAX_EMPHASIZED_FREQUENCY_DAYS_PER_WEEK,
        workoutBlueprints.length
      );
      candidateDayIndices = [
        ...[...focusDayIndices].sort(byLeastLoadedDay),
        ...[...otherDayIndices].sort(byLeastLoadedDay),
      ].slice(0, dayCap);
    } else {
      candidateDayIndices = [...focusDayIndices].sort(byLeastLoadedDay);
      if (candidateDayIndices.length === 0) {
        candidateDayIndices = [...otherDayIndices].sort(byLeastLoadedDay);
      }
    }

    // Spread the Exercises evenly over the candidate days: each lands
    // on the candidate holding the fewest of this muscle's Exercises
    // so far, so the muscle's per-day volume stays balanced.
    const exercisesPerCandidateDay = candidateDayIndices.map(() => 0);
    for (let s = 0; s < exerciseCount; s++) {
      let targetIdx = 0;
      for (let c = 1; c < candidateDayIndices.length; c++) {
        if (
          exercisesPerCandidateDay[c]! < exercisesPerCandidateDay[targetIdx]!
        ) {
          targetIdx = c;
        }
      }
      exercisesPerCandidateDay[targetIdx] += 1;
      workoutSlots[candidateDayIndices[targetIdx]!].push({
        muscleGroup: muscle,
        week1SetCount: WEEK1_SETS_PER_EXERCISE,
      });
    }
  }

  return workoutBlueprints.map((bp, workoutIndex) => {
    const slotsForWorkout = workoutSlots[workoutIndex];
    const draftSlots: DraftExerciseSlot[] = slotsForWorkout.map(
      (slot, idx) => ({
        id: `draft-workout-${workoutIndex + 1}-slot-${idx + 1}`,
        orderIndex: idx + 1,
        muscleGroup: slot.muscleGroup,
        exerciseId: null,
        week1SetCount: slot.week1SetCount,
        deloadSetCount: calculateDeloadSetCount(slot.week1SetCount),
      })
    );

    return {
      dayNumber: workoutIndex + 1,
      label: bp.label,
      slots: draftSlots,
    };
  });
}

export interface AutoFillExerciseSlotsOptions {
  readonly exercises?: readonly Exercise[];
  readonly equipmentProfile?: EquipmentProfile;
}

export function autoFillExerciseSlots(
  draftWorkouts: readonly DraftScheduledWorkout[],
  options: AutoFillExerciseSlotsOptions = {}
): DraftScheduledWorkout[] {
  const catalog = options.exercises ?? SEEDED_EXERCISES;
  const muscleUsageCounter = new Map<PrimaryMuscleGroup, number>();

  return draftWorkouts.map((workout) => {
    const usedIdsInWorkout = new Set<string>();

    const filledSlots = workout.slots.map((slot) => {
      const candidates = filterExercises(catalog, {
        primaryMuscleGroup: slot.muscleGroup,
        equipmentProfile: options.equipmentProfile,
      });

      if (candidates.length === 0) {
        return {
          ...slot,
          exerciseId: null,
        };
      }

      const startCursor = muscleUsageCounter.get(slot.muscleGroup) ?? 0;
      let chosen: Exercise | null = null;

      for (let offset = 0; offset < candidates.length; offset++) {
        const candidate =
          candidates[(startCursor + offset) % candidates.length];
        if (!usedIdsInWorkout.has(candidate.id)) {
          chosen = candidate;
          muscleUsageCounter.set(slot.muscleGroup, startCursor + offset + 1);
          break;
        }
      }

      if (!chosen) {
        chosen = candidates[startCursor % candidates.length];
        muscleUsageCounter.set(slot.muscleGroup, startCursor + 1);
      }

      usedIdsInWorkout.add(chosen.id);

      return {
        ...slot,
        exerciseId: chosen.id,
      };
    });

    return {
      ...workout,
      slots: filledSlots,
    };
  });
}

export interface RemoveExerciseSlotFromDraftWorkoutInput {
  readonly dayNumber: number;
  readonly slotId: string;
}

// Build-time slot removal: unlike soft-deleting a persisted entity, the slot is
// dropped outright from the draft schedule and the remaining slots compact to
// contiguous orderIndex, so a user-removed slot never reaches the materialized
// plan. Returns the input array unchanged when the day or slot does not exist.
export function removeExerciseSlotFromDraftWorkout(
  draftWorkouts: readonly DraftScheduledWorkout[],
  input: RemoveExerciseSlotFromDraftWorkoutInput
): readonly DraftScheduledWorkout[] {
  const targetWorkout = draftWorkouts.find(
    (d) => d.dayNumber === input.dayNumber
  );
  if (
    !targetWorkout ||
    !targetWorkout.slots.some((s) => s.id === input.slotId)
  ) {
    return draftWorkouts;
  }

  return draftWorkouts.map((workout) => {
    if (workout.dayNumber !== input.dayNumber) {
      return workout;
    }

    let nextOrderIndex = 1;
    const slots: DraftExerciseSlot[] = workout.slots
      .filter((s) => s.id !== input.slotId)
      .map((s) => ({
        ...s,
        orderIndex: nextOrderIndex++,
      }));

    return { ...workout, slots };
  });
}

export interface ReplaceExerciseInDraftSlotInput {
  readonly dayNumber: number;
  readonly slotId: string;
  readonly newExerciseId: string;
  readonly exercises?: readonly Exercise[];
}

// Build-time exercise replacement: the slot keeps its identity, position, and
// planned set counts, while its muscleGroup realigns to the replacement
// Exercise's Primary Muscle Group so the slot targets what its new Exercise
// trains. Returns the input array unchanged when the day or slot does not
// exist or the slot already holds the requested Exercise.
export function replaceExerciseInDraftSlot(
  draftWorkouts: readonly DraftScheduledWorkout[],
  input: ReplaceExerciseInDraftSlotInput
): readonly DraftScheduledWorkout[] {
  const catalog = input.exercises ?? SEEDED_EXERCISES;

  const targetWorkout = draftWorkouts.find(
    (d) => d.dayNumber === input.dayNumber
  );
  const targetSlot = targetWorkout?.slots.find((s) => s.id === input.slotId);

  if (!targetWorkout || !targetSlot) {
    return draftWorkouts;
  }

  if (targetSlot.exerciseId === input.newExerciseId) {
    return draftWorkouts;
  }

  const replacementExercise = catalog.find(
    (ex) => ex.id === input.newExerciseId
  );

  return draftWorkouts.map((workout) => {
    if (workout.dayNumber !== input.dayNumber) {
      return workout;
    }

    const slots = workout.slots.map((slot) => {
      if (slot.id !== input.slotId) {
        return slot;
      }
      return {
        ...slot,
        exerciseId: input.newExerciseId,
        muscleGroup:
          replacementExercise?.primaryMuscleGroup ?? slot.muscleGroup,
      };
    });

    return { ...workout, slots };
  });
}

export interface AppendExerciseSlotToDraftWorkoutInput {
  readonly dayNumber: number;
  readonly exerciseId: string;
  readonly exercises?: readonly Exercise[];
}

// Build-time slot addition: the chosen Exercise appends as a new Draft Exercise
// Slot at the end of the day with the next orderIndex, its Muscle Group from the
// Exercise's Primary Muscle Group, the standard per-Exercise Week-1 set count
// (WEEK1_SETS_PER_EXERCISE — priority drives how many Exercises a muscle gets,
// never how many sets each carries), and a Deload count from the same rounding
// rule the generator uses. Returns the input array unchanged when the day does
// not exist.
export function appendExerciseSlotToDraftWorkout(
  draftWorkouts: readonly DraftScheduledWorkout[],
  input: AppendExerciseSlotToDraftWorkoutInput
): readonly DraftScheduledWorkout[] {
  const targetWorkout = draftWorkouts.find(
    (d) => d.dayNumber === input.dayNumber
  );
  if (!targetWorkout) {
    return draftWorkouts;
  }

  const catalog = input.exercises ?? SEEDED_EXERCISES;
  const exercise = catalog.find((ex) => ex.id === input.exerciseId);
  if (!exercise) {
    throw new Error(`Unknown Exercise: ${input.exerciseId}`);
  }

  const muscleGroup = exercise.primaryMuscleGroup;
  const week1SetCount = WEEK1_SETS_PER_EXERCISE;
  const deloadSetCount = calculateDeloadSetCount(week1SetCount);
  const nextOrderIndex =
    targetWorkout.slots.reduce((max, s) => Math.max(max, s.orderIndex), 0) + 1;

  const newSlot: DraftExerciseSlot = {
    id: generateUuidV4(),
    orderIndex: nextOrderIndex,
    muscleGroup,
    exerciseId: exercise.id,
    week1SetCount,
    deloadSetCount,
  };

  return draftWorkouts.map((workout) => {
    if (workout.dayNumber !== input.dayNumber) {
      return workout;
    }
    return { ...workout, slots: [...workout.slots, newSlot] };
  });
}

export interface ReorderExerciseSlotsInDraftWorkoutInput {
  readonly dayNumber: number;
  readonly orderedSlotIds: readonly string[];
}

// Build-time slot reorder: the day's Draft Exercise Slots rearrange into the
// requested permutation with contiguous orderIndex, so the lifter's preferred
// arrangement survives Save into Today. Nothing but position changes — slot
// identity, Muscle Group, Exercise, and planned set counts stay as they were.
// Returns the input array unchanged when the day does not exist or the
// requested order already matches. Throws when the requested ids are not an
// exact permutation of the day's slots.
export function reorderExerciseSlotsInDraftWorkout(
  draftWorkouts: readonly DraftScheduledWorkout[],
  input: ReorderExerciseSlotsInDraftWorkoutInput
): readonly DraftScheduledWorkout[] {
  const targetWorkout = draftWorkouts.find(
    (d) => d.dayNumber === input.dayNumber
  );
  if (!targetWorkout) {
    return draftWorkouts;
  }

  const currentIds = targetWorkout.slots.map((s) => s.id);
  if (
    currentIds.length === input.orderedSlotIds.length &&
    currentIds.every((id, index) => id === input.orderedSlotIds[index])
  ) {
    return draftWorkouts;
  }

  if (input.orderedSlotIds.length !== targetWorkout.slots.length) {
    throw new Error(
      `orderedSlotIds must be a permutation of the day's slots (expected ${targetWorkout.slots.length}, received ${input.orderedSlotIds.length})`
    );
  }

  const slotById = new Map(targetWorkout.slots.map((s) => [s.id, s]));
  const seen = new Set<string>();
  for (const id of input.orderedSlotIds) {
    if (seen.has(id)) {
      throw new Error(`orderedSlotIds contains a duplicate slot id: ${id}`);
    }
    seen.add(id);
    if (!slotById.has(id)) {
      throw new Error(`Unknown slot id in orderedSlotIds: ${id}`);
    }
  }

  return draftWorkouts.map((workout) => {
    if (workout.dayNumber !== input.dayNumber) {
      return workout;
    }

    const slots: DraftExerciseSlot[] = input.orderedSlotIds.map((id, index) => {
      const slot = slotById.get(id);
      if (!slot) {
        throw new Error(`Unknown slot id in orderedSlotIds: ${id}`);
      }
      return {
        ...slot,
        orderIndex: index + 1,
      };
    });

    return { ...workout, slots };
  });
}

export interface CreateMaterializedMesocycleInput {
  readonly id?: string;
  readonly name: string;
  readonly workoutsPerWeek: number;
  readonly microcycleCount: number;
  readonly loadUnit: LoadUnit;
  readonly startMethod: MesocycleStartMethod;
  readonly templateId?: PrebuiltTemplateId | null;
  readonly sourceMesocycleId?: string | null;
  readonly musclePriorities: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly draftWorkouts?: readonly DraftScheduledWorkout[];
  readonly exercises?: readonly Exercise[];
  readonly equipmentProfile?: EquipmentProfile;
  readonly seededPrescriptionsByExerciseId?: Readonly<
    Record<
      string,
      { readonly targetLoad: number | null; readonly targetReps: number | null }
    >
  >;
  readonly now?: string;
}

export function createMaterializedMesocycle(
  input: CreateMaterializedMesocycleInput
): Mesocycle {
  const trimmedName = input.name.trim() || 'Hypertrophy Mesocycle';
  const budget = validateRecoveryBudget(input.musclePriorities);
  if (!budget.isWithinBudget) {
    throw new Error(
      `Muscle priorities exceed Recovery Budget (${budget.usedPoints} / ${budget.maxPoints} pts)`
    );
  }

  const rirSchedule = calculateRirSchedule(input.microcycleCount);
  const timestamp = input.now ?? new Date().toISOString();
  const mesocycleId = input.id ?? generateUuidV4();

  const initialDraft =
    input.draftWorkouts ??
    generateDraftWorkoutSchedule({
      workoutsPerWeek: input.workoutsPerWeek,
      startMethod: input.startMethod,
      templateId: input.templateId,
      musclePriorities: input.musclePriorities,
    });

  const needsAutoFill = initialDraft.some((d) =>
    d.slots.some((s) => !s.exerciseId)
  );
  const finalizedDraft = needsAutoFill
    ? autoFillExerciseSlots(initialDraft, {
        exercises: input.exercises,
        equipmentProfile: input.equipmentProfile,
      })
    : initialDraft;

  const microcycles: Microcycle[] = rirSchedule.map((rirItem) => {
    const microcycleId = generateUuidV4();

    const workouts: Workout[] = finalizedDraft.map((draftDay) => {
      const workoutId = generateUuidV4();

      const exerciseSlots: ExerciseSlot[] = draftDay.slots.map(
        (draftSlot, slotIdx) => {
          if (!draftSlot.exerciseId) {
            throw new Error(
              `Missing exerciseId for slot ${draftSlot.orderIndex} on day ${draftDay.dayNumber}`
            );
          }

          const exerciseSlotId = generateUuidV4();
          const setCount = rirItem.isDeload
            ? calculateDeloadSetCount(draftSlot.week1SetCount)
            : draftSlot.week1SetCount;

          const seeded =
            rirItem.weekNumber === 1
              ? input.seededPrescriptionsByExerciseId?.[draftSlot.exerciseId]
              : undefined;

          const setRows: SetRow[] = Array.from(
            { length: setCount },
            (_, setIdx) => ({
              id: generateUuidV4(),
              exerciseSlotId,
              setNumber: setIdx + 1,
              prescription: {
                targetRir: rirItem.targetRir,
                targetLoad: seeded?.targetLoad ?? null,
                targetReps: seeded?.targetReps ?? null,
              },
              loggedLoad: null,
              loggedReps: null,
              completed: false,
              createdAt: timestamp,
              updatedAt: timestamp,
              deletedAt: null,
            })
          );

          return {
            id: exerciseSlotId,
            workoutId,
            orderIndex: slotIdx + 1,
            muscleGroup: draftSlot.muscleGroup,
            exerciseId: draftSlot.exerciseId,
            setRows,
            biofeedback: null,
            createdAt: timestamp,
            updatedAt: timestamp,
            deletedAt: null,
          };
        }
      );

      return {
        id: workoutId,
        microcycleId,
        dayNumber: draftDay.dayNumber,
        label: draftDay.label,
        status: 'Planned',
        exerciseSlots,
        sorenessRatings: {},
        completedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };
    });

    return {
      id: microcycleId,
      mesocycleId,
      weekNumber: rirItem.weekNumber,
      targetRir: rirItem.targetRir,
      isDeload: rirItem.isDeload,
      workouts,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    };
  });

  return {
    id: mesocycleId,
    name: trimmedName,
    workoutsPerWeek: input.workoutsPerWeek,
    microcycleCount: input.microcycleCount,
    loadUnit: input.loadUnit,
    startMethod: input.startMethod,
    templateId: input.templateId ?? null,
    sourceMesocycleId: input.sourceMesocycleId ?? null,
    musclePriorities: { ...input.musclePriorities },
    status: 'Active',
    microcycles,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
}

export const buildMesocycle = createMaterializedMesocycle;

export function calculateWeeklyDirectSets(
  microcycle: Microcycle,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): Record<MuscleGroup, number> {
  const exerciseById = new Map<string, Exercise>();
  for (const ex of exercises) {
    exerciseById.set(ex.id, ex);
  }

  const directSets = {} as Record<MuscleGroup, number>;
  for (const muscle of MUSCLE_GROUPS) {
    directSets[muscle] = 0;
  }

  for (const workout of microcycle.workouts) {
    if (workout.deletedAt !== null) {
      continue;
    }
    for (const slot of workout.exerciseSlots) {
      if (slot.deletedAt !== null) {
        continue;
      }
      const activeSetCount = slot.setRows.filter(
        (sr) => sr.deletedAt === null
      ).length;

      // Direct sets count 1:1 on the Exercise's PrimaryMuscleGroup only (0 for SecondaryMuscleGroups)
      const exercise = exerciseById.get(slot.exerciseId);
      const primaryMuscle = exercise?.primaryMuscleGroup ?? slot.muscleGroup;
      directSets[primaryMuscle] += activeSetCount;
    }
  }

  return directSets;
}

export interface MatrixWorkoutCell {
  readonly workoutId: string;
  readonly weekNumber: number;
  readonly dayNumber: number;
  readonly label: string;
  readonly status: WorkoutStatus;
  readonly totalSets: number;
  readonly targetRir: number;
  readonly isDeload: boolean;
  readonly isNext: boolean;
}

export interface MatrixDayRow {
  readonly dayNumber: number;
  readonly label: string;
  readonly cells: readonly MatrixWorkoutCell[];
}

export interface MesocycleMatrixSummary {
  readonly mesocycleId: string;
  readonly completionPercentage: number;
  readonly totalWorkouts: number;
  readonly completedWorkouts: number;
  readonly nextWorkout: {
    readonly workoutId: string;
    readonly weekNumber: number;
    readonly dayNumber: number;
  } | null;
  readonly headers: readonly MicrocycleRirScheduleItem[];
  readonly rows: readonly MatrixDayRow[];
  readonly weeklyDirectSetsByWeek: Readonly<
    Record<number, Readonly<Record<MuscleGroup, number>>>
  >;
}

export function getMesocycleMatrixSummary(
  mesocycle: Mesocycle,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): MesocycleMatrixSummary {
  const orderedMicrocycles = [...mesocycle.microcycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  let totalWorkouts = 0;
  let completedWorkouts = 0;
  let nextWorkout: {
    readonly workoutId: string;
    readonly weekNumber: number;
    readonly dayNumber: number;
  } | null = null;

  const weeklyDirectSetsByWeek: Record<
    number,
    Record<MuscleGroup, number>
  > = {};

  for (const microcycle of orderedMicrocycles) {
    weeklyDirectSetsByWeek[microcycle.weekNumber] = calculateWeeklyDirectSets(
      microcycle,
      exercises
    );

    const orderedWorkouts = [...microcycle.workouts]
      .filter((w) => w.deletedAt === null)
      .sort((a, b) => a.dayNumber - b.dayNumber);

    for (const workout of orderedWorkouts) {
      totalWorkouts += 1;
      if (workout.status === 'Completed') {
        completedWorkouts += 1;
      } else if (!nextWorkout) {
        nextWorkout = {
          workoutId: workout.id,
          weekNumber: microcycle.weekNumber,
          dayNumber: workout.dayNumber,
        };
      }
    }
  }

  const headers: MicrocycleRirScheduleItem[] = orderedMicrocycles.map((m) => ({
    weekNumber: m.weekNumber,
    targetRir: m.targetRir,
    isDeload: m.isDeload,
  }));

  const rows: MatrixDayRow[] = [];
  for (let dayNum = 1; dayNum <= mesocycle.workoutsPerWeek; dayNum++) {
    const cells: MatrixWorkoutCell[] = [];
    let rowLabel = `Day ${dayNum}`;

    for (const microcycle of orderedMicrocycles) {
      const workout = microcycle.workouts.find(
        (w) => w.dayNumber === dayNum && w.deletedAt === null
      );
      if (!workout) {
        continue;
      }
      rowLabel = workout.label;
      const totalSets = workout.exerciseSlots
        .filter((s) => s.deletedAt === null)
        .reduce(
          (sum, s) =>
            sum + s.setRows.filter((sr) => sr.deletedAt === null).length,
          0
        );

      cells.push({
        workoutId: workout.id,
        weekNumber: microcycle.weekNumber,
        dayNumber: workout.dayNumber,
        label: workout.label,
        status: workout.status,
        totalSets,
        targetRir: microcycle.targetRir,
        isDeload: microcycle.isDeload,
        isNext: nextWorkout?.workoutId === workout.id,
      });
    }

    rows.push({
      dayNumber: dayNum,
      label: rowLabel,
      cells,
    });
  }

  const completionPercentage =
    totalWorkouts > 0
      ? Math.round((completedWorkouts / totalWorkouts) * 100)
      : 0;

  return {
    mesocycleId: mesocycle.id,
    completionPercentage,
    totalWorkouts,
    completedWorkouts,
    nextWorkout,
    headers,
    rows,
    weeklyDirectSetsByWeek,
  };
}

export interface ActiveOrNextWorkoutMatch {
  readonly microcycle: Microcycle;
  readonly workout: Workout;
}

export function findActiveOrNextWorkout(
  mesocycle: Mesocycle
): ActiveOrNextWorkoutMatch | null {
  if (mesocycle.deletedAt !== null) {
    return null;
  }

  const orderedMicrocycles = [...mesocycle.microcycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  // First check if any workout is currently InProgress
  for (const microcycle of orderedMicrocycles) {
    const orderedWorkouts = [...microcycle.workouts]
      .filter((w) => w.deletedAt === null)
      .sort((a, b) => a.dayNumber - b.dayNumber);

    for (const workout of orderedWorkouts) {
      if (workout.status === 'InProgress') {
        return { microcycle, workout };
      }
    }
  }

  // Otherwise return the first Planned workout in chronological order
  for (const microcycle of orderedMicrocycles) {
    const orderedWorkouts = [...microcycle.workouts]
      .filter((w) => w.deletedAt === null)
      .sort((a, b) => a.dayNumber - b.dayNumber);

    for (const workout of orderedWorkouts) {
      if (workout.status === 'Planned') {
        return { microcycle, workout };
      }
    }
  }

  return null;
}

export interface PreviousLoggedSetSummary {
  readonly setNumber: number;
  readonly loggedLoad: number;
  readonly loggedReps: number;
}

export interface PreviousExerciseSlotPerformance {
  readonly weekNumber: number;
  readonly sets: readonly PreviousLoggedSetSummary[];
}

export interface GetPreviousExerciseSlotPerformanceInput {
  readonly weekNumber: number;
  readonly dayNumber: number;
  readonly orderIndex: number;
  readonly exerciseId: string;
}

export function getPreviousExerciseSlotPerformance(
  mesocycle: Mesocycle,
  input: GetPreviousExerciseSlotPerformanceInput,
  priorMesocycles: readonly Mesocycle[] = []
): PreviousExerciseSlotPerformance | null {
  const orderedMicrocycles = [...mesocycle.microcycles]
    .filter(
      (m) =>
        m.deletedAt === null && !m.isDeload && m.weekNumber < input.weekNumber
    )
    .sort((a, b) => b.weekNumber - a.weekNumber);

  for (const microcycle of orderedMicrocycles) {
    const workout = microcycle.workouts.find(
      (w) => w.deletedAt === null && w.dayNumber === input.dayNumber
    );
    if (!workout) {
      continue;
    }

    const matchingSlot =
      workout.exerciseSlots.find(
        (s) =>
          s.deletedAt === null &&
          s.orderIndex === input.orderIndex &&
          s.exerciseId === input.exerciseId
      ) ??
      workout.exerciseSlots.find(
        (s) => s.deletedAt === null && s.exerciseId === input.exerciseId
      );

    if (!matchingSlot) {
      continue;
    }

    const completedSets = matchingSlot.setRows
      .filter(
        (sr) =>
          sr.deletedAt === null &&
          sr.loggedLoad !== null &&
          sr.loggedReps !== null
      )
      .sort((a, b) => a.setNumber - b.setNumber)
      .map((sr) => ({
        setNumber: sr.setNumber,
        loggedLoad: sr.loggedLoad as number,
        loggedReps: sr.loggedReps as number,
      }));

    if (completedSets.length > 0) {
      return {
        weekNumber: microcycle.weekNumber,
        sets: completedSets,
      };
    }
  }

  // Fallback to most recent non-deload logged performance for this exercise in prior mesocycles
  for (const priorMeso of priorMesocycles) {
    if (priorMeso.deletedAt !== null) {
      continue;
    }
    const priorMicros = [...priorMeso.microcycles]
      .filter((m) => m.deletedAt === null && !m.isDeload)
      .sort((a, b) => b.weekNumber - a.weekNumber);

    for (const micro of priorMicros) {
      for (const w of micro.workouts) {
        if (w.deletedAt !== null) continue;
        for (const slot of w.exerciseSlots) {
          if (slot.deletedAt !== null || slot.exerciseId !== input.exerciseId) {
            continue;
          }
          const completedSets = slot.setRows
            .filter(
              (sr) =>
                sr.deletedAt === null &&
                sr.loggedLoad !== null &&
                sr.loggedReps !== null
            )
            .sort((a, b) => a.setNumber - b.setNumber)
            .map((sr) => ({
              setNumber: sr.setNumber,
              loggedLoad: sr.loggedLoad as number,
              loggedReps: sr.loggedReps as number,
            }));

          if (completedSets.length > 0) {
            return {
              weekNumber: micro.weekNumber,
              sets: completedSets,
            };
          }
        }
      }
    }
  }

  return null;
}

export interface TodayExerciseSlotContext {
  readonly slot: ExerciseSlot;
  readonly exercise: Exercise | null;
  readonly primaryMuscleGroup: PrimaryMuscleGroup;
  readonly musclePriority: MusclePriority;
  readonly setRows: readonly SetRow[];
  readonly setCount: number;
  readonly prescription: Prescription;
  readonly isUnseeded: boolean;
  readonly previousPerformance: PreviousExerciseSlotPerformance | null;
  readonly needsSorenessPrompt: boolean;
  readonly sorenessRating: SorenessRating | null;
  readonly sorenessCoachingAlert: SorenessCoachingAlert | null;
  readonly needsPostExerciseBiofeedback: boolean;
  readonly postExerciseCoachingAlert: JointPainCoachingAlert | null;
}

export interface TodayWorkoutContext {
  readonly mesocycle: Mesocycle;
  readonly microcycle: Microcycle;
  readonly workout: Workout;
  readonly totalSets: number;
  readonly estimatedMinutes: number;
  readonly slots: readonly TodayExerciseSlotContext[];
}

export function getTodayWorkoutContext(
  mesocycle: Mesocycle,
  exercises: readonly Exercise[] = SEEDED_EXERCISES,
  priorMesocycles: readonly Mesocycle[] = []
): TodayWorkoutContext | null {
  const found = findActiveOrNextWorkout(mesocycle);
  if (!found) {
    return null;
  }

  const { microcycle, workout } = found;
  const exerciseMap = new Map<string, Exercise>();
  for (const ex of exercises) {
    exerciseMap.set(ex.id, ex);
  }

  const activeSlots = [...workout.exerciseSlots]
    .filter((s) => s.deletedAt === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  let totalSets = 0;

  const slots: TodayExerciseSlotContext[] = activeSlots.map((slot) => {
    const activeSetRows = [...slot.setRows]
      .filter((sr) => sr.deletedAt === null)
      .sort((a, b) => a.setNumber - b.setNumber);

    totalSets += activeSetRows.length;

    const firstRowPrescription: Prescription = activeSetRows[0]
      ?.prescription ?? {
      targetRir: microcycle.targetRir,
      targetLoad: null,
      targetReps: null,
    };

    const isUnseeded =
      firstRowPrescription.targetLoad === null &&
      firstRowPrescription.targetReps === null;

    const exercise = exerciseMap.get(slot.exerciseId) ?? null;
    const primaryMuscle = exercise?.primaryMuscleGroup ?? slot.muscleGroup;
    const musclePriority =
      mesocycle.musclePriorities[primaryMuscle] ?? 'Maintain';

    const previousPerformance = getPreviousExerciseSlotPerformance(
      mesocycle,
      {
        weekNumber: microcycle.weekNumber,
        dayNumber: workout.dayNumber,
        orderIndex: slot.orderIndex,
        exerciseId: slot.exerciseId,
      },
      priorMesocycles
    );

    return {
      slot,
      exercise,
      primaryMuscleGroup: primaryMuscle,
      musclePriority,
      setRows: activeSetRows,
      setCount: activeSetRows.length,
      prescription: firstRowPrescription,
      isUnseeded,
      previousPerformance,
      needsSorenessPrompt: needsPreExerciseSorenessPrompt(
        workout,
        slot.id,
        exercises
      ),
      sorenessRating: workout.sorenessRatings?.[primaryMuscle] ?? null,
      sorenessCoachingAlert: evaluateSorenessCoachingAlert(
        workout,
        primaryMuscle
      ),
      needsPostExerciseBiofeedback: needsPostExerciseBiofeedbackPrompt(slot),
      postExerciseCoachingAlert: evaluateJointPainCoachingAlert(
        slot.biofeedback
      ),
    };
  });

  return {
    mesocycle,
    microcycle,
    workout,
    totalSets,
    estimatedMinutes: Math.max(20, totalSets * 4),
    slots,
  };
}

export function extractSeededPrescriptionsFromMesocycles(
  priorMesocycles: readonly Mesocycle[]
): Record<
  string,
  { readonly targetLoad: number | null; readonly targetReps: number | null }
> {
  const result: Record<
    string,
    { readonly targetLoad: number | null; readonly targetReps: number | null }
  > = {};

  const orderedMesos = [...priorMesocycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const meso of orderedMesos) {
    const nonDeloadMicros = [...meso.microcycles]
      .filter((m) => m.deletedAt === null && !m.isDeload)
      .sort((a, b) => b.weekNumber - a.weekNumber);

    for (const micro of nonDeloadMicros) {
      const orderedWorkouts = [...micro.workouts]
        .filter((w) => w.deletedAt === null)
        .sort((a, b) => b.dayNumber - a.dayNumber);

      for (const workout of orderedWorkouts) {
        for (const slot of workout.exerciseSlots) {
          if (slot.deletedAt !== null || result[slot.exerciseId]) {
            continue;
          }

          const firstLoggedSet = [...slot.setRows]
            .filter(
              (sr) =>
                sr.deletedAt === null &&
                sr.completed &&
                sr.loggedLoad !== null &&
                sr.loggedReps !== null
            )
            .sort((a, b) => a.setNumber - b.setNumber)[0];

          if (firstLoggedSet) {
            result[slot.exerciseId] = {
              targetLoad: firstLoggedSet.loggedLoad,
              targetReps: firstLoggedSet.loggedReps,
            };
          }
        }
      }
    }
  }

  return result;
}

export function startWorkout(
  mesocycle: Mesocycle,
  workoutId: string,
  now?: string
): Mesocycle {
  const timestamp = now ?? new Date().toISOString();

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      const hasTarget = micro.workouts.some((w) => w.id === workoutId);
      if (!hasTarget) {
        return micro;
      }

      return {
        ...micro,
        updatedAt: timestamp,
        workouts: micro.workouts.map((workout) => {
          if (workout.id !== workoutId) {
            return workout;
          }
          return {
            ...workout,
            status: 'InProgress',
            updatedAt: timestamp,
          };
        }),
      };
    }),
  };
}

export function finishWorkout(
  mesocycle: Mesocycle,
  workoutId: string,
  now?: string
): Mesocycle {
  const timestamp = now ?? new Date().toISOString();

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      const hasTarget = micro.workouts.some((w) => w.id === workoutId);
      if (!hasTarget) {
        return micro;
      }

      return {
        ...micro,
        updatedAt: timestamp,
        workouts: micro.workouts.map((workout) => {
          if (workout.id !== workoutId) {
            return workout;
          }
          return {
            ...workout,
            status: 'Completed',
            completedAt: timestamp,
            updatedAt: timestamp,
          };
        }),
      };
    }),
  };
}

export interface SetRowPatch {
  readonly loggedLoad?: number | null;
  readonly loggedReps?: number | null;
  readonly completed?: boolean;
}

// JEF-46: which Set Rows are active and what each one logged (load, reps,
// completed flag). Saved Post-Exercise Biofeedback stays valid only while
// this is unchanged.
function activeSetRowLogState(setRows: readonly SetRow[]): string {
  return setRows
    .filter((sr) => sr.deletedAt === null)
    .map((sr) => `${sr.id}:${sr.loggedLoad}:${sr.loggedReps}:${sr.completed}`)
    .join('|');
}

// Applies a logging mutation (edit, toggle completed, add or remove a Set
// Row) to an Exercise Slot. Saved Post-Exercise Biofeedback describes the
// Set Rows as they were logged, so a mutation that changes the active rows
// clears it and Today prompts again; a no-op leaves it in place.
function applySetRowMutation(
  slot: ExerciseSlot,
  nextSetRows: readonly SetRow[],
  timestamp: string
): ExerciseSlot {
  const activeRowsChanged =
    activeSetRowLogState(slot.setRows) !== activeSetRowLogState(nextSetRows);
  return {
    ...slot,
    setRows: nextSetRows,
    biofeedback: activeRowsChanged ? null : slot.biofeedback,
    updatedAt: timestamp,
  };
}

export function updateSetRowInSlot(
  slot: ExerciseSlot,
  setRowId: string,
  patch: SetRowPatch,
  now?: string
): ExerciseSlot {
  const timestamp = now ?? new Date().toISOString();
  const activeRows = [...slot.setRows]
    .filter((sr) => sr.deletedAt === null)
    .sort((a, b) => a.setNumber - b.setNumber);

  const firstActiveId = activeRows[0]?.id;
  const targetRow = slot.setRows.find((sr) => sr.id === setRowId);
  if (!targetRow) {
    return slot;
  }

  const nextLoad =
    patch.loggedLoad !== undefined ? patch.loggedLoad : targetRow.loggedLoad;
  const nextReps =
    patch.loggedReps !== undefined ? patch.loggedReps : targetRow.loggedReps;
  const nextCompleted =
    patch.completed !== undefined ? patch.completed : targetRow.completed;

  const isTargetFirstActive = targetRow.id === firstActiveId;
  const isUnseededFirstRow =
    targetRow.prescription.targetLoad === null &&
    targetRow.prescription.targetReps === null;
  const shouldCarryForward =
    isTargetFirstActive &&
    isUnseededFirstRow &&
    nextLoad !== null &&
    nextReps !== null;

  const prevSet1Load = targetRow.loggedLoad;
  const prevSet1Reps = targetRow.loggedReps;

  const updatedRows = slot.setRows.map((sr) => {
    if (sr.id === setRowId) {
      const effectiveLoad =
        nextLoad !== null ? nextLoad : sr.prescription.targetLoad;
      const effectiveReps =
        nextReps !== null ? nextReps : sr.prescription.targetReps;

      return {
        ...sr,
        loggedLoad: patch.completed === true ? effectiveLoad : nextLoad,
        loggedReps: patch.completed === true ? effectiveReps : nextReps,
        completed: nextCompleted,
        updatedAt: timestamp,
      };
    }

    if (
      shouldCarryForward &&
      sr.deletedAt === null &&
      !sr.completed &&
      sr.prescription.targetLoad === null &&
      sr.prescription.targetReps === null
    ) {
      const isUntouchedOrSynced =
        (sr.loggedLoad === null && sr.loggedReps === null) ||
        (sr.loggedLoad === prevSet1Load && sr.loggedReps === prevSet1Reps);

      if (isUntouchedOrSynced) {
        return {
          ...sr,
          loggedLoad: nextLoad,
          loggedReps: nextReps,
          updatedAt: timestamp,
        };
      }
    }

    return sr;
  });

  return applySetRowMutation(slot, updatedRows, timestamp);
}

export function updateSetRow(
  mesocycle: Mesocycle,
  setRowId: string,
  patch: SetRowPatch,
  now?: string
): Mesocycle {
  const timestamp = now ?? new Date().toISOString();

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      let microChanged = false;
      const workouts = micro.workouts.map((workout) => {
        let workoutChanged = false;
        const exerciseSlots = workout.exerciseSlots.map((slot) => {
          if (!slot.setRows.some((sr) => sr.id === setRowId)) {
            return slot;
          }
          workoutChanged = true;
          microChanged = true;
          return updateSetRowInSlot(slot, setRowId, patch, timestamp);
        });

        return workoutChanged
          ? { ...workout, exerciseSlots, updatedAt: timestamp }
          : workout;
      });

      return microChanged
        ? { ...micro, workouts, updatedAt: timestamp }
        : micro;
    }),
  };
}

export const logSetRow = updateSetRow;
export const updateSetRowInMesocycle = updateSetRow;

export function addSetRowToSlot(
  mesocycle: Mesocycle,
  exerciseSlotId: string,
  now?: string
): Mesocycle {
  const timestamp = now ?? new Date().toISOString();

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      let microChanged = false;
      const workouts = micro.workouts.map((workout) => {
        let workoutChanged = false;
        const exerciseSlots = workout.exerciseSlots.map((slot) => {
          if (slot.id !== exerciseSlotId) {
            return slot;
          }
          workoutChanged = true;
          microChanged = true;

          const activeRows = [...slot.setRows]
            .filter((sr) => sr.deletedAt === null)
            .sort((a, b) => a.setNumber - b.setNumber);

          const lastActiveRow = activeRows[activeRows.length - 1];
          const nextSetNumber = activeRows.length + 1;

          const basePrescription: Prescription =
            lastActiveRow?.prescription ?? {
              targetRir: micro.targetRir,
              targetLoad: null,
              targetReps: null,
            };

          const latestLoggedRow = [...activeRows]
            .reverse()
            .find((sr) => sr.loggedLoad !== null || sr.loggedReps !== null);

          const defaultLoad =
            latestLoggedRow?.loggedLoad ?? basePrescription.targetLoad ?? null;
          const defaultReps =
            latestLoggedRow?.loggedReps ?? basePrescription.targetReps ?? null;

          const newRow: SetRow = {
            id: generateUuidV4(),
            exerciseSlotId: slot.id,
            setNumber: nextSetNumber,
            prescription: { ...basePrescription },
            loggedLoad: defaultLoad,
            loggedReps: defaultReps,
            completed: false,
            createdAt: timestamp,
            updatedAt: timestamp,
            deletedAt: null,
          };

          return applySetRowMutation(
            slot,
            [...slot.setRows, newRow],
            timestamp
          );
        });

        return workoutChanged
          ? { ...workout, exerciseSlots, updatedAt: timestamp }
          : workout;
      });

      return microChanged
        ? { ...micro, workouts, updatedAt: timestamp }
        : micro;
    }),
  };
}

function softDeleteSetRowAndRenumber(
  setRows: readonly SetRow[],
  targetSetRowId: string,
  timestamp: string
): SetRow[] {
  let nextSetNumber = 1;
  return setRows.map((sr) => {
    if (sr.id === targetSetRowId) {
      return {
        ...sr,
        deletedAt: timestamp,
        updatedAt: timestamp,
      };
    }
    if (sr.deletedAt !== null) {
      return sr;
    }
    const renumbered: SetRow = {
      ...sr,
      setNumber: nextSetNumber,
      updatedAt: timestamp,
    };
    nextSetNumber += 1;
    return renumbered;
  });
}

export function removeSetRowFromSlot(
  mesocycle: Mesocycle,
  exerciseSlotId: string,
  setRowId: string,
  now?: string
): Mesocycle {
  const timestamp = now ?? new Date().toISOString();

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      let microChanged = false;
      const workouts = micro.workouts.map((workout) => {
        let workoutChanged = false;
        const exerciseSlots = workout.exerciseSlots.map((slot) => {
          if (slot.id !== exerciseSlotId) {
            return slot;
          }

          const activeRows = slot.setRows.filter((sr) => sr.deletedAt === null);
          const targetRow = activeRows.find((sr) => sr.id === setRowId);
          if (!targetRow || activeRows.length <= 1) {
            return slot;
          }

          workoutChanged = true;
          microChanged = true;

          return applySetRowMutation(
            slot,
            softDeleteSetRowAndRenumber(slot.setRows, setRowId, timestamp),
            timestamp
          );
        });

        return workoutChanged
          ? { ...workout, exerciseSlots, updatedAt: timestamp }
          : workout;
      });

      return microChanged
        ? { ...micro, workouts, updatedAt: timestamp }
        : micro;
    }),
  };
}

export type ExerciseSwapScope = 'todayOnly' | 'remainingMicrocycles';

export interface SwapExerciseInSlotInput {
  readonly workoutId: string;
  readonly exerciseSlotId: string;
  readonly newExerciseId: string;
  readonly scope: ExerciseSwapScope;
  readonly historicalSeed?: {
    readonly targetLoad: number | null;
    readonly targetReps: number | null;
  };
  readonly now?: string;
}

export interface ExerciseSlotLookupContext {
  readonly microcycle: Microcycle;
  readonly workout: Workout;
  readonly slot: ExerciseSlot;
}

export function findExerciseSlotContext(
  mesocycle: Mesocycle,
  workoutId: string,
  exerciseSlotId: string
): ExerciseSlotLookupContext | null {
  for (const microcycle of mesocycle.microcycles) {
    if (microcycle.deletedAt !== null) {
      continue;
    }
    for (const workout of microcycle.workouts) {
      if (workout.deletedAt !== null || workout.id !== workoutId) {
        continue;
      }
      const slot = workout.exerciseSlots.find(
        (s) => s.deletedAt === null && s.id === exerciseSlotId
      );
      if (slot) {
        return { microcycle, workout, slot };
      }
    }
  }
  return null;
}

export function swapExerciseInSlot(
  mesocycle: Mesocycle,
  input: SwapExerciseInSlotInput
): Mesocycle {
  const timestamp = input.now ?? new Date().toISOString();
  const context = findExerciseSlotContext(
    mesocycle,
    input.workoutId,
    input.exerciseSlotId
  );

  if (!context || input.newExerciseId === context.slot.exerciseId) {
    return mesocycle;
  }

  const targetWeekNumber = context.microcycle.weekNumber;
  const targetDayNumber = context.workout.dayNumber;
  const targetOrderIndex = context.slot.orderIndex;

  const seedLoad = input.historicalSeed?.targetLoad ?? null;
  const seedReps = input.historicalSeed?.targetReps ?? null;

  const mutateSlotForNewExercise = (slot: ExerciseSlot): ExerciseSlot => ({
    ...slot,
    exerciseId: input.newExerciseId,
    updatedAt: timestamp,
    setRows: slot.setRows.map((sr) => {
      if (sr.deletedAt !== null) {
        return sr;
      }
      return {
        ...sr,
        prescription: {
          targetRir: sr.prescription.targetRir,
          targetLoad: seedLoad,
          targetReps: seedReps,
        },
        loggedLoad: null,
        loggedReps: null,
        completed: false,
        updatedAt: timestamp,
      };
    }),
  });

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      if (
        input.scope === 'todayOnly' &&
        micro.weekNumber !== targetWeekNumber
      ) {
        return micro;
      }
      if (
        input.scope === 'remainingMicrocycles' &&
        micro.weekNumber < targetWeekNumber!
      ) {
        return micro;
      }

      let microChanged = false;
      const workouts = micro.workouts.map((workout) => {
        if (input.scope === 'todayOnly') {
          if (workout.id !== input.workoutId) {
            return workout;
          }
        } else {
          if (
            workout.dayNumber !== targetDayNumber ||
            workout.status === 'Completed'
          ) {
            return workout;
          }
        }

        let workoutChanged = false;
        const exerciseSlots = workout.exerciseSlots.map((slot) => {
          const isMatch =
            input.scope === 'todayOnly'
              ? slot.id === input.exerciseSlotId
              : slot.id === input.exerciseSlotId ||
                slot.orderIndex === targetOrderIndex;

          if (!isMatch || slot.deletedAt !== null) {
            return slot;
          }

          workoutChanged = true;
          microChanged = true;
          return mutateSlotForNewExercise(slot);
        });

        return workoutChanged
          ? { ...workout, exerciseSlots, updatedAt: timestamp }
          : workout;
      });

      return microChanged
        ? { ...micro, workouts, updatedAt: timestamp }
        : micro;
    }),
  };
}

function resolveSlotPrimaryMuscleGroup(
  slot: ExerciseSlot,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): PrimaryMuscleGroup {
  const found = exercises.find((ex) => ex.id === slot.exerciseId);
  return found?.primaryMuscleGroup ?? slot.muscleGroup;
}

export function needsPreExerciseSorenessPrompt(
  workout: Workout,
  exerciseSlotId: string,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): boolean {
  if (workout.deletedAt !== null) {
    return false;
  }

  const activeSlots = [...workout.exerciseSlots]
    .filter((s) => s.deletedAt === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const targetSlot = activeSlots.find((s) => s.id === exerciseSlotId);
  if (!targetSlot) {
    return false;
  }

  const primaryMuscle = resolveSlotPrimaryMuscleGroup(targetSlot, exercises);
  if (workout.sorenessRatings?.[primaryMuscle] !== undefined) {
    return false;
  }

  const slotsForMuscle = activeSlots.filter(
    (s) => resolveSlotPrimaryMuscleGroup(s, exercises) === primaryMuscle
  );
  if (slotsForMuscle.length === 0 || slotsForMuscle[0].id !== exerciseSlotId) {
    return false;
  }

  const anySetCompletedForMuscle = slotsForMuscle.some((s) =>
    s.setRows.some((sr) => sr.deletedAt === null && sr.completed)
  );

  return !anySetCompletedForMuscle;
}

export interface LogPreExerciseSorenessInput {
  readonly workoutId: string;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly soreness: SorenessRating;
  readonly now?: string;
}

export function logPreExerciseSoreness(
  mesocycle: Mesocycle,
  input: LogPreExerciseSorenessInput
): Mesocycle {
  const timestamp = input.now ?? new Date().toISOString();

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      if (!micro.workouts.some((w) => w.id === input.workoutId)) {
        return micro;
      }

      return {
        ...micro,
        updatedAt: timestamp,
        workouts: micro.workouts.map((workout) => {
          if (workout.id !== input.workoutId) {
            return workout;
          }

          return {
            ...workout,
            sorenessRatings: {
              ...(workout.sorenessRatings ?? {}),
              [input.muscleGroup]: input.soreness,
            },
            updatedAt: timestamp,
          };
        }),
      };
    }),
  };
}

export interface SorenessCoachingAlert {
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly soreness: SorenessRating;
  readonly recommendedSetReduction: number;
  readonly message: string;
}

export function evaluateSorenessCoachingAlert(
  workoutOrSoreness: Workout | SorenessRating,
  muscleGroup: PrimaryMuscleGroup
): SorenessCoachingAlert | null {
  const soreness: SorenessRating | undefined =
    typeof workoutOrSoreness === 'number'
      ? workoutOrSoreness
      : workoutOrSoreness.sorenessRatings?.[muscleGroup];

  if (soreness !== 4) {
    return null;
  }

  return {
    muscleGroup,
    soreness: 4,
    recommendedSetReduction: 1,
    message: `${muscleGroup} is still sore today (4/4). Consider reducing working sets by 1 set per slot in today's workout to aid recovery.`,
  };
}

export interface ApplySorenessSetReductionInput {
  readonly workoutId: string;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exercises?: readonly Exercise[];
  readonly now?: string;
}

export function applySorenessSetReduction(
  mesocycle: Mesocycle,
  input: ApplySorenessSetReductionInput
): Mesocycle {
  const timestamp = input.now ?? new Date().toISOString();
  const catalog = input.exercises ?? SEEDED_EXERCISES;

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      if (!micro.workouts.some((w) => w.id === input.workoutId)) {
        return micro;
      }

      return {
        ...micro,
        updatedAt: timestamp,
        workouts: micro.workouts.map((workout) => {
          if (workout.id !== input.workoutId) {
            return workout;
          }

          let workoutChanged = false;
          const exerciseSlots = workout.exerciseSlots.map((slot) => {
            if (slot.deletedAt !== null) {
              return slot;
            }
            const primaryMuscle = resolveSlotPrimaryMuscleGroup(slot, catalog);
            if (primaryMuscle !== input.muscleGroup) {
              return slot;
            }

            const activeRows = [...slot.setRows]
              .filter((sr) => sr.deletedAt === null)
              .sort((a, b) => a.setNumber - b.setNumber);

            if (activeRows.length <= 1) {
              return slot;
            }

            const lastUncompletedRow = [...activeRows]
              .reverse()
              .find((sr) => !sr.completed);

            if (!lastUncompletedRow) {
              return slot;
            }

            workoutChanged = true;
            return {
              ...slot,
              setRows: softDeleteSetRowAndRenumber(
                slot.setRows,
                lastUncompletedRow.id,
                timestamp
              ),
              updatedAt: timestamp,
            };
          });

          return workoutChanged
            ? { ...workout, exerciseSlots, updatedAt: timestamp }
            : workout;
        }),
      };
    }),
  };
}

export function needsPostExerciseBiofeedbackPrompt(
  slot: ExerciseSlot
): boolean {
  if (slot.deletedAt !== null) {
    return false;
  }
  if (slot.biofeedback !== null && slot.biofeedback !== undefined) {
    return false;
  }

  const activeRows = slot.setRows.filter((sr) => sr.deletedAt === null);
  if (activeRows.length === 0) {
    return false;
  }

  return activeRows.every((sr) => sr.completed);
}

// JEF-41 / JEF-46: a Set Row is logged — it counts toward the Week N+1
// Prescription and needs no skipped-sets confirmation — only when it is
// completed with weight and reps. A 0 load counts (bodyweight); a blank
// complete or an uncompleted Set Row does not.
export function isLoggedSetRow(setRow: SetRow): boolean {
  return (
    setRow.completed && setRow.loggedLoad !== null && setRow.loggedReps !== null
  );
}

// JEF-46: an Exercise Slot owes Post-Exercise Biofeedback before its Workout
// can be finished when Today's inline prompt asks for it (every active Set
// Row completed, nothing saved), and also once any Set Row is logged — so an
// edit that cleared a saved rating cannot end in an unrated Workout. A Slot
// with nothing logged owes nothing: it keeps its prior Prescription.
function needsPostExerciseBiofeedbackBeforeFinish(slot: ExerciseSlot): boolean {
  if (needsPostExerciseBiofeedbackPrompt(slot)) {
    return true;
  }
  return (
    (slot.biofeedback === null || slot.biofeedback === undefined) &&
    slot.setRows.some((sr) => sr.deletedAt === null && isLoggedSetRow(sr))
  );
}

// JEF-46: what Today must resolve before a Workout can be finished. Both
// Today surfaces consult the same gate so they behave identically.
export interface SkippedSetGroup {
  readonly exerciseSlotId: string;
  readonly exerciseName: string;
  readonly setNumbers: readonly number[];
}

export type WorkoutFinishGate =
  | {
      readonly outcome: 'Blocked';
      readonly pendingBiofeedbackSlots: readonly ExerciseSlot[];
      readonly message: string;
    }
  | {
      readonly outcome: 'NeedsSkippedConfirmation';
      readonly skippedSets: readonly SkippedSetGroup[];
      readonly message: string;
    }
  | { readonly outcome: 'Ready' };

function describeSetNumbers(setNumbers: readonly number[]): string {
  const label = setNumbers.length === 1 ? 'set' : 'sets';
  return `${label} ${setNumbers.join(', ')}`;
}

export function evaluateWorkoutFinishGate(
  workout: Workout,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): WorkoutFinishGate {
  const activeSlots = [...workout.exerciseSlots]
    .filter((slot) => slot.deletedAt === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const exerciseNameOf = (slot: ExerciseSlot): string =>
    exercises.find((ex) => ex.id === slot.exerciseId)?.name ??
    'an assigned Exercise';

  // Saving Post-Exercise Biofeedback is the autoregulation engine's trigger,
  // so it gates first.
  const pendingBiofeedbackSlots = activeSlots.filter(
    needsPostExerciseBiofeedbackBeforeFinish
  );
  if (pendingBiofeedbackSlots.length > 0) {
    return {
      outcome: 'Blocked',
      pendingBiofeedbackSlots,
      message: `Finish is blocked until Post-Exercise Biofeedback is saved for: ${pendingBiofeedbackSlots.map(exerciseNameOf).join(', ')}.`,
    };
  }

  const skippedSets: SkippedSetGroup[] = [];
  for (const slot of activeSlots) {
    const setNumbers = [...slot.setRows]
      .filter((sr) => sr.deletedAt === null)
      .sort((a, b) => a.setNumber - b.setNumber)
      .filter((sr) => !isLoggedSetRow(sr))
      .map((sr) => sr.setNumber);
    if (setNumbers.length > 0) {
      skippedSets.push({
        exerciseSlotId: slot.id,
        exerciseName: exerciseNameOf(slot),
        setNumbers,
      });
    }
  }
  if (skippedSets.length > 0) {
    return {
      outcome: 'NeedsSkippedConfirmation',
      skippedSets,
      message: `These sets have no weight or reps, or aren't marked done. They'll be logged as skipped and won't count toward next week: ${skippedSets
        .map(
          (group) =>
            `${group.exerciseName} — ${describeSetNumbers(group.setNumbers)}`
        )
        .join('; ')}.`,
    };
  }

  return { outcome: 'Ready' };
}

export type JointPainRecommendedAction = 'SwapExercise' | 'ReduceLoadAndSets';

export interface JointPainCoachingAlert {
  readonly jointPain: JointPainRating;
  readonly recommendedActions: readonly JointPainRecommendedAction[];
  readonly message: string;
}

export function evaluateJointPainCoachingAlert(
  biofeedbackOrJointPain:
    ExerciseBiofeedback | JointPainRating | null | undefined
): JointPainCoachingAlert | null {
  if (biofeedbackOrJointPain === null || biofeedbackOrJointPain === undefined) {
    return null;
  }

  const jointPain =
    typeof biofeedbackOrJointPain === 'number'
      ? biofeedbackOrJointPain
      : biofeedbackOrJointPain.jointPain;

  if (jointPain !== 2) {
    return null;
  }

  return {
    jointPain: 2,
    recommendedActions: ['SwapExercise', 'ReduceLoadAndSets'],
    message:
      'Severe joint pain (2/2) reported. Protect your joints by swapping this Exercise or reducing next week’s load and working sets.',
  };
}

export type ProgressionDecisionType =
  | 'StepUpLoad'
  | 'StepUpReps'
  | 'HoldSteady'
  | 'ReduceLoadForJointPain'
  | 'Deload';

export interface LoadAndRepProgressionInput {
  readonly workingLoad: number | null;
  readonly workingReps: number | null;
  readonly targetLoad?: number | null;
  readonly targetReps?: number | null;
  readonly minLoadIncrement: number;
  readonly nextWeekTargetRir: number;
  readonly isNextWeekDeload?: boolean;
  readonly jointPain?: JointPainRating;
  readonly workload?: WorkloadRating;
  readonly targetRepsAchieved?: boolean;
}

export interface NextWeekPrescriptionResult extends Prescription {
  readonly targetRir: number;
  readonly targetLoad: number | null;
  readonly targetReps: number | null;
  readonly decision: ProgressionDecisionType;
  readonly incrementRatio: number | null;
}

export const MAX_LOAD_STEP_UP_RATIO = 0.075;

export function computeLoadAndRepProgression(
  input: LoadAndRepProgressionInput
): NextWeekPrescriptionResult {
  const workingLoad = input.workingLoad ?? input.targetLoad ?? null;
  const workingReps = input.workingReps ?? input.targetReps ?? null;

  if (workingLoad === null || workingReps === null) {
    return {
      targetRir: input.nextWeekTargetRir,
      targetLoad: workingLoad,
      targetReps: workingReps,
      decision: input.isNextWeekDeload ? 'Deload' : 'HoldSteady',
      incrementRatio: null,
    };
  }

  const jointPain = input.jointPain ?? 0;
  const workload = input.workload ?? 2;
  const increment = Math.max(0, input.minLoadIncrement);
  const incrementRatio = workingLoad > 0 ? increment / workingLoad : null;

  if (jointPain === 2) {
    const reducedLoad =
      workingLoad > 0
        ? Number(Math.max(0, workingLoad - increment).toFixed(4))
        : 0;
    const baseReps = input.targetReps ?? workingReps;
    return {
      targetRir: input.nextWeekTargetRir,
      targetLoad: reducedLoad,
      targetReps: Math.min(workingReps, baseReps),
      decision: 'ReduceLoadForJointPain',
      incrementRatio,
    };
  }

  if (input.isNextWeekDeload) {
    return {
      targetRir: input.nextWeekTargetRir,
      targetLoad: workingLoad,
      targetReps: workingReps,
      decision: 'Deload',
      incrementRatio,
    };
  }

  const targetRepsAchieved =
    input.targetRepsAchieved !== undefined
      ? input.targetRepsAchieved
      : input.targetReps !== null && input.targetReps !== undefined
        ? workingReps >= input.targetReps
        : workingReps > 0;

  if (!targetRepsAchieved || workload === 4) {
    return {
      targetRir: input.nextWeekTargetRir,
      targetLoad: input.targetLoad ?? workingLoad,
      targetReps: input.targetReps ?? workingReps,
      decision: 'HoldSteady',
      incrementRatio,
    };
  }

  if (
    workingLoad > 0 &&
    incrementRatio !== null &&
    incrementRatio <= MAX_LOAD_STEP_UP_RATIO + 1e-9
  ) {
    return {
      targetRir: input.nextWeekTargetRir,
      targetLoad: Number((workingLoad + increment).toFixed(4)),
      targetReps: workingReps,
      decision: 'StepUpLoad',
      incrementRatio,
    };
  }

  return {
    targetRir: input.nextWeekTargetRir,
    targetLoad: workingLoad,
    targetReps: workingReps + 1,
    decision: 'StepUpReps',
    incrementRatio,
  };
}

export const calculateNextWeekPrescription = computeLoadAndRepProgression;

export type VolumeSetDelta = -1 | 0 | 1 | 2;

export interface CalculateVolumeSetDeltaInput {
  readonly musclePriority: MusclePriority;
  readonly soreness?: SorenessRating | null;
  readonly jointPain: JointPainRating;
  readonly pump: PumpRating;
  readonly workload: WorkloadRating;
  readonly targetRepsAchieved?: boolean;
  readonly currentWeeklyDirectSets?: number;
  readonly mrv?: number;
}

export function calculateVolumeSetDelta(
  input: CalculateVolumeSetDeltaInput
): VolumeSetDelta {
  const soreness = input.soreness ?? 2;
  const targetRepsAchieved = input.targetRepsAchieved ?? true;

  // Safety / overreaching reduction (-1):
  // Severe joint pain, still sore today, excessive workload, or missed target reps
  if (
    input.jointPain === 2 ||
    soreness === 4 ||
    input.workload === 4 ||
    !targetRepsAchieved
  ) {
    return -1;
  }

  // Maintain priority never adds volume; keeps volume steady (0) unless reduction (-1) was triggered above
  if (input.musclePriority === 'Maintain') {
    return 0;
  }

  // Mild joint pain or pushed-to-limits workload holds volume steady (0)
  if (input.jointPain === 1 || input.workload === 3) {
    return 0;
  }

  // Healed just on time (soreness === 3) with amazing pump (pump === 3) holds volume steady (0)
  if (soreness === 3 && input.pump === 3) {
    return 0;
  }

  // Last-resort additions: volume only grows on clear under-stimulation
  // (low pump + easy workload) with low soreness as the recovery permission
  // slip. Adequate stimulus (pump >= 2 with workload >= 2) holds volume and
  // progresses load/reps instead — sets are expensive (~4 min each), so they
  // are the last lever, not the default. jointPain is 0 here (1 holds above,
  // 2 reduces above) and target reps were achieved (a miss reduces above).
  const tripleOnes = soreness === 1 && input.pump === 1 && input.workload === 1;
  if (tripleOnes) {
    return input.musclePriority === 'Emphasize' ? 2 : 1;
  }

  const lowStimulus = input.pump === 1 && input.workload <= 2 && soreness <= 2;
  if (lowStimulus && input.musclePriority === 'Emphasize') {
    return 1;
  }

  return 0;
}

export interface SubmitPostExerciseBiofeedbackInput {
  readonly workoutId: string;
  readonly exerciseSlotId: string;
  readonly biofeedback: ExerciseBiofeedback;
  readonly exercises?: readonly Exercise[];
  readonly now?: string;
}

export interface AutoregulationForecast {
  readonly nextWeekNumber: number;
  readonly isNextWeekDeload: boolean;
  readonly setDelta: VolumeSetDelta;
  readonly currentSetCount: number;
  readonly nextSetCount: number;
  readonly nextPrescription: NextWeekPrescriptionResult;
  readonly coachingAlert: JointPainCoachingAlert | null;
}

function findLatestSorenessForMuscle(
  mesocycle: Mesocycle,
  upToWeekNumber: number,
  currentWorkout: Workout,
  muscleGroup: PrimaryMuscleGroup
): SorenessRating {
  const todayRating = currentWorkout.sorenessRatings?.[muscleGroup];
  if (todayRating !== undefined) {
    return todayRating;
  }

  const orderedMicros = [...mesocycle.microcycles]
    .filter((m) => m.deletedAt === null && m.weekNumber <= upToWeekNumber)
    .sort((a, b) => b.weekNumber - a.weekNumber);

  for (const micro of orderedMicros) {
    const orderedWorkouts = [...micro.workouts]
      .filter((w) => w.deletedAt === null)
      .sort((a, b) => b.dayNumber - a.dayNumber);

    for (const w of orderedWorkouts) {
      const rating = w.sorenessRatings?.[muscleGroup];
      if (rating !== undefined) {
        return rating;
      }
    }
  }

  return 2;
}

function adjustSlotSetRowsToTargetCount(
  slot: ExerciseSlot,
  targetSetCount: number,
  nextPrescription: Prescription,
  timestamp: string
): ExerciseSlot {
  const safeTargetCount = Math.max(1, targetSetCount);
  const activeRows = [...slot.setRows]
    .filter((sr) => sr.deletedAt === null)
    .sort((a, b) => a.setNumber - b.setNumber);
  const deletedRows = slot.setRows.filter((sr) => sr.deletedAt !== null);

  let nextActiveRows: SetRow[];
  const newlySoftDeletedRows: SetRow[] = [];

  if (activeRows.length === safeTargetCount) {
    nextActiveRows = activeRows.map((sr, idx) => ({
      ...sr,
      setNumber: idx + 1,
      prescription: { ...nextPrescription },
      updatedAt: timestamp,
    }));
  } else if (activeRows.length < safeTargetCount) {
    const updatedExisting = activeRows.map((sr, idx) => ({
      ...sr,
      setNumber: idx + 1,
      prescription: { ...nextPrescription },
      updatedAt: timestamp,
    }));
    const toAddCount = safeTargetCount - activeRows.length;
    const addedRows: SetRow[] = Array.from({ length: toAddCount }, (_, i) => ({
      id: generateUuidV4(),
      exerciseSlotId: slot.id,
      setNumber: activeRows.length + i + 1,
      prescription: { ...nextPrescription },
      loggedLoad: null,
      loggedReps: null,
      completed: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    }));
    nextActiveRows = [...updatedExisting, ...addedRows];
  } else {
    const kept = activeRows.slice(0, safeTargetCount).map((sr, idx) => ({
      ...sr,
      setNumber: idx + 1,
      prescription: { ...nextPrescription },
      updatedAt: timestamp,
    }));
    const excess = activeRows.slice(safeTargetCount).map((sr) => ({
      ...sr,
      deletedAt: timestamp,
      updatedAt: timestamp,
    }));
    nextActiveRows = kept;
    newlySoftDeletedRows.push(...excess);
  }

  return {
    ...slot,
    setRows: [...nextActiveRows, ...deletedRows, ...newlySoftDeletedRows],
    updatedAt: timestamp,
  };
}

export function previewNextWeekAutoregulation(
  mesocycle: Mesocycle,
  input: SubmitPostExerciseBiofeedbackInput
): AutoregulationForecast | null {
  const catalog = input.exercises ?? SEEDED_EXERCISES;
  const context = findExerciseSlotContext(
    mesocycle,
    input.workoutId,
    input.exerciseSlotId
  );

  if (!context) {
    return null;
  }

  const {
    microcycle: currentMicro,
    workout: currentWorkout,
    slot: currentSlot,
  } = context;

  const nextMicro =
    mesocycle.microcycles.find(
      (m) =>
        m.deletedAt === null && m.weekNumber === currentMicro.weekNumber + 1
    ) ?? null;

  const nextWeekNumber = nextMicro
    ? nextMicro.weekNumber
    : currentMicro.weekNumber + 1;
  const isNextWeekDeload = nextMicro ? nextMicro.isDeload : false;
  const nextWeekTargetRir = nextMicro
    ? nextMicro.targetRir
    : currentMicro.targetRir;

  const exercise =
    catalog.find((ex) => ex.id === currentSlot.exerciseId) ?? null;
  const primaryMuscle = exercise?.primaryMuscleGroup ?? currentSlot.muscleGroup;
  const minLoadIncrement = exercise?.minLoadIncrement ?? 5;
  const musclePriority =
    mesocycle.musclePriorities[primaryMuscle] ?? 'Maintain';

  const activeRows = [...currentSlot.setRows]
    .filter((sr) => sr.deletedAt === null)
    .sort((a, b) => a.setNumber - b.setNumber);
  const currentSetCount = Math.max(1, activeRows.length);

  // JEF-41 + grilling Q1: Week N+1 prescribes per Exercise Slot the sets actually
  // completed in Week N (completed with weight/reps; 0 load counts), replacing
  // the static frozen count. Missed/unstarted (zero logged) keeps the prior
  // prescription. Clamped to at least one set.
  const completedSetCount = activeRows.filter(isLoggedSetRow).length;
  const hasLoggedTraining = completedSetCount > 0;
  const loggedBaselineSetCount = Math.max(1, completedSetCount);
  const baselineSetCount = hasLoggedTraining
    ? loggedBaselineSetCount
    : currentSetCount;

  const completedRows = activeRows.filter(isLoggedSetRow);
  const loggedRows =
    completedRows.length > 0
      ? completedRows
      : activeRows.filter(
          (sr) => sr.loggedLoad !== null && sr.loggedReps !== null
        );
  const representativeRow = loggedRows[0] ?? activeRows[0];

  const workingLoad =
    representativeRow?.loggedLoad ??
    representativeRow?.prescription.targetLoad ??
    null;
  const workingReps =
    representativeRow?.loggedReps ??
    representativeRow?.prescription.targetReps ??
    null;
  const prescribedTargetLoad =
    representativeRow?.prescription.targetLoad ?? null;
  const prescribedTargetReps =
    representativeRow?.prescription.targetReps ?? null;

  const targetRepsAchieved =
    workingReps === null
      ? false
      : prescribedTargetReps === null
        ? workingReps > 0
        : workingReps >= prescribedTargetReps;

  const soreness = findLatestSorenessForMuscle(
    mesocycle,
    currentMicro.weekNumber,
    currentWorkout,
    primaryMuscle
  );

  const nextPrescription = computeLoadAndRepProgression({
    workingLoad,
    workingReps,
    targetLoad: prescribedTargetLoad,
    targetReps: prescribedTargetReps,
    minLoadIncrement,
    nextWeekTargetRir,
    isNextWeekDeload,
    jointPain: input.biofeedback.jointPain,
    workload: input.biofeedback.workload,
    targetRepsAchieved,
  });

  const setDelta: VolumeSetDelta = isNextWeekDeload
    ? 0
    : !hasLoggedTraining
      ? 0
      : calculateVolumeSetDelta({
          musclePriority,
          soreness,
          jointPain: input.biofeedback.jointPain,
          pump: input.biofeedback.pump,
          workload: input.biofeedback.workload,
          targetRepsAchieved,
        });

  const nextSetCount = isNextWeekDeload
    ? calculateDeloadSetCount(baselineSetCount)
    : Math.max(1, baselineSetCount + setDelta);

  const coachingAlert = evaluateJointPainCoachingAlert(input.biofeedback);

  return {
    nextWeekNumber,
    isNextWeekDeload,
    setDelta,
    currentSetCount,
    nextSetCount,
    nextPrescription,
    coachingAlert,
  };
}

export function submitPostExerciseBiofeedback(
  mesocycle: Mesocycle,
  input: SubmitPostExerciseBiofeedbackInput
): Mesocycle {
  const timestamp = input.now ?? new Date().toISOString();
  const context = findExerciseSlotContext(
    mesocycle,
    input.workoutId,
    input.exerciseSlotId
  );
  const forecast = previewNextWeekAutoregulation(mesocycle, input);
  if (!context || !forecast) {
    return mesocycle;
  }

  const currentWeekNumber = context.microcycle.weekNumber;
  const currentDayNumber = context.workout.dayNumber;
  const currentOrderIndex = context.slot.orderIndex;
  const currentExerciseId = context.slot.exerciseId;

  return {
    ...mesocycle,
    updatedAt: timestamp,
    microcycles: mesocycle.microcycles.map((micro) => {
      if (micro.deletedAt !== null) {
        return micro;
      }

      // 1. Current Week W: save post-exercise biofeedback on the completed ExerciseSlot
      if (micro.weekNumber === currentWeekNumber) {
        return {
          ...micro,
          updatedAt: timestamp,
          workouts: micro.workouts.map((workout) => {
            if (workout.id !== input.workoutId) {
              return workout;
            }
            return {
              ...workout,
              updatedAt: timestamp,
              exerciseSlots: workout.exerciseSlots.map((slot) => {
                if (slot.id !== input.exerciseSlotId) {
                  return slot;
                }
                return {
                  ...slot,
                  biofeedback: {
                    jointPain: input.biofeedback.jointPain,
                    pump: input.biofeedback.pump,
                    workload: input.biofeedback.workload,
                  },
                  updatedAt: timestamp,
                };
              }),
            };
          }),
        };
      }

      // 2. Week W+1: immediately persist autoregulated SetRow count and load/rep Prescription
      if (micro.weekNumber === currentWeekNumber + 1) {
        let microChanged = false;
        const workouts = micro.workouts.map((workout) => {
          if (
            workout.deletedAt !== null ||
            workout.dayNumber !== currentDayNumber ||
            workout.status === 'Completed'
          ) {
            return workout;
          }

          let workoutChanged = false;
          const exerciseSlots = workout.exerciseSlots.map((slot) => {
            const isMatch =
              slot.deletedAt === null &&
              (slot.orderIndex === currentOrderIndex ||
                slot.exerciseId === currentExerciseId);

            if (!isMatch || slot.orderIndex !== currentOrderIndex) {
              return slot;
            }

            workoutChanged = true;
            microChanged = true;
            return adjustSlotSetRowsToTargetCount(
              slot,
              forecast.nextSetCount,
              {
                targetRir: micro.targetRir,
                targetLoad: forecast.nextPrescription.targetLoad,
                targetReps: forecast.nextPrescription.targetReps,
              },
              timestamp
            );
          });

          return workoutChanged
            ? { ...workout, exerciseSlots, updatedAt: timestamp }
            : workout;
        });

        return microChanged
          ? { ...micro, workouts, updatedAt: timestamp }
          : micro;
      }

      // 3. Final Deload Week (if later than W+1): keep Deload prescription seeded from latest progression at ~50% set count
      if (micro.isDeload && micro.weekNumber > currentWeekNumber + 1) {
        let microChanged = false;
        const deloadSetCount = calculateDeloadSetCount(forecast.nextSetCount);

        const workouts = micro.workouts.map((workout) => {
          if (
            workout.deletedAt !== null ||
            workout.dayNumber !== currentDayNumber ||
            workout.status === 'Completed'
          ) {
            return workout;
          }

          let workoutChanged = false;
          const exerciseSlots = workout.exerciseSlots.map((slot) => {
            if (
              slot.deletedAt !== null ||
              slot.orderIndex !== currentOrderIndex
            ) {
              return slot;
            }

            workoutChanged = true;
            microChanged = true;
            return adjustSlotSetRowsToTargetCount(
              slot,
              deloadSetCount,
              {
                targetRir: micro.targetRir,
                targetLoad: forecast.nextPrescription.targetLoad,
                targetReps: forecast.nextPrescription.targetReps,
              },
              timestamp
            );
          });

          return workoutChanged
            ? { ...workout, exerciseSlots, updatedAt: timestamp }
            : workout;
        });

        return microChanged
          ? { ...micro, workouts, updatedAt: timestamp }
          : micro;
      }

      return micro;
    }),
  };
}

export const applyExerciseSlotAutoregulation = submitPostExerciseBiofeedback;

export type VolumeLandmarkZone =
  'BelowMV' | 'MV_to_MEV' | 'MEV_to_MAV' | 'MAV_to_MRV' | 'AboveMRV';

export interface MuscleGroupVolumeLandmarkAnalyticsItem {
  readonly muscleGroup: MuscleGroup;
  readonly musclePriority: MusclePriority;
  readonly landmarks: VolumeLandmarks;
  readonly scheduledDirectSets: number;
  readonly completedDirectSets: number;
  readonly scheduledVolumeZone: VolumeLandmarkZone;
  readonly completedVolumeZone: VolumeLandmarkZone;
}

export interface MicrocycleVolumeLandmarksReport {
  readonly mesocycleId: string;
  readonly weekNumber: number;
  readonly targetRir: number;
  readonly isDeload: boolean;
  readonly items: readonly MuscleGroupVolumeLandmarkAnalyticsItem[];
  readonly byMuscleGroup: Readonly<
    Record<MuscleGroup, MuscleGroupVolumeLandmarkAnalyticsItem>
  >;
}

export function classifyVolumeLandmarkZone(
  directSets: number,
  landmarks: VolumeLandmarks
): VolumeLandmarkZone {
  if (directSets > landmarks.mrv) {
    return 'AboveMRV';
  }
  if (directSets >= landmarks.mav) {
    return 'MAV_to_MRV';
  }
  if (directSets >= landmarks.mev) {
    return 'MEV_to_MAV';
  }
  if (directSets >= landmarks.mv) {
    return 'MV_to_MEV';
  }
  return 'BelowMV';
}

export function calculateVolumeLandmarkAnalytics(
  mesocycle: Mesocycle,
  weekNumber?: number,
  exercises: readonly Exercise[] = SEEDED_EXERCISES,
  landmarksMap: Readonly<
    Record<MuscleGroup, VolumeLandmarks>
  > = DEFAULT_VOLUME_LANDMARKS
): MicrocycleVolumeLandmarksReport {
  const orderedMicrocycles = [...mesocycle.microcycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  const activeMatch = findActiveOrNextWorkout(mesocycle);
  const resolvedWeekNumber =
    weekNumber ??
    activeMatch?.microcycle.weekNumber ??
    orderedMicrocycles[orderedMicrocycles.length - 1]?.weekNumber ??
    1;

  const targetMicro =
    orderedMicrocycles.find((m) => m.weekNumber === resolvedWeekNumber) ??
    orderedMicrocycles[0];

  const exerciseById = new Map<string, Exercise>();
  for (const ex of exercises) {
    exerciseById.set(ex.id, ex);
  }

  const scheduledCounts = {} as Record<MuscleGroup, number>;
  const completedCounts = {} as Record<MuscleGroup, number>;
  for (const muscle of MUSCLE_GROUPS) {
    scheduledCounts[muscle] = 0;
    completedCounts[muscle] = 0;
  }

  if (targetMicro) {
    for (const workout of targetMicro.workouts) {
      if (workout.deletedAt !== null) {
        continue;
      }
      for (const slot of workout.exerciseSlots) {
        if (slot.deletedAt !== null) {
          continue;
        }
        const activeRows = slot.setRows.filter((sr) => sr.deletedAt === null);
        const completedRows = activeRows.filter((sr) => sr.completed);

        // Strictly 1:1 direct-set accounting on PrimaryMuscleGroup only (0 for SecondaryMuscleGroups)
        const exercise = exerciseById.get(slot.exerciseId);
        const primaryMuscle = exercise?.primaryMuscleGroup ?? slot.muscleGroup;

        scheduledCounts[primaryMuscle] += activeRows.length;
        completedCounts[primaryMuscle] += completedRows.length;
      }
    }
  }

  const items: MuscleGroupVolumeLandmarkAnalyticsItem[] = [];
  const byMuscleGroup = {} as Record<
    MuscleGroup,
    MuscleGroupVolumeLandmarkAnalyticsItem
  >;

  for (const muscle of MUSCLE_GROUPS) {
    const priority = mesocycle.musclePriorities[muscle] ?? 'Maintain';
    const landmarks = landmarksMap[muscle];
    const scheduledDirectSets = scheduledCounts[muscle];
    const completedDirectSets = completedCounts[muscle];

    const item: MuscleGroupVolumeLandmarkAnalyticsItem = {
      muscleGroup: muscle,
      musclePriority: priority,
      landmarks,
      scheduledDirectSets,
      completedDirectSets,
      scheduledVolumeZone: classifyVolumeLandmarkZone(
        scheduledDirectSets,
        landmarks
      ),
      completedVolumeZone: classifyVolumeLandmarkZone(
        completedDirectSets,
        landmarks
      ),
    };

    items.push(item);
    byMuscleGroup[muscle] = item;
  }

  return {
    mesocycleId: mesocycle.id,
    weekNumber: targetMicro?.weekNumber ?? resolvedWeekNumber,
    targetRir: targetMicro?.targetRir ?? 3,
    isDeload: targetMicro?.isDeload ?? false,
    items,
    byMuscleGroup,
  };
}

export const getMicrocycleVolumeLandmarksReport =
  calculateVolumeLandmarkAnalytics;

export function calculateEstimated1RM(load: number, reps: number): number {
  if (load <= 0 || reps <= 0) {
    return 0;
  }
  return Number((load * (1 + reps / 30)).toFixed(2));
}

export interface ExerciseWeekProgressionSummary {
  readonly weekNumber: number;
  readonly isDeload: boolean;
  readonly targetRir: number;
  readonly workingLoad: number | null;
  readonly workingReps: number | null;
  readonly prescribedLoad: number | null;
  readonly prescribedReps: number | null;
  readonly completedSetCount: number;
  readonly scheduledSetCount: number;
  readonly estimated1RM: number | null;
}

export interface ExerciseProgressionAnalyticsItem {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly primaryMuscleGroup: PrimaryMuscleGroup;
  readonly equipmentType: string;
  readonly weeks: readonly ExerciseWeekProgressionSummary[];
  readonly baselineEstimated1RM: number | null;
  readonly latestEstimated1RM: number | null;
  readonly bestEstimated1RM: number | null;
  readonly e1RMDelta: number | null;
}

export function calculateExerciseProgressionAnalytics(
  mesocycle: Mesocycle,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): ExerciseProgressionAnalyticsItem[] {
  const exerciseMap = new Map<string, Exercise>();
  for (const ex of exercises) {
    exerciseMap.set(ex.id, ex);
  }

  const orderedMicros = [...mesocycle.microcycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  const exerciseIdsOrdered: string[] = [];
  const seenIds = new Set<string>();

  for (const micro of orderedMicros) {
    const orderedWorkouts = [...micro.workouts]
      .filter((w) => w.deletedAt === null)
      .sort((a, b) => a.dayNumber - b.dayNumber);
    for (const workout of orderedWorkouts) {
      const orderedSlots = [...workout.exerciseSlots]
        .filter((s) => s.deletedAt === null)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      for (const slot of orderedSlots) {
        if (!seenIds.has(slot.exerciseId)) {
          seenIds.add(slot.exerciseId);
          exerciseIdsOrdered.push(slot.exerciseId);
        }
      }
    }
  }

  return exerciseIdsOrdered.map((exerciseId) => {
    const exercise = exerciseMap.get(exerciseId);
    const exerciseName = exercise?.name ?? exerciseId;
    const primaryMuscleGroup: PrimaryMuscleGroup =
      exercise?.primaryMuscleGroup ?? 'Chest';
    const equipmentType = exercise?.equipmentType ?? 'Barbell';

    const weeks: ExerciseWeekProgressionSummary[] = orderedMicros.map(
      (micro) => {
        let scheduledSetCount = 0;
        let completedSetCount = 0;
        let workingLoad: number | null = null;
        let workingReps: number | null = null;
        let prescribedLoad: number | null = null;
        let prescribedReps: number | null = null;
        let bestE1rmForWeek: number | null = null;

        for (const workout of micro.workouts) {
          if (workout.deletedAt !== null) continue;
          for (const slot of workout.exerciseSlots) {
            if (slot.deletedAt !== null || slot.exerciseId !== exerciseId) {
              continue;
            }
            const activeRows = [...slot.setRows]
              .filter((sr) => sr.deletedAt === null)
              .sort((a, b) => a.setNumber - b.setNumber);

            scheduledSetCount += activeRows.length;

            if (
              prescribedLoad === null &&
              activeRows[0]?.prescription.targetLoad !== null &&
              activeRows[0]?.prescription.targetLoad !== undefined
            ) {
              prescribedLoad = activeRows[0].prescription.targetLoad;
              prescribedReps = activeRows[0].prescription.targetReps;
            }

            for (const sr of activeRows) {
              if (
                sr.completed &&
                sr.loggedLoad !== null &&
                sr.loggedReps !== null
              ) {
                completedSetCount += 1;
                const e1rm = calculateEstimated1RM(
                  sr.loggedLoad,
                  sr.loggedReps
                );
                if (bestE1rmForWeek === null || e1rm > bestE1rmForWeek) {
                  bestE1rmForWeek = e1rm;
                  workingLoad = sr.loggedLoad;
                  workingReps = sr.loggedReps;
                }
              }
            }
          }
        }

        return {
          weekNumber: micro.weekNumber,
          isDeload: micro.isDeload,
          targetRir: micro.targetRir,
          workingLoad,
          workingReps,
          prescribedLoad,
          prescribedReps,
          completedSetCount,
          scheduledSetCount,
          estimated1RM: bestE1rmForWeek,
        };
      }
    );

    const loggedWeeks = weeks.filter((w) => w.estimated1RM !== null);
    const baselineEstimated1RM = loggedWeeks[0]?.estimated1RM ?? null;
    const latestEstimated1RM =
      loggedWeeks[loggedWeeks.length - 1]?.estimated1RM ?? null;
    const bestEstimated1RM =
      loggedWeeks.length > 0
        ? Math.max(...loggedWeeks.map((w) => w.estimated1RM as number))
        : null;
    const e1RMDelta =
      baselineEstimated1RM !== null && latestEstimated1RM !== null
        ? Number((latestEstimated1RM - baselineEstimated1RM).toFixed(2))
        : null;

    return {
      exerciseId,
      exerciseName,
      primaryMuscleGroup,
      equipmentType,
      weeks,
      baselineEstimated1RM,
      latestEstimated1RM,
      bestEstimated1RM,
      e1RMDelta,
    };
  });
}

export interface ExerciseHistoricalPerformanceEntry {
  readonly mesocycleId: string;
  readonly mesocycleName: string;
  readonly weekNumber: number;
  readonly dayNumber: number;
  readonly workoutLabel: string;
  readonly isDeload: boolean;
  readonly workingLoad: number;
  readonly workingReps: number;
  readonly completedSets: number;
  readonly estimated1RM: number;
  readonly sets: readonly PreviousLoggedSetSummary[];
}

export interface ExerciseHistoricalPerformanceReport {
  readonly exerciseId: string;
  readonly totalCompletedSets: number;
  readonly personalBest1RM: number | null;
  readonly entries: readonly ExerciseHistoricalPerformanceEntry[];
}

export function getExerciseHistoricalPerformance(
  mesocycles: readonly Mesocycle[],
  exerciseId: string
): ExerciseHistoricalPerformanceReport {
  const orderedMesos = [...mesocycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const entries: ExerciseHistoricalPerformanceEntry[] = [];
  let totalCompletedSets = 0;
  let personalBest1RM: number | null = null;

  for (const meso of orderedMesos) {
    const orderedMicros = [...meso.microcycles]
      .filter((m) => m.deletedAt === null)
      .sort((a, b) => a.weekNumber - b.weekNumber);

    for (const micro of orderedMicros) {
      const orderedWorkouts = [...micro.workouts]
        .filter((w) => w.deletedAt === null)
        .sort((a, b) => a.dayNumber - b.dayNumber);

      for (const workout of orderedWorkouts) {
        for (const slot of workout.exerciseSlots) {
          if (slot.deletedAt !== null || slot.exerciseId !== exerciseId) {
            continue;
          }

          const completedRows = [...slot.setRows]
            .filter(
              (sr) =>
                sr.deletedAt === null &&
                sr.completed &&
                sr.loggedLoad !== null &&
                sr.loggedReps !== null
            )
            .sort((a, b) => a.setNumber - b.setNumber);

          if (completedRows.length === 0) {
            continue;
          }

          totalCompletedSets += completedRows.length;

          let bestRow = completedRows[0];
          let bestE1rm = calculateEstimated1RM(
            bestRow.loggedLoad as number,
            bestRow.loggedReps as number
          );

          const sets: PreviousLoggedSetSummary[] = completedRows.map((sr) => {
            const load = sr.loggedLoad as number;
            const reps = sr.loggedReps as number;
            const e1rm = calculateEstimated1RM(load, reps);
            if (e1rm > bestE1rm) {
              bestE1rm = e1rm;
              bestRow = sr;
            }
            return {
              setNumber: sr.setNumber,
              loggedLoad: load,
              loggedReps: reps,
            };
          });

          if (personalBest1RM === null || bestE1rm > personalBest1RM) {
            personalBest1RM = bestE1rm;
          }

          entries.push({
            mesocycleId: meso.id,
            mesocycleName: meso.name,
            weekNumber: micro.weekNumber,
            dayNumber: workout.dayNumber,
            workoutLabel: workout.label,
            isDeload: micro.isDeload,
            workingLoad: bestRow.loggedLoad as number,
            workingReps: bestRow.loggedReps as number,
            completedSets: completedRows.length,
            estimated1RM: bestE1rm,
            sets,
          });
        }
      }
    }
  }

  return {
    exerciseId,
    totalCompletedSets,
    personalBest1RM,
    entries,
  };
}

export interface MuscleGroupBiofeedbackTrendItem {
  readonly muscleGroup: MuscleGroup;
  readonly musclePriority: MusclePriority;
  readonly sorenessSampleCount: number;
  readonly exerciseSampleCount: number;
  readonly averageSoreness: number | null;
  readonly averagePump: number | null;
  readonly averageWorkload: number | null;
  readonly averageJointPain: number | null;
}

export interface MesocycleBiofeedbackTrendsReport {
  readonly mesocycleId: string;
  readonly items: readonly MuscleGroupBiofeedbackTrendItem[];
  readonly byMuscleGroup: Readonly<
    Record<MuscleGroup, MuscleGroupBiofeedbackTrendItem>
  >;
}

export function calculateBiofeedbackTrends(
  mesocycle: Mesocycle,
  exercises: readonly Exercise[] = SEEDED_EXERCISES
): MesocycleBiofeedbackTrendsReport {
  const exerciseMap = new Map<string, Exercise>();
  for (const ex of exercises) {
    exerciseMap.set(ex.id, ex);
  }

  const sorenessSums = {} as Record<
    MuscleGroup,
    { sum: number; count: number }
  >;
  const muscleBioSums = {} as Record<
    MuscleGroup,
    {
      jointPainSum: number;
      pumpSum: number;
      workloadSum: number;
      count: number;
    }
  >;

  for (const muscle of MUSCLE_GROUPS) {
    sorenessSums[muscle] = { sum: 0, count: 0 };
    muscleBioSums[muscle] = {
      jointPainSum: 0,
      pumpSum: 0,
      workloadSum: 0,
      count: 0,
    };
  }

  for (const micro of mesocycle.microcycles) {
    if (micro.deletedAt !== null) continue;
    for (const workout of micro.workouts) {
      if (workout.deletedAt !== null) continue;

      if (workout.sorenessRatings) {
        for (const muscle of MUSCLE_GROUPS) {
          const rating = workout.sorenessRatings[muscle];
          if (rating !== undefined && rating !== null) {
            sorenessSums[muscle].sum += rating;
            sorenessSums[muscle].count += 1;
          }
        }
      }

      for (const slot of workout.exerciseSlots) {
        if (slot.deletedAt !== null || !slot.biofeedback) {
          continue;
        }
        const ex = exerciseMap.get(slot.exerciseId);
        const primaryMuscle = ex?.primaryMuscleGroup ?? slot.muscleGroup;

        muscleBioSums[primaryMuscle].jointPainSum += slot.biofeedback.jointPain;
        muscleBioSums[primaryMuscle].pumpSum += slot.biofeedback.pump;
        muscleBioSums[primaryMuscle].workloadSum += slot.biofeedback.workload;
        muscleBioSums[primaryMuscle].count += 1;
      }
    }
  }

  const items: MuscleGroupBiofeedbackTrendItem[] = [];
  const byMuscleGroup = {} as Record<
    MuscleGroup,
    MuscleGroupBiofeedbackTrendItem
  >;

  for (const muscle of MUSCLE_GROUPS) {
    const s = sorenessSums[muscle];
    const b = muscleBioSums[muscle];
    const item: MuscleGroupBiofeedbackTrendItem = {
      muscleGroup: muscle,
      musclePriority: mesocycle.musclePriorities[muscle] ?? 'Maintain',
      sorenessSampleCount: s.count,
      exerciseSampleCount: b.count,
      averageSoreness:
        s.count > 0 ? Number((s.sum / s.count).toFixed(2)) : null,
      averagePump:
        b.count > 0 ? Number((b.pumpSum / b.count).toFixed(2)) : null,
      averageWorkload:
        b.count > 0 ? Number((b.workloadSum / b.count).toFixed(2)) : null,
      averageJointPain:
        b.count > 0 ? Number((b.jointPainSum / b.count).toFixed(2)) : null,
    };
    items.push(item);
    byMuscleGroup[muscle] = item;
  }

  return {
    mesocycleId: mesocycle.id,
    items,
    byMuscleGroup,
  };
}

export const getMuscleGroupBiofeedbackSummary = calculateBiofeedbackTrends;

export interface RolloverMesocycleOptions {
  readonly id?: string;
  readonly name?: string;
  readonly workoutsPerWeek?: number;
  readonly microcycleCount?: number;
  readonly loadUnit?: LoadUnit;
  readonly templateId?: PrebuiltTemplateId | null;
  readonly musclePriorities?: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly draftWorkouts?: readonly DraftScheduledWorkout[];
  readonly exercises?: readonly Exercise[];
  readonly equipmentProfile?: EquipmentProfile;
  readonly priorMesocycles?: readonly Mesocycle[];
  readonly volumeLandmarks?: Readonly<Record<MuscleGroup, VolumeLandmarks>>;
  readonly now?: string;
}

export interface RolloverMesocycleResult {
  readonly completedSourceMesocycle: Mesocycle;
  readonly nextMesocycle: Mesocycle;
  readonly seededPrescriptionsByExerciseId: Readonly<
    Record<
      string,
      { readonly targetLoad: number | null; readonly targetReps: number | null }
    >
  >;
}

export function extractClonedDraftScheduleFromMesocycle(
  sourceMesocycle: Mesocycle,
  musclePriorities?: Readonly<Record<MuscleGroup, MusclePriority>>,
  volumeLandmarks: Readonly<
    Record<MuscleGroup, VolumeLandmarks>
  > = DEFAULT_VOLUME_LANDMARKS
): DraftScheduledWorkout[] {
  const effectivePriorities =
    musclePriorities ?? sourceMesocycle.musclePriorities;
  const nonDeloadMicros = [...sourceMesocycle.microcycles]
    .filter((m) => m.deletedAt === null && !m.isDeload)
    .sort((a, b) => b.weekNumber - a.weekNumber);

  const latestAccumulationMicro =
    nonDeloadMicros[0] ??
    [...sourceMesocycle.microcycles]
      .filter((m) => m.deletedAt === null)
      .sort((a, b) => a.weekNumber - b.weekNumber)[0];

  if (!latestAccumulationMicro) {
    return generateDraftWorkoutSchedule({
      workoutsPerWeek: sourceMesocycle.workoutsPerWeek,
      startMethod: 'ClonePreviousMesocycle',
      templateId: sourceMesocycle.templateId,
      musclePriorities: effectivePriorities,
      volumeLandmarks,
    });
  }

  const orderedWorkouts = [...latestAccumulationMicro.workouts]
    .filter((w) => w.deletedAt === null)
    .sort((a, b) => a.dayNumber - b.dayNumber);

  // Count total slots per MuscleGroup across the microcycle so Week 1 starting sets
  // reset cleanly to the new block's starting Volume Landmarks (MV for Maintain, MEV for Grow/Emphasize)
  const slotsPerMuscle = {} as Record<MuscleGroup, number>;
  const cursorPerMuscle = {} as Record<MuscleGroup, number>;
  for (const muscle of MUSCLE_GROUPS) {
    slotsPerMuscle[muscle] = 0;
    cursorPerMuscle[muscle] = 0;
  }

  for (const workout of orderedWorkouts) {
    for (const slot of workout.exerciseSlots) {
      if (slot.deletedAt === null) {
        slotsPerMuscle[slot.muscleGroup] += 1;
      }
    }
  }

  return orderedWorkouts.map((workout) => {
    const activeSlots = [...workout.exerciseSlots]
      .filter((s) => s.deletedAt === null)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    const draftSlots: DraftExerciseSlot[] = activeSlots.map((slot, idx) => {
      const muscle = slot.muscleGroup;
      const priority = effectivePriorities[muscle] ?? 'Maintain';
      const targetWeeklySets = getWeek1TargetDirectSets(
        muscle,
        priority,
        volumeLandmarks
      );
      const totalSlotsForMuscle = Math.max(1, slotsPerMuscle[muscle]);
      const slotIndexForMuscle = cursorPerMuscle[muscle];
      cursorPerMuscle[muscle] += 1;

      const baseSets = Math.floor(targetWeeklySets / totalSlotsForMuscle);
      const remainder = targetWeeklySets % totalSlotsForMuscle;
      const computedSetCount = Math.max(
        1,
        baseSets + (slotIndexForMuscle < remainder ? 1 : 0)
      );

      return {
        id: `cloned-day-${workout.dayNumber}-slot-${idx + 1}`,
        orderIndex: idx + 1,
        muscleGroup: slot.muscleGroup,
        exerciseId: slot.exerciseId,
        week1SetCount: computedSetCount,
        deloadSetCount: calculateDeloadSetCount(computedSetCount),
      };
    });

    return {
      dayNumber: workout.dayNumber,
      label: workout.label,
      slots: draftSlots,
    };
  });
}

function deriveNextMesocycleName(sourceName: string): string {
  const trimmed = sourceName.trim();
  const blockMatch = trimmed.match(/^(.*#\s*)(\d+)(.*)$/);
  if (blockMatch) {
    const nextNum = Number(blockMatch[2]) + 1;
    return `${blockMatch[1]}${nextNum}${blockMatch[3]}`;
  }
  return `${trimmed} (Rollover)`;
}

export function rolloverMesocycle(
  sourceMesocycle: Mesocycle,
  options: RolloverMesocycleOptions = {}
): RolloverMesocycleResult {
  const timestamp = options.now ?? new Date().toISOString();
  const completedSourceMesocycle: Mesocycle = {
    ...sourceMesocycle,
    status: 'Completed',
    updatedAt: timestamp,
  };

  const historyList: readonly Mesocycle[] = [
    completedSourceMesocycle,
    ...(options.priorMesocycles ?? []),
  ];
  const seededPrescriptionsByExerciseId =
    extractSeededPrescriptionsFromMesocycles(historyList);

  const musclePriorities =
    options.musclePriorities ?? sourceMesocycle.musclePriorities;
  const workoutsPerWeek =
    options.workoutsPerWeek ?? sourceMesocycle.workoutsPerWeek;
  const microcycleCount =
    options.microcycleCount ?? sourceMesocycle.microcycleCount;
  const loadUnit = options.loadUnit ?? sourceMesocycle.loadUnit;
  const templateId =
    options.templateId !== undefined
      ? options.templateId
      : (sourceMesocycle.templateId ?? null);

  const draftWorkouts =
    options.draftWorkouts ??
    (workoutsPerWeek === sourceMesocycle.workoutsPerWeek
      ? extractClonedDraftScheduleFromMesocycle(
          sourceMesocycle,
          musclePriorities,
          options.volumeLandmarks
        )
      : undefined);

  const nextMesocycle = createMaterializedMesocycle({
    id: options.id,
    name: options.name ?? deriveNextMesocycleName(sourceMesocycle.name),
    workoutsPerWeek,
    microcycleCount,
    loadUnit,
    startMethod: 'ClonePreviousMesocycle',
    templateId,
    sourceMesocycleId: sourceMesocycle.id,
    musclePriorities,
    draftWorkouts,
    exercises: options.exercises,
    equipmentProfile: options.equipmentProfile,
    seededPrescriptionsByExerciseId,
    now: timestamp,
  });

  return {
    completedSourceMesocycle,
    nextMesocycle,
    seededPrescriptionsByExerciseId,
  };
}

export function cloneMesocycleWithRollover(
  sourceMesocycle: Mesocycle,
  options: RolloverMesocycleOptions = {}
): Mesocycle {
  return rolloverMesocycle(sourceMesocycle, options).nextMesocycle;
}
