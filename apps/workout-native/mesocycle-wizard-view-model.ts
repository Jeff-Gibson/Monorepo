import {
  calculateMuscleVolumeTrajectory,
  DraftScheduledWorkout,
  EquipmentType,
  Exercise,
  getPrebuiltSplitTemplate,
  LoadUnit,
  Mesocycle,
  MesocycleStartMethod,
  MesocycleStatus,
  MUSCLE_GROUPS,
  MuscleGroup,
  MusclePriority,
  PREBUILT_TEMPLATE_IDS,
  PrebuiltTemplateId,
  PrimaryMuscleGroup,
  RecoveryBudgetValidationResult,
} from '@monorepo/workout-domain';
import {
  findUnfilledSlots,
  MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX,
  MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN,
  MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MAX,
  MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MIN,
  MesocycleBuilderStepId,
  MesocycleBuilderStructureValidation,
} from './mesocycle-builder-engine';

/**
 * Pure view-model mappers for the Mesocycles tab: the overview subview and
 * the New Mesocycle wizard (Setup, Recovery Budget, and Slots). Every
 * function here turns engine or repository output into
 * render-ready data — no React Native, no state: the
 * mesocycle-builder-engine owns all wizard state and this module only
 * shapes what the screen draws.
 */

export interface MesocycleOverviewCard {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly status: MesocycleStatus;
}

export interface MesocycleTabOverview {
  readonly hasMesocycles: boolean;
  readonly cards: readonly MesocycleOverviewCard[];
  /**
   * The most recently created Mesocycle, offered as the Clone Previous
   * source. Null while no Mesocycle exists — the wizard hides the Clone
   * Previous choice card entirely in that case.
   */
  readonly cloneSourceMesocycle: Mesocycle | null;
}

export function getMesocycleOverview(
  mesocycles: readonly Mesocycle[]
): MesocycleTabOverview {
  const cards = mesocycles.map((mesocycle) => ({
    id: mesocycle.id,
    name: mesocycle.name,
    summary: `${mesocycle.microcycleCount} Weeks • ${mesocycle.workoutsPerWeek} Days / Week`,
    status: mesocycle.status,
  }));

  // mesocycleRepository.findAll() already orders newest-first; compare
  // createdAt anyway so the Clone source stays correct regardless of the
  // incoming order. Ties keep the earlier array position.
  let cloneSourceMesocycle: Mesocycle | null = null;
  for (const mesocycle of mesocycles) {
    if (
      cloneSourceMesocycle === null ||
      mesocycle.createdAt > cloneSourceMesocycle.createdAt
    ) {
      cloneSourceMesocycle = mesocycle;
    }
  }

  return {
    hasMesocycles: mesocycles.length > 0,
    cards,
    cloneSourceMesocycle,
  };
}

/**
 * What the screen hands to startMesocycleBuilder when a choice card is
 * tapped — the discriminated rest of StartMesocycleBuilderInput (the
 * screen adds the structure name, Exercise catalog, and Equipment
 * Profile).
 */
export type SetupChoiceSelection =
  | {
      readonly startMethod: 'PrebuiltTemplate';
      readonly templateId: PrebuiltTemplateId;
    }
  | { readonly startMethod: 'CustomPriorities' }
  | {
      readonly startMethod: 'ClonePreviousMesocycle';
      readonly sourceMesocycle: Mesocycle;
    };

export interface SetupChoiceCard {
  readonly key: MesocycleStartMethod;
  readonly title: string;
  readonly subtitle: string;
  readonly isSelected: boolean;
  readonly selection: SetupChoiceSelection;
}

export interface SetupChoiceCardsInput {
  readonly startMethod: MesocycleStartMethod;
  readonly templateId: PrebuiltTemplateId | null;
  readonly cloneSourceMesocycle: Mesocycle | null;
}

