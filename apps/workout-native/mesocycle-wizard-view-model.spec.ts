import { describe, expect, it } from 'vitest';
import {
  createMaterializedMesocycle,
  getDefaultMusclePriorities,
  getPrebuiltSplitTemplate,
  Mesocycle,
  MUSCLE_GROUPS,
  PrebuiltTemplateId,
  rolloverMesocycle,
  validateRecoveryBudget,
} from '@monorepo/workout-domain';
import {
  getBudgetStepHint,
  getMesocycleOverview,
  getMusclePriorityRows,
  getPrebuiltTemplateOptions,
  getRecoveryBudgetMeter,
  getSetupChoiceCards,
  getSetupStepHint,
  getWizardStepTabs,
  MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS,
  MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS,
  MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS,
  MUSCLE_PRIORITY_SEGMENT_OPTIONS,
} from './mesocycle-wizard-view-model';

function makeMesocycleFixture(options: {
  readonly name: string;
  readonly workoutsPerWeek?: number;
  readonly microcycleCount?: number;
  readonly now: string;
}): Mesocycle {
  return createMaterializedMesocycle({
    name: options.name,
    workoutsPerWeek: options.workoutsPerWeek ?? 4,
    microcycleCount: options.microcycleCount ?? 5,
    loadUnit: 'lbs',
    startMethod: 'CustomPriorities',
    musclePriorities: getDefaultMusclePriorities(),
    now: options.now,
  });
}

describe('Mesocycles tab overview', () => {
  it('shows the empty state with no Clone source when no Mesocycle exists', () => {
    const overview = getMesocycleOverview([]);

    expect(overview.hasMesocycles).toBe(false);
    expect(overview.cards).toEqual([]);
    expect(overview.cloneSourceMesocycle).toBeNull();
  });

  it('summarizes every Mesocycle and picks the most recently created as the Clone Previous source', () => {
    const winter = makeMesocycleFixture({
      name: 'Winter Block',
      workoutsPerWeek: 4,
      microcycleCount: 5,
      now: '2026-01-05T00:00:00.000Z',
    });
    const rollover = rolloverMesocycle(winter, {
      name: 'Winter Block #2',
      now: '2026-02-09T00:00:00.000Z',
    });

    // findAll() orders newest-first, but the mapper must not depend on the
    // incoming order: pass the pair oldest-first on purpose.
    const overview = getMesocycleOverview([
      rollover.completedSourceMesocycle,
      rollover.nextMesocycle,
    ]);

    expect(overview.hasMesocycles).toBe(true);
    expect(overview.cards.map((card) => card.name)).toEqual([
      'Winter Block',
      'Winter Block #2',
    ]);
    expect(overview.cards[0]).toEqual({
      id: winter.id,
      name: 'Winter Block',
      summary: '5 Microcycles • 4 Days / Week',
      status: 'Completed',
    });
    expect(overview.cards[1].status).toBe('Active');
    expect(overview.cloneSourceMesocycle?.id).toBe(rollover.nextMesocycle.id);
  });
});

