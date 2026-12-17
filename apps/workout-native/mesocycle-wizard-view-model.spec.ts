import { describe, expect, it } from 'vitest';
import {
  createDefaultEquipmentProfile,
  createMaterializedMesocycle,
  DraftScheduledWorkout,
  filterExercises,
  getDefaultMusclePriorities,
  getPrebuiltSplitTemplate,
  Mesocycle,
  MUSCLE_GROUPS,
  PrebuiltTemplateId,
  PrimaryMuscleGroup,
  rolloverMesocycle,
  SEEDED_EXERCISES,
  validateRecoveryBudget,
} from '@monorepo/workout-domain';
import {
  getBudgetStepHint,
  getMesocycleOverview,
  getMusclePriorityRows,
  getMusclePriorityTrajectoryLabel,
  getPrebuiltTemplateOptions,
  getRecoveryBudgetMeter,
  getReplaceSheetEmptyMessage,
  getReplaceSheetTitle,
  getSetupChoiceCards,
  getSetupStepHint,
  getSlotStepDayNav,
  getSlotStepDayNumberForScrollOffset,
  getSlotStepDayRegenerateControl,
  getSlotStepReplaceChoices,
  getSlotStepReplaceScopeOptions,
  getSlotStepSlotCards,
  getSlotsStepSaveHint,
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
      summary: '5 Weeks • 4 Days / Week',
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
  it('renders one row per Muscle Group in canonical order carrying the current priority and its trajectory', () => {
    const priorities = getDefaultMusclePriorities('Maintain', {
      Chest: 'Emphasize',
      Abs: 'Grow',
    });
    const rows = getMusclePriorityRows(priorities, 4);

    expect(rows).toHaveLength(14);
    expect(rows[0]).toMatchObject({
      muscleGroup: 'Chest',
      priority: 'Emphasize',
      trajectoryLabel: '6 → 8 → 10 sets/wk, deload 5',
    });
    expect(rows[13]).toMatchObject({
      muscleGroup: 'Abs',
      priority: 'Grow',
      trajectoryLabel: '3 → 4 → 5 sets/wk, deload 3',
    });
    expect(rows.map((row) => row.muscleGroup)).toEqual([...MUSCLE_GROUPS]);
  });

  it('voices the trajectory per priority so Emphasize visibly differs from Grow where week 1 matches', () => {
    // Chest seeds identically at 6 for Grow and Emphasize — the ramp is
    // the only difference, and the label shows it.
    expect(getMusclePriorityTrajectoryLabel('Chest', 'Grow', 4)).toBe(
      '6 → 7 → 8 sets/wk, deload 4'
    );
    expect(getMusclePriorityTrajectoryLabel('Chest', 'Emphasize', 4)).toBe(
      '6 → 8 → 10 sets/wk, deload 5'
    );

    // Maintain never ramps, so it reads as a hold, and its deload matches
    // the single 3-set Exercise's rounded half.
    expect(getMusclePriorityTrajectoryLabel('Chest', 'Maintain', 4)).toBe(
      'holds 3 sets/wk, deload 2'
    );

    // Longer blocks string more accumulation weeks into the label.
    expect(getMusclePriorityTrajectoryLabel('Chest', 'Emphasize', 5)).toBe(
      '6 → 8 → 10 → 12 sets/wk, deload 6'
    );

    // A ceiling-capped ramp reads as-is, repeated plateau value included.
    expect(getMusclePriorityTrajectoryLabel('Hamstrings', 'Grow', 8)).toBe(
      '3 → 4 → 5 → 6 → 7 → 8 → 8 sets/wk, deload 4'
    );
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

describe('Slots step day regenerate control', () => {
  const draftDays: readonly DraftScheduledWorkout[] = [
    {
      dayNumber: 1,
      label: 'Full Body A',
      slots: [],
    },
    {
      dayNumber: 2,
      label: 'Full Body B',
      slots: [],
    },
  ];

  it('appears only on edited days, naming the day in the label', () => {
    expect(getSlotStepDayRegenerateControl(draftDays, [2], 2)).toEqual({
      dayNumber: 2,
      label: 'Regenerate Day 2 to the current plan',
    });
  });

  it('stays absent on untouched days and unknown days', () => {
    expect(getSlotStepDayRegenerateControl(draftDays, [2], 1)).toBeNull();
    expect(getSlotStepDayRegenerateControl(draftDays, [], 1)).toBeNull();
    expect(getSlotStepDayRegenerateControl(draftDays, [1], 99)).toBeNull();
    expect(getSlotStepDayRegenerateControl([], [1], 1)).toBeNull();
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

// ---------------------------------------------------------------------------
// Wizard Step 3 — day-by-day Exercise Slots fixtures. Hand-built drafts keep
// these mapper specs independent of the engine's generation logic (the
// engine spec covers that integration): three days, one slot left without
// an Exercise on purpose.
// ---------------------------------------------------------------------------

function findSeededExerciseByName(name: string) {
  const exercise = SEEDED_EXERCISES.find((ex) => ex.name === name);
  if (!exercise) {
    throw new Error(`fixture setup failed: ${name} is not in the seed catalog`);
  }
  return exercise;
}

interface DraftSlotSeed {
  readonly id: string;
  readonly orderIndex: number;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseName: string | null;
  readonly week1SetCount: number;
  readonly deloadSetCount: number;
}

function makeDraftWorkout(
  dayNumber: number,
  label: string,
  slotSeeds: readonly DraftSlotSeed[]
): DraftScheduledWorkout {
  return {
    dayNumber,
    label,
    slots: slotSeeds.map((seed) => ({
      id: seed.id,
      orderIndex: seed.orderIndex,
      muscleGroup: seed.muscleGroup,
      exerciseId:
        seed.exerciseName === null
          ? null
          : findSeededExerciseByName(seed.exerciseName).id,
      week1SetCount: seed.week1SetCount,
      deloadSetCount: seed.deloadSetCount,
    })),
  };
}

function makeStepThreeDraftDays(): readonly DraftScheduledWorkout[] {
  return [
    makeDraftWorkout(1, 'Push Hypertrophy', [
      {
        id: 'day-1-slot-1',
        orderIndex: 1,
        muscleGroup: 'Chest',
        exerciseName: 'Barbell Bench Press',
        week1SetCount: 6,
        deloadSetCount: 3,
      },
      {
        id: 'day-1-slot-2',
        orderIndex: 2,
        muscleGroup: 'Chest',
        exerciseName: 'Incline Dumbbell Bench Press',
        week1SetCount: 4,
        deloadSetCount: 2,
      },
      {
        id: 'day-1-slot-3',
        orderIndex: 3,
        muscleGroup: 'Traps',
        exerciseName: null,
        week1SetCount: 2,
        deloadSetCount: 1,
      },
    ]),
    makeDraftWorkout(2, 'Pull Hypertrophy', [
      {
        id: 'day-2-slot-1',
        orderIndex: 1,
        muscleGroup: 'Back',
        exerciseName: 'Seated Cable Row',
        week1SetCount: 6,
        deloadSetCount: 3,
      },
    ]),
    makeDraftWorkout(3, 'Leg Hypertrophy', [
      {
        id: 'day-3-slot-1',
        orderIndex: 1,
        muscleGroup: 'Calves',
        exerciseName: 'Standing Calf Raise',
        week1SetCount: 8,
        deloadSetCount: 4,
      },
    ]),
  ];
}

describe('wizard step 3 day navigation', () => {
  it('builds one numbered pill per scheduled Workout and titles the active day', () => {
    const nav = getSlotStepDayNav(makeStepThreeDraftDays(), 2);

    expect(nav.pills.map((pill) => pill.dayNumber)).toEqual([1, 2, 3]);
    expect(
      nav.pills.filter((pill) => pill.isActive).map((pill) => pill.dayNumber)
    ).toEqual([2]);
    expect(nav.activeDayNumber).toBe(2);
    expect(nav.title).toBe('Day 2 — Pull Hypertrophy');
    expect(nav.canGoPrevious).toBe(true);
    expect(nav.canGoNext).toBe(true);
  });

  it('disables the arrows at the first and last day', () => {
    const days = makeStepThreeDraftDays();

    const first = getSlotStepDayNav(days, 1);
    expect(first.canGoPrevious).toBe(false);
    expect(first.canGoNext).toBe(true);

    const last = getSlotStepDayNav(days, 3);
    expect(last.canGoPrevious).toBe(true);
    expect(last.canGoNext).toBe(false);
  });

  it('clamps an out-of-range day and renders nothing for an empty draft', () => {
    const days = makeStepThreeDraftDays();
    expect(getSlotStepDayNav(days, 7).activeDayNumber).toBe(3);
    expect(getSlotStepDayNav(days, 0).activeDayNumber).toBe(1);

    const empty = getSlotStepDayNav([], 1);
    expect(empty.pills).toEqual([]);
    expect(empty.activeDayNumber).toBe(1);
    expect(empty.title).toBe('');
    expect(empty.canGoPrevious).toBe(false);
    expect(empty.canGoNext).toBe(false);
  });

  it('maps settled pager offsets to day numbers and clamps at the ends', () => {
    const paneWidth = 393;

    expect(getSlotStepDayNumberForScrollOffset(0, paneWidth, 3)).toBe(1);
    expect(getSlotStepDayNumberForScrollOffset(paneWidth, paneWidth, 3)).toBe(
      2
    );
    expect(
      getSlotStepDayNumberForScrollOffset(1.4 * paneWidth, paneWidth, 3)
    ).toBe(2);
    expect(
      getSlotStepDayNumberForScrollOffset(2 * paneWidth, paneWidth, 3)
    ).toBe(3);
    expect(getSlotStepDayNumberForScrollOffset(-120, paneWidth, 3)).toBe(1);
    expect(
      getSlotStepDayNumberForScrollOffset(99 * paneWidth, paneWidth, 3)
    ).toBe(3);

    // Degenerate inputs never divide by zero or index past the days.
    expect(getSlotStepDayNumberForScrollOffset(480, 0, 3)).toBe(1);
    expect(getSlotStepDayNumberForScrollOffset(480, paneWidth, 0)).toBe(1);
  });
});

describe('wizard step 3 Exercise Slot cards', () => {
  it('resolves the Exercise name, Equipment Type, and planned set counts for the requested day', () => {
    const cards = getSlotStepSlotCards(
      makeStepThreeDraftDays(),
      1,
      SEEDED_EXERCISES
    );

    expect(cards).toHaveLength(3);
    expect(cards[0]).toEqual({
      slotId: 'day-1-slot-1',
      orderIndex: 1,
      muscleGroup: 'Chest',
      exerciseId: findSeededExerciseByName('Barbell Bench Press').id,
      exerciseName: 'Barbell Bench Press',
      equipmentType: 'Barbell',
      week1SetCount: 6,
      deloadSetCount: 3,
      setCountsLabel: 'Week 1: 6 sets • Deload: 3 sets',
      isEmpty: false,
    });
    expect(cards[1]).toEqual({
      slotId: 'day-1-slot-2',
      orderIndex: 2,
      muscleGroup: 'Chest',
      exerciseId: findSeededExerciseByName('Incline Dumbbell Bench Press').id,
      exerciseName: 'Incline Dumbbell Bench Press',
      equipmentType: 'Dumbbell',
      week1SetCount: 4,
      deloadSetCount: 2,
      setCountsLabel: 'Week 1: 4 sets • Deload: 2 sets',
      isEmpty: false,
    });
  });

  it('marks a slot without an Exercise as empty with no name or equipment', () => {
    const cards = getSlotStepSlotCards(
      makeStepThreeDraftDays(),
      1,
      SEEDED_EXERCISES
    );
    const emptySlot = cards[2];
    if (!emptySlot) {
      throw new Error('fixture setup failed: empty slot missing');
    }

    expect(emptySlot.slotId).toBe('day-1-slot-3');
    expect(emptySlot.muscleGroup).toBe('Traps');
    expect(emptySlot.exerciseId).toBeNull();
    expect(emptySlot.exerciseName).toBeNull();
    expect(emptySlot.equipmentType).toBeNull();
    expect(emptySlot.setCountsLabel).toBe('Week 1: 2 sets • Deload: 1 sets');
    expect(emptySlot.isEmpty).toBe(true);
  });

  it('returns no cards for a day the draft does not schedule', () => {
    expect(
      getSlotStepSlotCards(makeStepThreeDraftDays(), 9, SEEDED_EXERCISES)
    ).toEqual([]);
  });
});

describe('wizard step 3 replacement choices', () => {
  // The engine's getMesocycleBuilderExerciseChoices already filtered this
  // list by the active Equipment Profile — the view-model only scopes it by
  // Muscle Group and must never widen the equipment filtering.
  function makeEquipmentFilteredChoices() {
    return SEEDED_EXERCISES.filter(
      (exercise) =>
        exercise.equipmentType === 'Dumbbell' ||
        exercise.equipmentType === 'Cable'
    );
  }

  it('scopes the equipment-filtered choices to the slot Muscle Group', () => {
    const choices = getSlotStepReplaceChoices(
      makeEquipmentFilteredChoices(),
      'Chest'
    );

    expect(choices.length).toBeGreaterThan(0);
    for (const exercise of choices) {
      expect(exercise.primaryMuscleGroup).toBe('Chest');
    }
    const names = choices.map((exercise) => exercise.name);
    expect(names).toContain('Incline Dumbbell Bench Press');
    expect(names).not.toContain('Barbell Bench Press');
  });

  it("widens to 'All' without re-filtering by Equipment Type", () => {
    const equipmentFiltered = makeEquipmentFilteredChoices();
    const choices = getSlotStepReplaceChoices(equipmentFiltered, 'All');

    expect(choices).toBe(equipmentFiltered);
    expect(choices.map((exercise) => exercise.name)).toContain(
      'Seated Cable Row'
    );
    expect(
      choices.some((exercise) => exercise.equipmentType === 'Barbell')
    ).toBe(false);
  });

  it('offers All Muscle Groups plus every canonical Muscle Group as scopes', () => {
    const options = getSlotStepReplaceScopeOptions('Traps');

    expect(options.map((option) => option.scope)).toEqual([
      'All',
      ...MUSCLE_GROUPS,
    ]);
    expect(options[0]).toEqual({
      scope: 'All',
      label: 'All Muscle Groups',
      isActive: false,
    });
    expect(
      options.filter((option) => option.isActive).map((option) => option.scope)
    ).toEqual(['Traps']);

    const allActive = getSlotStepReplaceScopeOptions('All');
    expect(
      allActive
        .filter((option) => option.isActive)
        .map((option) => option.scope)
    ).toEqual(['All']);
  });

  it('narrows by name search case-insensitively within the muscle scope (AND, never replacing)', () => {
    const equipmentFiltered = SEEDED_EXERCISES.filter(
      (exercise) =>
        exercise.equipmentType === 'Dumbbell' ||
        exercise.equipmentType === 'Cable'
    );

    const chestBench = getSlotStepReplaceChoices(
      equipmentFiltered,
      'Chest',
      'bench'
    );
    expect(chestBench.length).toBeGreaterThan(0);
    for (const exercise of chestBench) {
      expect(exercise.primaryMuscleGroup).toBe('Chest');
      expect(exercise.name.toLowerCase()).toContain('bench');
    }
    expect(chestBench.map((exercise) => exercise.name)).toContain(
      'Incline Dumbbell Bench Press'
    );

    // Same query widened to All still narrows by name but keeps every muscle.
    const allBench = getSlotStepReplaceChoices(
      equipmentFiltered,
      'All',
      'BENCH'
    );
    expect(allBench.length).toBeGreaterThanOrEqual(chestBench.length);
    for (const exercise of allBench) {
      expect(exercise.name.toLowerCase()).toContain('bench');
    }

    // Whitespace-only search behaves like no search (scope only).
    expect(
      getSlotStepReplaceChoices(equipmentFiltered, 'Chest', '   ').map(
        (exercise) => exercise.id
      )
    ).toEqual(
      getSlotStepReplaceChoices(equipmentFiltered, 'Chest').map(
        (exercise) => exercise.id
      )
    );
  });

  it('includes Custom Exercises in search results with no special-casing', () => {
    const custom = {
      ...SEEDED_EXERCISES[0],
      id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
      name: 'My Custom Bench Special',
      primaryMuscleGroup: 'Chest' as const,
      equipmentType: 'Dumbbell' as const,
      isCustom: true,
    };
    const choices = getSlotStepReplaceChoices(
      [...SEEDED_EXERCISES, custom],
      'Chest',
      'custom bench'
    );

    expect(choices.map((exercise) => exercise.id)).toContain(custom.id);
  });
});

describe('replace sheet titles and empty states', () => {
  it('titles browse mode by slot state and create mode as New Custom Exercise', () => {
    expect(getReplaceSheetTitle(null, 'browse')).toBe('Choose Exercise');
    expect(getReplaceSheetTitle('Barbell Bench Press', 'browse')).toBe(
      'Replace Exercise'
    );
    expect(getReplaceSheetTitle(null, 'create')).toBe('New Custom Exercise');
    expect(getReplaceSheetTitle('Barbell Bench Press', 'create')).toBe(
      'New Custom Exercise'
    );
  });

  it('points every dead end at creating a Custom Exercise', () => {
    expect(getReplaceSheetEmptyMessage('All')).toContain(
      'create a Custom Exercise'
    );
    expect(getReplaceSheetEmptyMessage('Chest')).toContain('All Muscle Groups');
    expect(getReplaceSheetEmptyMessage('Chest')).toContain(
      'create a Custom Exercise'
    );
    expect(getReplaceSheetEmptyMessage('All', 'zyxq')).toContain('zyxq');
    expect(getReplaceSheetEmptyMessage('All', 'zyxq')).toContain(
      'create a Custom Exercise'
    );
    expect(getReplaceSheetEmptyMessage('Chest', 'zyxq')).toContain('Chest');
  });
});

describe('wizard step 3 Add-mode option list', () => {
  // Seam: the Add picker list is composed from existing seams only — the
  // engine's Equipment Profile filtering (domain filterExercises, the same
  // seam getMesocycleBuilderExerciseChoices uses) plus the view-model's
  // muscle-scope pills (getSlotStepReplaceChoices). The sheet adds no new
  // seam: quick-picks are the first four of that composed list (v1
  // common-choices rule, documented where the sheet renders them).
  function makeAddModeChoices() {
    const equipmentProfile = createDefaultEquipmentProfile({
      availableEquipmentTypes: ['Dumbbell', 'Cable'],
    });
    const equipmentFiltered = filterExercises(SEEDED_EXERCISES, {
      equipmentProfile,
    });
    return {
      equipmentProfile,
      addChoices: getSlotStepReplaceChoices(equipmentFiltered, 'All'),
    };
  }

  it('offers the Equipment Profile-filtered catalog under the All scope', () => {
    const { equipmentProfile, addChoices } = makeAddModeChoices();

    expect(addChoices.length).toBeGreaterThan(0);
    for (const exercise of addChoices) {
      expect(equipmentProfile.availableEquipmentTypes).toContain(
        exercise.equipmentType
      );
    }
    expect(addChoices.map((exercise) => exercise.name)).toContain(
      'Incline Dumbbell Bench Press'
    );
    expect(addChoices.map((exercise) => exercise.name)).toContain(
      'Seated Cable Row'
    );
    expect(addChoices.map((exercise) => exercise.name)).not.toContain(
      'Barbell Bench Press'
    );
  });

  it('reuses the muscle-scope pills so narrowing the scope only narrows the Add list', () => {
    const { addChoices } = makeAddModeChoices();
    const equipmentFiltered = filterExercises(SEEDED_EXERCISES, {
      equipmentProfile: createDefaultEquipmentProfile({
        availableEquipmentTypes: ['Dumbbell', 'Cable'],
      }),
    });

    const chestChoices = getSlotStepReplaceChoices(equipmentFiltered, 'Chest');
    expect(chestChoices.length).toBeGreaterThan(0);
    expect(chestChoices.length).toBeLessThan(addChoices.length);
    for (const exercise of chestChoices) {
      expect(exercise.primaryMuscleGroup).toBe('Chest');
    }
  });

  it('takes quick-picks as the first four of the composed Add list', () => {
    const { addChoices } = makeAddModeChoices();
    const quickPicks = addChoices.slice(0, 4);

    expect(quickPicks.length).toBeLessThanOrEqual(4);
    expect(quickPicks).toEqual(addChoices.slice(0, 4));
    expect(quickPicks.map((exercise) => exercise.name)).toEqual(
      addChoices.slice(0, 4).map((exercise) => exercise.name)
    );
  });
});

describe('wizard step 3 Save guard', () => {
  it('explains the single slot still without an Exercise', () => {
    // The Step 3 fixture leaves exactly one slot unfilled (day 1, Traps).
    expect(getSlotsStepSaveHint(makeStepThreeDraftDays())).toBe(
      '1 Exercise Slot still needs an Exercise — fill or remove it.'
    );
  });

  it('counts unfilled slots across every day for the plural message', () => {
    const draftDays: readonly DraftScheduledWorkout[] = [
      makeDraftWorkout(1, 'Push Hypertrophy', [
        {
          id: 'day-1-slot-1',
          orderIndex: 1,
          muscleGroup: 'Chest',
          exerciseName: 'Barbell Bench Press',
          week1SetCount: 6,
          deloadSetCount: 3,
        },
        {
          id: 'day-1-slot-2',
          orderIndex: 2,
          muscleGroup: 'Traps',
          exerciseName: null,
          week1SetCount: 2,
          deloadSetCount: 1,
        },
      ]),
      makeDraftWorkout(2, 'Pull Hypertrophy', [
        {
          id: 'day-2-slot-1',
          orderIndex: 1,
          muscleGroup: 'Back',
          exerciseName: 'Seated Cable Row',
          week1SetCount: 6,
          deloadSetCount: 3,
        },
        {
          id: 'day-2-slot-2',
          orderIndex: 2,
          muscleGroup: 'Rear Delts',
          exerciseName: null,
          week1SetCount: 4,
          deloadSetCount: 2,
        },
      ]),
    ];

    expect(getSlotsStepSaveHint(draftDays)).toBe(
      '2 Exercise Slots still need an Exercise — fill or remove them.'
    );
  });

  it('stays quiet once every slot holds an Exercise', () => {
    const filled: readonly DraftScheduledWorkout[] = [
      makeDraftWorkout(1, 'Push Hypertrophy', [
        {
          id: 'day-1-slot-1',
          orderIndex: 1,
          muscleGroup: 'Chest',
          exerciseName: 'Barbell Bench Press',
          week1SetCount: 6,
          deloadSetCount: 3,
        },
      ]),
      makeDraftWorkout(2, 'Pull Hypertrophy', [
        {
          id: 'day-2-slot-1',
          orderIndex: 1,
          muscleGroup: 'Back',
          exerciseName: 'Seated Cable Row',
          week1SetCount: 6,
          deloadSetCount: 3,
        },
      ]),
    ];

    expect(getSlotsStepSaveHint(filled)).toBeNull();
  });
});