export function getSetupChoiceCards(
  input: SetupChoiceCardsInput
): readonly SetupChoiceCard[] {
  // The engine always holds a templateId for the Prebuilt start method; a
  // null one only occurs before the first start, where the first template
  // is the default pick.
  const templateId = input.templateId ?? PREBUILT_TEMPLATE_IDS[0];
  const template = getPrebuiltSplitTemplate(templateId);

  const cards: SetupChoiceCard[] = [
    {
      key: 'PrebuiltTemplate',
      title: 'Prebuilt Template',
      subtitle: `${template.recommendedWorkoutsPerWeek}-Day ${template.name} Split`,
      isSelected: input.startMethod === 'PrebuiltTemplate',
      selection: { startMethod: 'PrebuiltTemplate', templateId },
    },
    {
      key: 'CustomPriorities',
      title: 'Custom Muscle Priorities',
      subtitle: 'Assign Emphasize, Grow, or Maintain',
      isSelected: input.startMethod === 'CustomPriorities',
      selection: { startMethod: 'CustomPriorities' },
    },
  ];

  if (input.cloneSourceMesocycle !== null) {
    cards.push({
      key: 'ClonePreviousMesocycle',
      title: 'Clone Previous with Rollover',
      subtitle: `Carry forward loads from ${input.cloneSourceMesocycle.name}`,
      isSelected: input.startMethod === 'ClonePreviousMesocycle',
      selection: {
        startMethod: 'ClonePreviousMesocycle',
        sourceMesocycle: input.cloneSourceMesocycle,
      },
    });
  }

  return cards;
}

export interface PrebuiltTemplateOption {
  readonly id: PrebuiltTemplateId;
  readonly label: string;
  readonly detail: string;
}

export function getPrebuiltTemplateOptions(): readonly PrebuiltTemplateOption[] {
  return PREBUILT_TEMPLATE_IDS.map((id) => {
    const template = getPrebuiltSplitTemplate(id);
    return {
      id,
      label: template.name,
      detail: `${template.recommendedWorkoutsPerWeek} days / week`,
    };
  });
}

export interface RecoveryBudgetMeterView {
  readonly label: string;
  readonly usedPoints: number;
  readonly maxPoints: number;
  /** Clamped 0–100 track width; always 100 once over budget. */
  readonly fillPercent: number;
  /** Drives the orange over-budget styling on the pts label and fill. */
  readonly isOverBudget: boolean;
}

export function getRecoveryBudgetMeter(
  budget: RecoveryBudgetValidationResult
): RecoveryBudgetMeterView {
  const fillPercent =
    budget.maxPoints > 0
      ? Math.min(100, Math.round((budget.usedPoints / budget.maxPoints) * 100))
      : 0;

  return {
    label: `${budget.usedPoints} / ${budget.maxPoints} pts`,
    usedPoints: budget.usedPoints,
    maxPoints: budget.maxPoints,
    fillPercent,
    isOverBudget: !budget.isWithinBudget,
  };
}

/**
 * Segmented-control order for every Muscle Priority row: low to high
 * recovery cost. This is the UI order, deliberately reversed from the
 * domain's Emphasize-first MUSCLE_PRIORITIES export.
 */
export const MUSCLE_PRIORITY_SEGMENT_OPTIONS: readonly MusclePriority[] = [
  'Maintain',
  'Grow',
  'Emphasize',
];

export interface MusclePriorityRow {
  readonly muscleGroup: MuscleGroup;
  readonly priority: MusclePriority;
  /**
   * The week-by-week set arc this priority buys for this muscle, e.g.
   * "6 → 8 → 10 sets/wk, deload 5" — what the Budget step shows under
   * the row so the levels visibly differ at selection time.
   */
  readonly trajectoryLabel: string;
}

/**
 * The trajectory text for one muscle at one priority for a block of the
 * given length: the Week-1 seed, the per-priority ramp across the
 * accumulation weeks, and the final Deload week's rounded half. Muscles
 * that hold flat (Maintain never ramps) read "holds N sets/wk" instead
 * of a repeated arrow chain.
 */
export function getMusclePriorityTrajectoryLabel(
  muscleGroup: MuscleGroup,
  priority: MusclePriority,
  microcycleCount: number
): string {
  const trajectory = calculateMuscleVolumeTrajectory(
    muscleGroup,
    priority,
    microcycleCount
  );
  const accumulationSets = trajectory
    .filter((point) => !point.isDeload)
    .map((point) => point.targetSets);
  const deloadSets =
    trajectory.find((point) => point.isDeload)?.targetSets ?? null;

  const first = accumulationSets[0] ?? 0;
  const last = accumulationSets[accumulationSets.length - 1] ?? 0;
  const accumulationLabel =
    accumulationSets.length > 1 && first === last
      ? `holds ${first} sets/wk`
      : `${accumulationSets.join(' → ')} sets/wk`;

  return deloadSets === null
    ? accumulationLabel
    : `${accumulationLabel}, deload ${deloadSets}`;
}

