import { Exercise, SEEDED_EXERCISES } from './catalog';
import {
  EquipmentProfile,
  filterExercises,
  generateUuidV4,
} from './exercises';
import {
  DEFAULT_VOLUME_LANDMARKS,
  MUSCLE_GROUPS,
  MuscleGroup,
  MusclePriority,
  PrimaryMuscleGroup,
  VolumeLandmarks,
} from './types';

export type LoadUnit = 'lbs' | 'kg';

export const PREBUILT_TEMPLATE_IDS = [
  'FullBody',
  'UpperLower',
  'PushPullLegs',
] as const;

export type PrebuiltTemplateId = (typeof PREBUILT_TEMPLATE_IDS)[number];

export type MesocycleStartMethod =
  | 'CustomPriorities'
  | 'PrebuiltTemplate'
  | 'ClonePreviousMesocycle';

export type MesocycleStatus = 'Active' | 'Completed';
export type WorkoutStatus = 'Planned' | 'InProgress' | 'Completed';

export type SorenessRating = 1 | 2 | 3 | 4;
export type JointPainRating = 0 | 1 | 2;
export type PumpRating = 1 | 2 | 3;
export type WorkloadRating = 1 | 2 | 3 | 4;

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

export interface PrebuiltSplitDayTemplate {
  readonly label: string;
  readonly focusMuscles: readonly MuscleGroup[];
}

