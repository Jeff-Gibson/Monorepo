import {
  autoFillExerciseSlots,
  createMaterializedMesocycle,
  DraftScheduledWorkout,
  EquipmentProfile,
  Exercise,
  extractSeededPrescriptionsFromMesocycles,
  filterExercises,
  generateDraftWorkoutSchedule,
  getDefaultMusclePriorities,
  getPrebuiltSplitTemplate,
  LoadUnit,
  Mesocycle,
  MesocycleStartMethod,
  MUSCLE_GROUPS,
  MuscleGroup,
  MusclePriority,
  PrebuiltTemplateId,
  RecoveryBudgetValidationResult,
  removeExerciseSlotFromDraftWorkout,
  replaceExerciseInDraftSlot,
  appendExerciseSlotToDraftWorkout,
  reorderExerciseSlotsInDraftWorkout,
  validateRecoveryBudget,
} from '@monorepo/workout-domain';

/**
 * Pure, React-free state layer for the three-step Mesocycle builder
 * (Setup → Budget → Slots). It composes the domain's build operations —
 * draft schedule generation, Equipment Profile auto-fill, remove/replace
 * slot operations, Recovery Budget validation, and materialization — into
 * the wizard's flow. No UI and no repository access: the caller supplies
 * the Exercise catalog and the active Equipment Profile.
 *
 * The wizard is forward-only through Setup, but Slots retreats to Budget
 * so rethinking emphasis never restarts the build: any add, remove,
 * replace, or reorder marks that day edited, re-advancing regenerates
 * only the untouched days, and an edited day can opt back into the
 * current plan through the per-day regenerate operation.
 */

export type MesocycleBuilderStepId = 'Setup' | 'Budget' | 'Slots';

export const MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MIN = 2;
export const MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MAX = 6;
export const MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN = 4;
export const MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX = 8;

const DEFAULT_WORKOUTS_PER_WEEK = 4;
const DEFAULT_MICROCYCLE_COUNT = 4;

export interface MesocycleBuilderStructure {
  readonly name: string;
  readonly workoutsPerWeek: number;
  readonly microcycleCount: number;
  readonly loadUnit: LoadUnit;
}

export interface MesocycleBuilderStructureValidation {
  readonly isNamePresent: boolean;
  readonly isWorkoutsPerWeekInRange: boolean;
  readonly isMicrocycleCountInRange: boolean;
  readonly isValid: boolean;
}

export interface MesocycleBuilderSeededPrescription {
  readonly targetLoad: number | null;
  readonly targetReps: number | null;
}

export interface MesocycleBuilderState {
  readonly step: MesocycleBuilderStepId;
  readonly startMethod: MesocycleStartMethod;
  readonly templateId: PrebuiltTemplateId | null;
  readonly sourceMesocycleId: string | null;
  readonly structure: MesocycleBuilderStructure;
  readonly structureValidation: MesocycleBuilderStructureValidation;
  readonly musclePriorities: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly recoveryBudget: RecoveryBudgetValidationResult;
  readonly draftWorkouts: readonly DraftScheduledWorkout[];
  /**
   * Day numbers the lifter has edited on the Slots step (add, remove,
   * replace, or reorder). Regeneration preserves these days wholesale
   * and re-fills only the untouched days from the current priorities;
   * each edited day can opt back into the plan through the per-day
   * regenerate operation.
   */
  readonly editedDayNumbers: readonly number[];
  readonly seededPrescriptionsByExerciseId: Readonly<
    Record<string, MesocycleBuilderSeededPrescription>
  >;
  readonly exercises: readonly Exercise[];
  readonly equipmentProfile: EquipmentProfile | null;
  readonly canAdvance: boolean;
  readonly canSave: boolean;
}

interface MesocycleBuilderCoreState {
  readonly step: MesocycleBuilderStepId;
  readonly startMethod: MesocycleStartMethod;
  readonly templateId: PrebuiltTemplateId | null;
  readonly sourceMesocycleId: string | null;
  readonly structure: MesocycleBuilderStructure;
  readonly musclePriorities: Readonly<Record<MuscleGroup, MusclePriority>>;
  readonly draftWorkouts: readonly DraftScheduledWorkout[];
  readonly editedDayNumbers: readonly number[];
  readonly seededPrescriptionsByExerciseId: Readonly<
    Record<string, MesocycleBuilderSeededPrescription>
  >;
  readonly exercises: readonly Exercise[];
  readonly equipmentProfile: EquipmentProfile | null;
}