describe('setup choice cards', () => {
  it('offers only Prebuilt Template and Custom Muscle Priorities when no source Mesocycle exists', () => {
    const cards = getSetupChoiceCards({
      startMethod: 'PrebuiltTemplate',
      templateId: 'FullBody',
      cloneSourceMesocycle: null,
    });

    expect(cards.map((card) => card.key)).toEqual([
      'PrebuiltTemplate',
      'CustomPriorities',
    ]);
    expect(cards[0]).toEqual({
      key: 'PrebuiltTemplate',
      title: 'Prebuilt Template',
      subtitle: '3-Day Full Body Split',
      isSelected: true,
      selection: { startMethod: 'PrebuiltTemplate', templateId: 'FullBody' },
    });
    expect(cards[1]).toEqual({
      key: 'CustomPriorities',
      title: 'Custom Muscle Priorities',
      subtitle: 'Assign Emphasize, Grow, or Maintain',
      isSelected: false,
      selection: { startMethod: 'CustomPriorities' },
    });
  });

  it('falls back to the first template when the engine state has no template yet', () => {
    const [prebuilt] = getSetupChoiceCards({
      startMethod: 'PrebuiltTemplate',
      templateId: null,
      cloneSourceMesocycle: null,
    });

    expect(prebuilt.selection).toEqual({
      startMethod: 'PrebuiltTemplate',
      templateId: 'FullBody',
    });
  });

  it('derives the Prebuilt Template subtitle from the selected template recommended frequency', () => {
    const expectations: readonly (readonly [PrebuiltTemplateId, string])[] = [
      ['FullBody', '3-Day Full Body Split'],
      ['UpperLower', '4-Day Upper / Lower Split'],
      ['PushPullLegs', '6-Day Push / Pull / Legs Split'],
    ];

    for (const [templateId, subtitle] of expectations) {
      const [prebuilt] = getSetupChoiceCards({
        startMethod: 'PrebuiltTemplate',
        templateId,
        cloneSourceMesocycle: null,
      });
      expect(prebuilt.subtitle).toBe(subtitle);
    }
  });

  it('adds Clone Previous with Rollover carrying the source Mesocycle and its name', () => {
    const source = makeMesocycleFixture({
      name: 'Winter Block',
      now: '2026-01-05T00:00:00.000Z',
    });
    const cards = getSetupChoiceCards({
      startMethod: 'ClonePreviousMesocycle',
      templateId: null,
      cloneSourceMesocycle: source,
    });

    expect(cards.map((card) => card.key)).toEqual([
      'PrebuiltTemplate',
      'CustomPriorities',
      'ClonePreviousMesocycle',
    ]);
    expect(cards[2]).toEqual({
      key: 'ClonePreviousMesocycle',
      title: 'Clone Previous with Rollover',
      subtitle: 'Carry forward loads from Winter Block',
      isSelected: true,
      selection: {
        startMethod: 'ClonePreviousMesocycle',
        sourceMesocycle: source,
      },
    });
    // Single-select: exactly the engine's start method stays selected.
    expect(cards.filter((card) => card.isSelected)).toHaveLength(1);
  });
});

describe('Prebuilt Template picker options', () => {
  it('lists the three templates in canonical order with their recommended frequency', () => {
    const options = getPrebuiltTemplateOptions();

    expect(options.map((option) => option.id)).toEqual([
      'FullBody',
      'UpperLower',
      'PushPullLegs',
    ]);
    expect(options.map((option) => option.label)).toEqual([
      'Full Body',
      'Upper / Lower',
      'Push / Pull / Legs',
    ]);
    expect(options.map((option) => option.detail)).toEqual([
      '3 days / week',
      '4 days / week',
      '6 days / week',
    ]);
  });
});

describe('Recovery Budget meter', () => {
  it('formats used / max points with the rounded fill percentage within budget', () => {
    // All-Maintain baseline: 14 Muscle Groups x 1 pt.
    const budget = validateRecoveryBudget(getDefaultMusclePriorities());
    const meter = getRecoveryBudgetMeter(budget);

    expect(meter).toEqual({
      label: '14 / 22 pts',
      usedPoints: 14,
      maxPoints: 22,
      fillPercent: 64, // Math.round(14 / 22 x 100)
      isOverBudget: false,
    });
  });

  it('treats the cap itself as within budget (Full Body defaults sit exactly at 22)', () => {
    const budget = validateRecoveryBudget(
      getPrebuiltSplitTemplate('FullBody').defaultMusclePriorities
    );
    const meter = getRecoveryBudgetMeter(budget);

    expect(budget.usedPoints).toBe(22);
    expect(meter.label).toBe('22 / 22 pts');
    expect(meter.fillPercent).toBe(100);
    expect(meter.isOverBudget).toBe(false);
  });

  it('flags the over-budget state and clamps the fill at full width', () => {
    // 4 Emphasize (3 pts) + 1 Grow (2 pts) + 9 Maintain (1 pt) = 23 of 22.
    const budget = validateRecoveryBudget(
      getDefaultMusclePriorities('Maintain', {
        Chest: 'Emphasize',
        Back: 'Emphasize',
        Quads: 'Emphasize',
        Biceps: 'Emphasize',
        Hamstrings: 'Grow',
      })
    );
    const meter = getRecoveryBudgetMeter(budget);

    expect(meter.label).toBe('23 / 22 pts');
    expect(meter.fillPercent).toBe(100);
    expect(meter.isOverBudget).toBe(true);
  });
});