export interface PrebuiltSplitTemplate {
  readonly id: PrebuiltTemplateId;
  readonly name: string;
  readonly description: string;
  readonly recommendedWorkoutsPerWeek: number;
  readonly defaultMusclePriorities: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly dayTemplatesByFrequency: Readonly<
    Record<number, readonly PrebuiltSplitDayTemplate[]>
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
    dayTemplatesByFrequency: {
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
    dayTemplatesByFrequency: {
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
    dayTemplatesByFrequency: {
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
  const landmarks = landmarksMap[muscleGroup];
  if (priority === 'Maintain') {
    return landmarks.mv;
  }
  return landmarks.mev;
}

export interface DraftExerciseSlot {
  readonly id: string;
  readonly orderIndex: number;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseId: string | null;
  readonly week1SetCount: number;
  readonly deloadSetCount: number;
}

export interface DraftWorkoutDay {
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

function getSplitDayTemplates(
  workoutsPerWeek: number,
  templateId?: PrebuiltTemplateId | null
): readonly PrebuiltSplitDayTemplate[] {
  const resolvedId: PrebuiltTemplateId =
    templateId ??
    (workoutsPerWeek <= 3
      ? 'FullBody'
      : workoutsPerWeek === 4
      ? 'UpperLower'
      : 'PushPullLegs');
  const template = getPrebuiltSplitTemplate(resolvedId);
  return (
    template.dayTemplatesByFrequency[workoutsPerWeek] ??
    template.dayTemplatesByFrequency[4]
  );
}

export function generateDraftWorkoutSchedule(
  input: GenerateDraftScheduleInput
): DraftWorkoutDay[] {
  if (
    !Number.isInteger(input.workoutsPerWeek) ||
    input.workoutsPerWeek < 2 ||
    input.workoutsPerWeek > 6
  ) {
    throw new Error('workoutsPerWeek must be an integer between 2 and 6');
  }

  const landmarksMap = input.volumeLandmarks ?? DEFAULT_VOLUME_LANDMARKS;
  const dayTemplates = getSplitDayTemplates(
    input.workoutsPerWeek,
    input.templateId
  );

  const daySlots: {
    muscleGroup: PrimaryMuscleGroup;
    week1SetCount: number;
  }[][] = dayTemplates.map(() => []);

  for (const muscle of MUSCLE_GROUPS) {
    const priority = input.musclePriorities[muscle] ?? 'Maintain';
    const targetSets = getWeek1TargetDirectSets(muscle, priority, landmarksMap);
    if (targetSets <= 0) {
      continue;
    }

    const eligibleDayIndices: number[] = [];
    dayTemplates.forEach((dt, idx) => {
      if (dt.focusMuscles.includes(muscle)) {
        eligibleDayIndices.push(idx);
      }
    });
    if (eligibleDayIndices.length === 0) {
      dayTemplates.forEach((_, idx) => eligibleDayIndices.push(idx));
    }

    const desiredSlotCount = Math.min(
      targetSets,
      targetSets >= 8
        ? Math.min(Math.max(2, eligibleDayIndices.length), 3)
        : targetSets >= 4
        ? Math.min(2, eligibleDayIndices.length)
        : 1
    );

    const baseSets = Math.floor(targetSets / desiredSlotCount);
    const remainder = targetSets % desiredSlotCount;

    for (let s = 0; s < desiredSlotCount; s++) {
      const setCount = baseSets + (s < remainder ? 1 : 0);
      const dayIdx = eligibleDayIndices[s % eligibleDayIndices.length];
      daySlots[dayIdx].push({
        muscleGroup: muscle,
        week1SetCount: setCount,
      });
    }
  }

  return dayTemplates.map((dt, dayIndex) => {
    const slotsForDay = daySlots[dayIndex];
    const draftSlots: DraftExerciseSlot[] = slotsForDay.map((slot, idx) => ({
      id: `draft-day-${dayIndex + 1}-slot-${idx + 1}`,
      orderIndex: idx + 1,
      muscleGroup: slot.muscleGroup,
      exerciseId: null,
      week1SetCount: slot.week1SetCount,
      deloadSetCount: Math.max(1, Math.floor(slot.week1SetCount / 2)),
    }));

    return {
      dayNumber: dayIndex + 1,
      label: dt.label,
      slots: draftSlots,
    };
  });
}

export interface AutoFillExerciseSlotsOptions {
  readonly exercises?: readonly Exercise[];
  readonly equipmentProfile?: EquipmentProfile;
}

export function autoFillExerciseSlots(
  draftDays: readonly DraftWorkoutDay[],
  options: AutoFillExerciseSlotsOptions = {}
): DraftWorkoutDay[] {
  const catalog = options.exercises ?? SEEDED_EXERCISES;
  const muscleUsageCounter = new Map<PrimaryMuscleGroup, number>();

  return draftDays.map((day) => {
    const usedIdsInDay = new Set<string>();

    const filledSlots = day.slots.map((slot) => {
      const candidates = filterExercises(catalog, {
        primaryMuscleGroup: slot.muscleGroup,
        equipmentProfile: options.equipmentProfile,
      });

      if (candidates.length === 0) {
        const fallbackCandidates = filterExercises(catalog, {
          primaryMuscleGroup: slot.muscleGroup,
        });
        const fallbackId = fallbackCandidates[0]?.id ?? null;
        if (fallbackId) {
          usedIdsInDay.add(fallbackId);
        }
        return {
          ...slot,
          exerciseId: fallbackId,
        };
      }

      const startCursor = muscleUsageCounter.get(slot.muscleGroup) ?? 0;
      let chosen: Exercise | null = null;

      for (let offset = 0; offset < candidates.length; offset++) {
        const candidate = candidates[(startCursor + offset) % candidates.length];
        if (!usedIdsInDay.has(candidate.id)) {
          chosen = candidate;
          muscleUsageCounter.set(slot.muscleGroup, startCursor + offset + 1);
          break;
        }
      }

      if (!chosen) {
        chosen = candidates[startCursor % candidates.length];
        muscleUsageCounter.set(slot.muscleGroup, startCursor + 1);
      }

      usedIdsInDay.add(chosen.id);

      return {
        ...slot,
        exerciseId: chosen.id,
      };
    });

    return {
      ...day,
      slots: filledSlots,
    };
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
  readonly draftWorkouts?: readonly DraftWorkoutDay[];
  readonly exercises?: readonly Exercise[];
  readonly equipmentProfile?: EquipmentProfile;
  readonly seededPrescriptionsByExerciseId?: Readonly<
    Record<string, { readonly targetLoad: number | null; readonly targetReps: number | null }>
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
            ? Math.max(1, Math.floor(draftSlot.week1SetCount / 2))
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

  const weeklyDirectSetsByWeek: Record<number, Record<MuscleGroup, number>> = {};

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
        m.deletedAt === null &&
        !m.isDeload &&
        m.weekNumber < input.weekNumber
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
  readonly musclePriority: MusclePriority;
  readonly setRows: readonly SetRow[];
  readonly setCount: number;
  readonly prescription: Prescription;
  readonly isUnseeded: boolean;
  readonly previousPerformance: PreviousExerciseSlotPerformance | null;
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

    const firstRowPrescription: Prescription = activeSetRows[0]?.prescription ?? {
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
      musclePriority,
      setRows: activeSetRows,
      setCount: activeSetRows.length,
      prescription: firstRowPrescription,
      isUnseeded,
      previousPerformance,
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

  return {
    ...slot,
    setRows: updatedRows,
    updatedAt: timestamp,
  };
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

          const basePrescription: Prescription = lastActiveRow?.prescription ?? {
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

          return {
            ...slot,
            setRows: [...slot.setRows, newRow],
            updatedAt: timestamp,
          };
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

          let nextSetNumber = 1;
          const nextRows = slot.setRows.map((sr) => {
            if (sr.id === setRowId) {
              return {
                ...sr,
                deletedAt: timestamp,
                updatedAt: timestamp,
              };
            }
            if (sr.deletedAt !== null) {
              return sr;
            }
            const renumbered = {
              ...sr,
              setNumber: nextSetNumber,
              updatedAt: timestamp,
            };
            nextSetNumber += 1;
            return renumbered;
          });

          return {
            ...slot,
            setRows: nextRows,
            updatedAt: timestamp,
          };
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

export function swapExerciseInSlot(
  mesocycle: Mesocycle,
  input: SwapExerciseInSlotInput
): Mesocycle {
  const timestamp = input.now ?? new Date().toISOString();

  let targetWeekNumber: number | null = null;
  let targetDayNumber: number | null = null;
  let targetOrderIndex: number | null = null;

  for (const micro of mesocycle.microcycles) {
    for (const workout of micro.workouts) {
      if (workout.id === input.workoutId) {
        const slot = workout.exerciseSlots.find(
          (s) => s.id === input.exerciseSlotId
        );
        if (slot) {
          targetWeekNumber = micro.weekNumber;
          targetDayNumber = workout.dayNumber;
          targetOrderIndex = slot.orderIndex;
        }
      }
    }
  }

  if (
    targetWeekNumber === null ||
    targetDayNumber === null ||
    targetOrderIndex === null
  ) {
    return mesocycle;
  }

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
      if (input.scope === 'todayOnly' && micro.weekNumber !== targetWeekNumber) {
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