/**
 * Every Exercise Slot still without an Exercise, as day/slot refs in
 * schedule order. One scan backs every gate that cares: canSave,
 * saveMesocycle's refusal, and the Slots step's save hint.
 */
export function findUnfilledSlots(
  draftWorkouts: readonly DraftScheduledWorkout[]
): readonly MesocycleBuilderSlotRef[] {
  const unfilledSlots: MesocycleBuilderSlotRef[] = [];
  for (const day of draftWorkouts) {
    for (const slot of day.slots) {
      if (slot.exerciseId === null) {
        unfilledSlots.push({ dayNumber: day.dayNumber, slotId: slot.id });
      }
    }
  }
  return unfilledSlots;
}

function validateMesocycleBuilderStructure(
  structure: MesocycleBuilderStructure
): MesocycleBuilderStructureValidation {
  const isNamePresent = structure.name.trim().length > 0;
  const isWorkoutsPerWeekInRange =
    Number.isInteger(structure.workoutsPerWeek) &&
    structure.workoutsPerWeek >= MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MIN &&
    structure.workoutsPerWeek <= MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MAX;
  const isMicrocycleCountInRange =
    Number.isInteger(structure.microcycleCount) &&
    structure.microcycleCount >= MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN &&
    structure.microcycleCount <= MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX;

  return {
    isNamePresent,
    isWorkoutsPerWeekInRange,
    isMicrocycleCountInRange,
    isValid:
      isNamePresent && isWorkoutsPerWeekInRange && isMicrocycleCountInRange,
  };
}

function assembleMesocycleBuilderState(
  core: MesocycleBuilderCoreState
): MesocycleBuilderState {
  const structureValidation = validateMesocycleBuilderStructure(core.structure);
  const recoveryBudget = validateRecoveryBudget(core.musclePriorities);

  const canAdvance =
    structureValidation.isValid &&
    (core.step === 'Setup' ||
      (core.step === 'Budget' && recoveryBudget.isWithinBudget));

  const canSave =
    core.step === 'Slots' &&
    structureValidation.isValid &&
    recoveryBudget.isWithinBudget &&
    core.draftWorkouts.length > 0 &&
    findUnfilledSlots(core.draftWorkouts).length === 0;

  return {
    ...core,
    structureValidation,
    recoveryBudget,
    canAdvance,
    canSave,
  };
}

export interface StartMesocycleBuilderInput {
  readonly startMethod: MesocycleStartMethod;
  readonly structure?: Partial<MesocycleBuilderStructure>;
  readonly templateId?: PrebuiltTemplateId;
  readonly sourceMesocycle?: Mesocycle;
  readonly exercises: readonly Exercise[];
  readonly equipmentProfile?: EquipmentProfile | null;
}

export function startMesocycleBuilder(
  input: StartMesocycleBuilderInput
): MesocycleBuilderState {
  if (input.startMethod === 'PrebuiltTemplate' && !input.templateId) {
    throw new Error('The Prebuilt Template start method requires a templateId');
  }
  if (
    input.startMethod === 'ClonePreviousMesocycle' &&
    !input.sourceMesocycle
  ) {
    throw new Error(
      'The Clone Previous start method requires a source Mesocycle'
    );
  }

  const template =
    input.startMethod === 'PrebuiltTemplate' && input.templateId
      ? getPrebuiltSplitTemplate(input.templateId)
      : null;
  const source =
    input.startMethod === 'ClonePreviousMesocycle' && input.sourceMesocycle
      ? input.sourceMesocycle
      : null;

  const musclePriorities: Record<MuscleGroup, MusclePriority> = template
    ? { ...template.defaultMusclePriorities }
    : source
      ? { ...source.musclePriorities }
      : getDefaultMusclePriorities();

  const structure: MesocycleBuilderStructure = {
    name: input.structure?.name ?? '',
    workoutsPerWeek:
      input.structure?.workoutsPerWeek ??
      source?.workoutsPerWeek ??
      template?.recommendedWorkoutsPerWeek ??
      DEFAULT_WORKOUTS_PER_WEEK,
    microcycleCount:
      input.structure?.microcycleCount ??
      source?.microcycleCount ??
      DEFAULT_MICROCYCLE_COUNT,
    loadUnit: input.structure?.loadUnit ?? source?.loadUnit ?? 'lbs',
  };

  const seededPrescriptionsByExerciseId = source
    ? extractSeededPrescriptionsFromMesocycles([source])
    : {};

  return assembleMesocycleBuilderState({
    step: 'Setup',
    startMethod: input.startMethod,
    templateId: template?.id ?? null,
    sourceMesocycleId: source?.id ?? null,
    structure,
    musclePriorities,
    draftWorkouts: [],
    editedDayNumbers: [],
    seededPrescriptionsByExerciseId,
    exercises: input.exercises,
    equipmentProfile: input.equipmentProfile ?? null,
  });
}

