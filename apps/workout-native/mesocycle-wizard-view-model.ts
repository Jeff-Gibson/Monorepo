import {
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
  RecoveryBudgetValidationResult,
} from '@monorepo/workout-domain';
import {
  MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX,
  MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN,
  MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MAX,
  MESOCYCLE_BUILDER_WORKOUTS_PER_WEEK_MIN,
  MesocycleBuilderStepId,
  MesocycleBuilderStructureValidation,
} from './mesocycle-builder-engine';

/**
 * Pure view-model mappers for the Mesocycles tab: the overview subview and
 * the New Mesocycle wizard shell (Setup, Recovery Budget, and the routed
 * Slots stub). Every function here turns engine or repository output into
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
    summary: `${mesocycle.microcycleCount} Microcycles • ${mesocycle.workoutsPerWeek} Days / Week`,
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
}

export function getMusclePriorityRows(
  priorities: Readonly<Record<MuscleGroup, MusclePriority>>
): readonly MusclePriorityRow[] {
  return MUSCLE_GROUPS.map((muscleGroup) => ({
    muscleGroup,
    priority: priorities[muscleGroup] ?? 'Maintain',
  }));
}

export interface WizardStepTab {
  readonly id: MesocycleBuilderStepId;
  readonly label: string;
  readonly isActive: boolean;
}

/**
 * The wizard is forward-only in the engine: tabs are indicators, not
 * navigation. Step 3 (Slots) is a marked stub in this slice — the tabs
 * still route it so the next ticket only replaces the pane content.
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
    return `Microcycle count must be ${MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MIN} to ${MESOCYCLE_BUILDER_MICROCYCLE_COUNT_MAX}.`;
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