export function getMusclePriorityRows(
  priorities: Readonly<Record<MuscleGroup, MusclePriority>>,
  microcycleCount: number
): readonly MusclePriorityRow[] {
  return MUSCLE_GROUPS.map((muscleGroup) => {
    const priority = priorities[muscleGroup] ?? 'Maintain';
    return {
      muscleGroup,
      priority,
      trajectoryLabel: getMusclePriorityTrajectoryLabel(
        muscleGroup,
        priority,
        microcycleCount
      ),
    };
  });
}

export interface WizardStepTab {
  readonly id: MesocycleBuilderStepId;
  readonly label: string;
  readonly isActive: boolean;
}

/**
 * Tabs are indicators, not navigation: the engine advances Setup → Budget
 * → Slots and retreats Slots → Budget, but no tab ever jumps on its own.
 * The active tab only mirrors the engine's current step.
 */
export function getWizardStepTabs(
  step: MesocycleBuilderStepId
): readonly WizardStepTab[] {
  return (
    [
      { id: 'Setup', label: '1. Setup' },
      { id: 'Budget', label: '2. Budget' },
      { id: 'Slots', label: '3. Slots' },
    ] as const
  ).map((tab) => ({ ...tab, isActive: tab.id === step }));
}

/**
 * Why the Setup step's Next action is disabled, or null when it can
 * advance. Mirrors the engine's structure validation.
 */
export function getSetupStepHint(
  validation: MesocycleBuilderStructureValidation
): string | null {
  if (!validation.isNamePresent) {
    return 'Name your Mesocycle to continue.';
  }
  if (!validation.isWorkoutsPerWeekInRange) {
    return `Workouts per week must be ${MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MIN} to ${MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MAX}.`;
  }
  if (!validation.isMicrocycleCountInRange) {
    return `Weeks must be ${MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN} to ${MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX}.`;
  }
  return null;
}

/**
 * The caption under the budget meter: remaining points, or the
 * over-budget block that keeps the Budget step's Next action disabled.
 */
export function getBudgetStepHint(
  budget: RecoveryBudgetValidationResult
): string {
  if (!budget.isWithinBudget) {
    const overPoints = budget.usedPoints - budget.maxPoints;
    const pointWord = overPoints === 1 ? 'pt' : 'pts';
    return `Over budget by ${overPoints} ${pointWord} — lower one or more Muscle Priorities.`;
  }
  const pointWord = budget.remainingPoints === 1 ? 'pt' : 'pts';
  return `${budget.remainingPoints} ${pointWord} remaining.`;
}