describe('Muscle Priority rows', () => {
  it('renders one row per Muscle Group in canonical order carrying the current priority', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Abs: 'Grow',
    });
    const rows = getMusclePriorityRows(priorities);

    expect(rows).toHaveLength(14);
    expect(rows[0]).toEqual({ muscleGroup: 'Chest', priority: 'Emphasize' });
    expect(rows[13]).toEqual({ muscleGroup: 'Abs', priority: 'Grow' });
    expect(rows.map((row) => row.muscleGroup)).toEqual([...MUSCLE_GROUPS]);
  });

  it('offers the segment options in Maintain / Grow / Emphasize order', () => {
    // The segmented control's UI order — deliberately reversed from the
    // domain's Emphasize-first MUSCLE_PRIORITIES export.
    expect(MUSCLE_PRIORITY_SEGMENT_OPTIONS).toEqual([
      'Maintain',
      'Grow',
      'Emphasize',
    ]);
  });
});

describe('wizard step tabs', () => {
  it('labels the three steps and marks only the active tab', () => {
    for (const step of ['Setup', 'Budget', 'Slots'] as const) {
      const tabs = getWizardStepTabs(step);

      expect(tabs.map((tab) => tab.label)).toEqual([
        '1. Setup',
        '2. Budget',
        '3. Slots',
      ]);
      expect(tabs.filter((tab) => tab.isActive).map((tab) => tab.id)).toEqual([
        step,
      ]);
    }
  });
});

describe('step gating hints', () => {
  it('explains why Setup cannot advance while the name is missing', () => {
    const hint = getSetupStepHint({
      isNamePresent: false,
      isWorkoutsPerWeekInRange: true,
      isMicrocycleCountInRange: true,
      isValid: false,
    });

    expect(hint).toBe('Name your Mesocycle to continue.');
  });

  it('stays quiet when the structure inputs are valid', () => {
    const hint = getSetupStepHint({
      isNamePresent: true,
      isWorkoutsPerWeekInRange: true,
      isMicrocycleCountInRange: true,
      isValid: true,
    });

    expect(hint).toBeNull();
  });

  it('reports the remaining Recovery Budget points', () => {
    // All-Maintain baseline leaves 22 - 14 = 8 pts.
    const hint = getBudgetStepHint(
      validateRecoveryBudget(getDefaultMusclePriorities())
    );

    expect(hint).toBe('8 pts remaining.');
  });

  it('reports the over-budget block', () => {
    // 23 of 22 pts — over by exactly one.
    const hint = getBudgetStepHint(
      validateRecoveryBudget(
        getDefaultMusclePriorities('Maintain', {
          Chest: 'Emphasize',
          Back: 'Emphasize',
          Quads: 'Emphasize',
          Biceps: 'Emphasize',
          Hamstrings: 'Grow',
        })
      )
    );

    expect(hint).toBe(
      'Over budget by 1 pt — lower one or more Muscle Priorities.'
    );
  });
});

describe('structure input options', () => {
  it('covers the full engine ranges for workouts per week and microcycle count', () => {
    expect(MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS).toEqual([2, 3, 4, 5, 6]);
    expect(MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS).toEqual([4, 5, 6, 7, 8]);
    expect(MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS).toEqual(['lbs', 'kg']);
  });
});