export function updateMesocycleBuilderStructure(
  state: MesocycleBuilderState,
  patch: Partial<MesocycleBuilderStructure>
): MesocycleBuilderState {
  const structure: MesocycleBuilderStructure = {
    name: patch.name !== undefined ? patch.name : state.structure.name,
    workoutsPerWeek:
      patch.workoutsPerWeek !== undefined
        ? patch.workoutsPerWeek
        : state.structure.workoutsPerWeek,
    microcycleCount:
      patch.microcycleCount !== undefined
        ? patch.microcycleCount
        : state.structure.microcycleCount,
    loadUnit:
      patch.loadUnit !== undefined ? patch.loadUnit : state.structure.loadUnit,
  };

  return assembleMesocycleBuilderState({ ...state, structure });
}

export function updateMesocycleBuilderMusclePriorities(
  state: MesocycleBuilderState,
  patch: Partial<Readonly<Record<MuscleGroup, MusclePriority>>>
): MesocycleBuilderState {
  const musclePriorities: Record<MuscleGroup, MusclePriority> = {
    ...state.musclePriorities,
  };
  for (const muscle of MUSCLE_GROUPS) {
    const priority = patch[muscle];
    if (priority !== undefined) {
      musclePriorities[muscle] = priority;
    }
  }

  return assembleMesocycleBuilderState({ ...state, musclePriorities });
}

/**
 * The canonical draft for the current structure, start method, and
 * Muscle Priorities: generated, then auto-filled through the active
 * Equipment Profile.
 */
function generateFilledDraft(
  state: MesocycleBuilderCoreState
): readonly DraftScheduledWorkout[] {
  return autoFillExerciseSlots(
    generateDraftWorkoutSchedule({
      workoutsPerWeek: state.structure.workoutsPerWeek,
      startMethod: state.startMethod,
      templateId: state.templateId,
      musclePriorities: state.musclePriorities,
    }),
    {
      exercises: state.exercises,
      equipmentProfile: state.equipmentProfile ?? undefined,
    }
  );
}

/**
 * Appends a day to the edited-days list unless it is already there.
 */
function markDayEdited(
  editedDayNumbers: readonly number[],
  dayNumber: number
): readonly number[] {
  return editedDayNumbers.includes(dayNumber)
    ? editedDayNumbers
    : [...editedDayNumbers, dayNumber];
}

export function advanceMesocycleBuilderStep(
  state: MesocycleBuilderState
): MesocycleBuilderState {
  if (state.step === 'Setup') {
    if (!state.structureValidation.isValid) {
      return state;
    }
    return assembleMesocycleBuilderState({ ...state, step: 'Budget' });
  }

  if (state.step === 'Budget') {
    if (!state.canAdvance) {
      return state;
    }

    // Entering Slots regenerates the draft from the current structure and
    // Muscle Priorities, then auto-fills every new slot through the
    // active Equipment Profile. Days the lifter edited survive the
    // regeneration wholesale — only untouched days take the new plan. A
    // structure change that altered the day count regenerates everything
    // and clears the edit marks, since the preserved content no longer
    // has a day to map to.
    const freshDraft = generateFilledDraft(state);
    const canPreserveEdits =
      state.editedDayNumbers.length > 0 &&
      state.draftWorkouts.length === freshDraft.length;

    if (!canPreserveEdits) {
      return assembleMesocycleBuilderState({
        ...state,
        step: 'Slots',
        draftWorkouts: freshDraft,
        editedDayNumbers: [],
      });
    }

    const editedDays = new Set(state.editedDayNumbers);
    const draftWorkouts = freshDraft.map((freshDay) => {
      if (!editedDays.has(freshDay.dayNumber)) {
        return freshDay;
      }
      const editedDay = state.draftWorkouts.find(
        (day) => day.dayNumber === freshDay.dayNumber
      );
      return editedDay ?? freshDay;
    });

    return assembleMesocycleBuilderState({
      ...state,
      step: 'Slots',
      draftWorkouts,
      editedDayNumbers: state.editedDayNumbers,
    });
  }

  return state;
}