function inclusiveRange(min: number, max: number): readonly number[] {
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

export const MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS: readonly number[] =
  inclusiveRange(
    MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MIN,
    MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MAX
  );

export const MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS: readonly number[] =
  inclusiveRange(
    MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN,
    MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX
  );

export const MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS: readonly LoadUnit[] = [
  'lbs',
  'kg',
];

// ---------------------------------------------------------------------------
// Wizard Step 3 — day-by-day Exercise Slots. The engine generated and
// auto-filled the draft schedule on entry; these mappers shape it into the
// day pills, the swipeable day panes, and the Save guard's reason.
// ---------------------------------------------------------------------------

export interface SlotStepDayPill {
  readonly dayNumber: number;
  readonly isActive: boolean;
}

export interface SlotStepDayNav {
  readonly pills: readonly SlotStepDayPill[];
  readonly activeDayNumber: number;
  /** 'Day 2 — Pull Hypertrophy' strip rendered under the day pills. */
  readonly title: string;
  readonly canGoPrevious: boolean;
  readonly canGoNext: boolean;
}

/**
 * Day pills plus prev/next arrow gating for the Slots step. The pager is
 * forward/backward only — no wrap-around — so the arrows disable at the
 * first and last scheduled Workout.
 */
export function getSlotStepDayNav(
  draftWorkouts: readonly DraftScheduledWorkout[],
  activeDayNumber: number
): SlotStepDayNav {
  const dayCount = draftWorkouts.length;
  const clampedDayNumber =
    dayCount === 0 ? 1 : Math.min(Math.max(activeDayNumber, 1), dayCount);

  const activeWorkout = draftWorkouts.find(
    (day) => day.dayNumber === clampedDayNumber
  );

  return {
    pills: draftWorkouts.map((day) => ({
      dayNumber: day.dayNumber,
      isActive: day.dayNumber === clampedDayNumber,
    })),
    activeDayNumber: clampedDayNumber,
    title: activeWorkout
      ? `Day ${clampedDayNumber} — ${activeWorkout.label}`
      : '',
    canGoPrevious: clampedDayNumber > 1,
    canGoNext: clampedDayNumber < dayCount,
  };
}

/**
 * Settled horizontal-pager offset → day number. The pager is one pane per
 * scheduled Workout, so the settled page index plus one is the day number,
 * clamped so rubber-banding past either end can never leave the range.
 */
export function getSlotStepDayNumberForScrollOffset(
  offsetX: number,
  paneWidth: number,
  dayCount: number
): number {
  if (dayCount <= 1 || paneWidth <= 0) {
    return 1;
  }
  const pageNumber = Math.round(offsetX / paneWidth) + 1;
  return Math.min(Math.max(pageNumber, 1), dayCount);
}

export interface SlotStepSlotCard {
  readonly slotId: string;
  readonly orderIndex: number;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseId: string | null;
  readonly exerciseName: string | null;
  readonly equipmentType: EquipmentType | null;
  readonly week1SetCount: number;
  readonly deloadSetCount: number;
  readonly setCountsLabel: string;
  readonly isEmpty: boolean;
}

/**
 * Render-ready slot cards for one day pane. The engine owns the slot data
 * (order, planned set counts, muscle target); this resolves each slot's
 * Exercise name and Equipment Type from the catalog and formats the planned
 * set counts. A slot without an Exercise keeps its muscle target and set
 * counts but renders as the empty variant.
 */
export function getSlotStepSlotCards(
  draftWorkouts: readonly DraftScheduledWorkout[],
  dayNumber: number,
  exercises: readonly Exercise[]
): readonly SlotStepSlotCard[] {
  const day = draftWorkouts.find((workout) => workout.dayNumber === dayNumber);
  if (!day) {
    return [];
  }

  return day.slots.map((slot) => {
    const exercise =
      slot.exerciseId === null
        ? undefined
        : exercises.find((candidate) => candidate.id === slot.exerciseId);

    return {
      slotId: slot.id,
      orderIndex: slot.orderIndex,
      muscleGroup: slot.muscleGroup,
      exerciseId: slot.exerciseId,
      exerciseName: exercise?.name ?? null,
      equipmentType: exercise?.equipmentType ?? null,
      week1SetCount: slot.week1SetCount,
      deloadSetCount: slot.deloadSetCount,
      setCountsLabel: `Week 1: ${slot.week1SetCount} sets • Deload: ${slot.deloadSetCount} sets`,
      isEmpty: slot.exerciseId === null,
    };
  });
}

export type SlotStepReplaceScope = PrimaryMuscleGroup | 'All';

export interface SlotStepDayRegenerateControl {
  readonly dayNumber: number;
  /** Accessible label, e.g. "Regenerate Day 2 to the current plan". */
  readonly label: string;
}

/**
 * The per-day regenerate control offered on an edited day: regeneration
 * preserves edited days, so the only way an edited day rejoins the
 * current plan is to opt back in explicitly. Null when the day is not
 * edited (or does not exist) — untouched days already carry the plan.
 */
export function getSlotStepDayRegenerateControl(
  draftWorkouts: readonly DraftScheduledWorkout[],
  editedDayNumbers: readonly number[],
  dayNumber: number
): SlotStepDayRegenerateControl | null {
  const dayExists = draftWorkouts.some((day) => day.dayNumber === dayNumber);
  if (!dayExists || !editedDayNumbers.includes(dayNumber)) {
    return null;
  }
  return {
    dayNumber,
    label: `Regenerate Day ${dayNumber} to the current plan`,
  };
}

/**
 * Quick-pick chips rendered directly on an empty slot card before the
 * "more" chip opens the full replace sheet.
 */
export const SLOT_STEP_INLINE_CHOICE_LIMIT = 4;

/**
 * The replace flow's Exercise list. The engine's exercise choices are the
 * full catalog filtered by the active Equipment Profile — this view only
 * scopes them by Muscle Group (the slot's own group by default) and by an
 * optional name search. Search is a case-insensitive substring on the
 * Exercise name and composes AND with the muscle scope: it narrows within
 * the filter selection, never replaces it. Custom Exercises are first-class
 * — they flow through the same list with no special-casing.
 */
export function getSlotStepReplaceChoices(
  exerciseChoices: readonly Exercise[],
  scope: SlotStepReplaceScope,
  searchQuery?: string
): readonly Exercise[] {
  const normalizedQuery = searchQuery?.trim().toLowerCase() ?? '';
  if (scope === 'All' && normalizedQuery.length === 0) {
    return exerciseChoices;
  }
  return exerciseChoices.filter((exercise) => {
    if (scope !== 'All' && exercise.primaryMuscleGroup !== scope) {
      return false;
    }
    if (
      normalizedQuery.length > 0 &&
      !exercise.name.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    return true;
  });
}

export interface SlotStepReplaceScopeOption {
  readonly scope: SlotStepReplaceScope;
  readonly label: string;
  readonly isActive: boolean;
}

export function getSlotStepReplaceScopeOptions(
  activeScope: SlotStepReplaceScope
): readonly SlotStepReplaceScopeOption[] {
  const scopes: readonly SlotStepReplaceScope[] = ['All', ...MUSCLE_GROUPS];
  return scopes.map((scope) => ({
    scope,
    label: scope === 'All' ? 'All Muscle Groups' : scope,
    isActive: scope === activeScope,
  }));
}

export type ReplaceSheetMode = 'browse' | 'create';

/**
 * Sheet title for the wizard's replace flow. Browse mode mirrors the
 * slot state (empty → Choose, filled → Replace); create mode always
 * offers the inline Custom Exercise form.
 */
export function getReplaceSheetTitle(
  targetExerciseName: string | null,
  mode: ReplaceSheetMode
): string {
  if (mode === 'create') {
    return 'New Custom Exercise';
  }
  return targetExerciseName === null ? 'Choose Exercise' : 'Replace Exercise';
}

/**
 * No-results copy for the sheet. A dead end always points at creating a
 * Custom Exercise so filling a slot never requires leaving the wizard.
 */
export function getReplaceSheetEmptyMessage(
  scope: SlotStepReplaceScope,
  searchQuery?: string
): string {
  const trimmedQuery = searchQuery?.trim() ?? '';
  if (trimmedQuery.length > 0) {
    return scope === 'All'
      ? `No matches for "${trimmedQuery}" — try a different search or create a Custom Exercise.`
      : `No ${scope} matches for "${trimmedQuery}" — try All Muscle Groups or create a Custom Exercise.`;
  }
  return scope === 'All'
    ? 'No Exercises match the active Equipment Profile — create a Custom Exercise.'
    : `No ${scope} Exercises match the active Equipment Profile — try All Muscle Groups or create a Custom Exercise.`;
}

/**
 * Why the Save action is disabled on the Slots step, or null when every
 * slot holds an Exercise. The guard itself is the engine's canSave (and
 * saveMesocycle throws on the same condition) — this only voices it.
 *
 * The block is deliberate rather than a Save-time auto-fill: the engine
 * already auto-filled every slot on entry, so a slot still without an
 * Exercise means the active Equipment Profile filters out the entire
 * catalog for that Muscle Group. Filling it again cannot fix that — the
 * user must deliberately pick an Exercise (widening the muscle scope if
 * needed) or remove the slot.
 */
export function getSlotsStepSaveHint(
  draftWorkouts: readonly DraftScheduledWorkout[]
): string | null {
  const unfilledSlotCount = findUnfilledSlots(draftWorkouts).length;

  if (unfilledSlotCount === 0) {
    return null;
  }
  if (unfilledSlotCount === 1) {
    return '1 Exercise Slot still needs an Exercise — fill or remove it.';
  }
  return `${unfilledSlotCount} Exercise Slots still need an Exercise — fill or remove them.`;
}