/**
 * Retreats from Slots back to Budget with the draft and its edit marks
 * intact, so rethinking emphasis never restarts the wizard. Re-advancing
 * from Budget regenerates only the days without user edits. Setup and
 * Budget are already as far back as the flow goes — the call is a no-op
 * there.
 */
export function retreatMesocycleBuilderStep(
  state: MesocycleBuilderState
): MesocycleBuilderState {
  if (state.step !== 'Slots') {
    return state;
  }
  return assembleMesocycleBuilderState({ ...state, step: 'Budget' });
}

export interface RegenerateMesocycleBuilderDayInput {
  readonly dayNumber: number;
}

/**
 * Opts one edited day back into the current plan: the day's slots are
 * replaced by the canonical generation for the current Muscle Priorities
 * (auto-filled through the active Equipment Profile), the day leaves the
 * edited list, and every other day keeps its slots exactly as they are.
 * Returns the input state unchanged when the day does not exist.
 */
export function regenerateMesocycleBuilderDay(
  state: MesocycleBuilderState,
  input: RegenerateMesocycleBuilderDayInput
): MesocycleBuilderState {
  const targetDay = state.draftWorkouts.find(
    (day) => day.dayNumber === input.dayNumber
  );
  if (!targetDay) {
    return state;
  }

  const freshDay = generateFilledDraft(state).find(
    (day) => day.dayNumber === input.dayNumber
  );
  if (!freshDay) {
    return state;
  }

  return assembleMesocycleBuilderState({
    ...state,
    draftWorkouts: state.draftWorkouts.map((day) =>
      day.dayNumber === input.dayNumber ? freshDay : day
    ),
    editedDayNumbers: state.editedDayNumbers.filter(
      (dayNumber) => dayNumber !== input.dayNumber
    ),
  });
}

export function getMesocycleBuilderExerciseChoices(
  state: MesocycleBuilderState,
  searchQuery?: string
): readonly Exercise[] {
  return filterExercises(state.exercises, {
    equipmentProfile: state.equipmentProfile ?? undefined,
    searchQuery,
  });
}

export interface MesocycleBuilderSlotRef {
  readonly dayNumber: number;
  readonly slotId: string;
}

export function removeMesocycleBuilderExerciseSlot(
  state: MesocycleBuilderState,
  input: MesocycleBuilderSlotRef
): MesocycleBuilderState {
  const draftWorkouts = removeExerciseSlotFromDraftWorkout(
    state.draftWorkouts,
    {
      dayNumber: input.dayNumber,
      slotId: input.slotId,
    }
  );
  // A no-op removal (missing day or slot) returns the same draft and
  // leaves the day's edit state untouched.
  const changed = draftWorkouts !== state.draftWorkouts;
  return assembleMesocycleBuilderState({
    ...state,
    draftWorkouts,
    editedDayNumbers: changed
      ? markDayEdited(state.editedDayNumbers, input.dayNumber)
      : state.editedDayNumbers,
  });
}

export interface ReplaceMesocycleBuilderSlotExerciseInput extends MesocycleBuilderSlotRef {
  readonly exerciseId: string;
}

export interface AddMesocycleBuilderExerciseSlotInput {
  readonly dayNumber: number;
  readonly exerciseId: string;
}

export function addMesocycleBuilderExerciseSlot(
  state: MesocycleBuilderState,
  input: AddMesocycleBuilderExerciseSlotInput
): MesocycleBuilderState {
  const draftWorkouts = appendExerciseSlotToDraftWorkout(state.draftWorkouts, {
    dayNumber: input.dayNumber,
    exerciseId: input.exerciseId,
    exercises: state.exercises,
  });
  const changed = draftWorkouts !== state.draftWorkouts;
  return assembleMesocycleBuilderState({
    ...state,
    draftWorkouts,
    editedDayNumbers: changed
      ? markDayEdited(state.editedDayNumbers, input.dayNumber)
      : state.editedDayNumbers,
  });
}

export function replaceMesocycleBuilderSlotExercise(
  state: MesocycleBuilderState,
  input: ReplaceMesocycleBuilderSlotExerciseInput
): MesocycleBuilderState {
  const draftWorkouts = replaceExerciseInDraftSlot(state.draftWorkouts, {
    dayNumber: input.dayNumber,
    slotId: input.slotId,
    newExerciseId: input.exerciseId,
    exercises: state.exercises,
  });
  // Replacing with the Exercise already in the slot is a no-op and does
  // not mark the day edited.
  const changed = draftWorkouts !== state.draftWorkouts;
  return assembleMesocycleBuilderState({
    ...state,
    draftWorkouts,
    editedDayNumbers: changed
      ? markDayEdited(state.editedDayNumbers, input.dayNumber)
      : state.editedDayNumbers,
  });
}

export interface ReorderMesocycleBuilderExerciseSlotsInput {
  readonly dayNumber: number;
  readonly orderedSlotIds: readonly string[];
}

export function reorderMesocycleBuilderExerciseSlots(
  state: MesocycleBuilderState,
  input: ReorderMesocycleBuilderExerciseSlotsInput
): MesocycleBuilderState {
  const draftWorkouts = reorderExerciseSlotsInDraftWorkout(
    state.draftWorkouts,
    {
      dayNumber: input.dayNumber,
      orderedSlotIds: input.orderedSlotIds,
    }
  );
  // A reorder that already matches the current order is a no-op.
  const changed = draftWorkouts !== state.draftWorkouts;
  return assembleMesocycleBuilderState({
    ...state,
    draftWorkouts,
    editedDayNumbers: changed
      ? markDayEdited(state.editedDayNumbers, input.dayNumber)
      : state.editedDayNumbers,
  });
}

/**
 * Appends a newly created Custom Exercise to the builder's catalog so the
 * slot can auto-select it without leaving the wizard. Draft slots, set
 * counts, and order are untouched — only the Exercise list grows.
 */
export function addMesocycleBuilderExercise(
  state: MesocycleBuilderState,
  exercise: Exercise
): MesocycleBuilderState {
  if (state.exercises.some((candidate) => candidate.id === exercise.id)) {
    return state;
  }
  return assembleMesocycleBuilderState({
    ...state,
    exercises: [...state.exercises, exercise],
  });
}

export interface SaveMesocycleOptions {
  readonly now?: string;
}

export function saveMesocycle(
  state: MesocycleBuilderState,
  options: SaveMesocycleOptions = {}
): Mesocycle {
  if (state.step !== 'Slots') {
    throw new Error('The Mesocycle builder can only Save from the Slots step');
  }
  if (!state.structureValidation.isValid) {
    throw new Error(
      'Cannot Save: structure inputs are invalid (name must be non-empty, ' +
        'workouts per week must be 2-6, weeks must be 4-8)'
    );
  }

  const unfilledSlots = findUnfilledSlots(state.draftWorkouts);
  if (unfilledSlots.length > 0) {
    const unfilledSlotLabels = unfilledSlots.map(
      (slot) => `day ${slot.dayNumber}, slot ${slot.slotId}`
    );
    throw new Error(
      `Cannot Save: slots without an Exercise remain (${unfilledSlotLabels.join('; ')})`
    );
  }

  return createMaterializedMesocycle({
    name: state.structure.name,
    workoutsPerWeek: state.structure.workoutsPerWeek,
    microcycleCount: state.structure.microcycleCount,
    loadUnit: state.structure.loadUnit,
    startMethod: state.startMethod,
    templateId: state.templateId,
    sourceMesocycleId: state.sourceMesocycleId,
    musclePriorities: state.musclePriorities,
    draftWorkouts: state.draftWorkouts,
    exercises: state.exercises,
    equipmentProfile: state.equipmentProfile ?? undefined,
    seededPrescriptionsByExerciseId: state.seededPrescriptionsByExerciseId,
    now: options.now,
  });
}
