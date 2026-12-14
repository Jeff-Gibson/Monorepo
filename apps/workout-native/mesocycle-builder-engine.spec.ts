import { describe, expect, it } from 'vitest';
import {
  createCustomExercise,
  createDefaultEquipmentProfile,
  createMaterializedMesocycle,
  DraftScheduledWorkout,
  getDefaultMusclePriorities,
  Mesocycle,
  SEEDED_EXERCISES,
  updateSetRow,
} from '@monorepo/workout-domain';
import {
  addMesocycleBuilderExercise,
  advanceMesocycleBuilderStep,
  findUnfilledSlots,
  getMesocycleBuilderExerciseChoices,
  addMesocycleBuilderExerciseSlot,
  removeMesocycleBuilderExerciseSlot,
  replaceMesocycleBuilderSlotExercise,
  reorderMesocycleBuilderExerciseSlots,
  moveMesocycleBuilderExerciseSlot,
  saveMesocycle,
  startMesocycleBuilder,
  updateMesocycleBuilderMusclePriorities,
  updateMesocycleBuilderStructure,
} from './mesocycle-builder-engine';

interface LoggedSourceMesocycle {
  readonly mesocycle: Mesocycle;
  readonly loggedExerciseId: string;
}

// A realistic clone source: a materialized Mesocycle whose week-one first
// slot has one completed, logged set — exactly what
// extractSeededPrescriptionsFromMesocycles reads.
function makeLoggedSourceMesocycle(): LoggedSourceMesocycle {
  const base = createMaterializedMesocycle({
    name: 'Winter Block',
    workoutsPerWeek: 4,
    microcycleCount: 4,
    loadUnit: 'lbs',
    startMethod: 'CustomPriorities',
    musclePriorities: getDefaultMusclePriorities(),
    now: '2026-02-01T00:00:00.000Z',
  });

  const weekOne = base.microcycles.find((m) => m.weekNumber === 1);
  const firstSlot = weekOne?.workouts[0]?.exerciseSlots[0];
  if (!weekOne || !firstSlot) {
    throw new Error('fixture setup failed: no week-one slot to log');
  }

  const mesocycle = updateSetRow(base, firstSlot.setRows[0].id, {
    loggedLoad: 225,
    loggedReps: 8,
    completed: true,
  });

  return { mesocycle, loggedExerciseId: firstSlot.exerciseId };
}

describe('mesocycle builder engine', () => {
  describe('start methods', () => {
    it('Custom starts from all-Maintain defaults at the Setup step', () => {
      const state = startMesocycleBuilder({
        startMethod: 'CustomPriorities',
        exercises: SEEDED_EXERCISES,
      });

      expect(state.step).toBe('Setup');
      expect(state.startMethod).toBe('CustomPriorities');
      expect(state.templateId).toBeNull();
      expect(state.sourceMesocycleId).toBeNull();
      expect(Object.values(state.musclePriorities)).toEqual(
        Array.from({ length: 14 }, () => 'Maintain')
      );
      // 14 Muscle Groups x 1 pt for Maintain = 14 of the 22-pt budget.
      expect(state.recoveryBudget.usedPoints).toBe(14);
      expect(state.recoveryBudget.remainingPoints).toBe(8);
      expect(state.recoveryBudget.isWithinBudget).toBe(true);
      expect(state.draftWorkouts).toEqual([]);
    });

    it('Prebuilt Template seeds the template default Muscle Priorities and recommended frequency', () => {
      const state = startMesocycleBuilder({
        startMethod: 'PrebuiltTemplate',
        templateId: 'UpperLower',
        exercises: SEEDED_EXERCISES,
      });

      expect(state.step).toBe('Setup');
      expect(state.templateId).toBe('UpperLower');
      expect(state.musclePriorities.Chest).toBe('Emphasize');
      expect(state.musclePriorities.Quads).toBe('Emphasize');
      expect(state.musclePriorities['Side Delts']).toBe('Emphasize');
      expect(state.musclePriorities.Back).toBe('Grow');
      expect(state.musclePriorities.Hamstrings).toBe('Grow');
      expect(state.musclePriorities.Abs).toBe('Maintain');
      // Upper / Lower recommends 4 workouts per week.
      expect(state.structure.workoutsPerWeek).toBe(4);
      expect(state.sourceMesocycleId).toBeNull();
    });

    it('keeps caller-provided structure inputs over the template recommendation', () => {
      const state = startMesocycleBuilder({
        startMethod: 'PrebuiltTemplate',
        templateId: 'FullBody',
        structure: { workoutsPerWeek: 6, microcycleCount: 8, loadUnit: 'kg' },
        exercises: SEEDED_EXERCISES,
      });

      expect(state.structure.workoutsPerWeek).toBe(6);
      expect(state.structure.microcycleCount).toBe(8);
      expect(state.structure.loadUnit).toBe('kg');
    });

    it('rejects a Prebuilt Template start without a templateId', () => {
      expect(() =>
        startMesocycleBuilder({
          startMethod: 'PrebuiltTemplate',
          exercises: SEEDED_EXERCISES,
        })
      ).toThrow(/Prebuilt Template.*templateId/i);
    });

    it('Clone Previous carries the source identity, structure, priorities, and seeded prescriptions', () => {
      const source = makeLoggedSourceMesocycle();
      const state = startMesocycleBuilder({
        startMethod: 'ClonePreviousMesocycle',
        sourceMesocycle: source.mesocycle,
        exercises: SEEDED_EXERCISES,
      });

      expect(state.step).toBe('Setup');
      expect(state.sourceMesocycleId).toBe(source.mesocycle.id);
      expect(state.templateId).toBeNull();
      expect(state.structure.workoutsPerWeek).toBe(4);
      expect(state.structure.microcycleCount).toBe(4);
      expect(state.structure.loadUnit).toBe('lbs');
      expect(state.musclePriorities).toEqual(source.mesocycle.musclePriorities);
      expect(
        state.seededPrescriptionsByExerciseId[source.loggedExerciseId]
      ).toEqual({ targetLoad: 225, targetReps: 8 });
    });

    it('rejects a Clone Previous start without a source Mesocycle', () => {
      expect(() =>
        startMesocycleBuilder({
          startMethod: 'ClonePreviousMesocycle',
          exercises: SEEDED_EXERCISES,
        })
      ).toThrow(/Clone Previous.*source Mesocycle/i);
    });
  });

  describe('structure inputs', () => {
    it('validates name, workouts per week (2-6), and microcycle count (4-8)', () => {
      const started = startMesocycleBuilder({
        startMethod: 'CustomPriorities',
        exercises: SEEDED_EXERCISES,
      });

      const named = updateMesocycleBuilderStructure(started, {
        name: '  Winter Block  ',
      });
      expect(named.structure.name).toBe('  Winter Block  ');
      expect(named.structureValidation.isNamePresent).toBe(true);
      expect(named.structureValidation.isValid).toBe(true);

      const unnamed = updateMesocycleBuilderStructure(named, { name: '   ' });
      expect(unnamed.structureValidation.isNamePresent).toBe(false);
      expect(unnamed.structureValidation.isValid).toBe(false);

      for (const workoutsPerWeek of [1, 7, 4.5]) {
        const state = updateMesocycleBuilderStructure(named, {
          workoutsPerWeek,
        });
        expect(state.structureValidation.isWorkoutsPerWeekInRange).toBe(false);
        expect(state.structureValidation.isValid).toBe(false);
      }
      for (const workoutsPerWeek of [2, 6]) {
        const state = updateMesocycleBuilderStructure(named, {
          workoutsPerWeek,
        });
        expect(state.structureValidation.isWorkoutsPerWeekInRange).toBe(true);
      }

      for (const microcycleCount of [3, 9, 5.5]) {
        const state = updateMesocycleBuilderStructure(named, {
          microcycleCount,
        });
        expect(state.structureValidation.isMicrocycleCountInRange).toBe(false);
        expect(state.structureValidation.isValid).toBe(false);
      }
      for (const microcycleCount of [4, 8]) {
        const state = updateMesocycleBuilderStructure(named, {
          microcycleCount,
        });
        expect(state.structureValidation.isMicrocycleCountInRange).toBe(true);
      }
    });

    it('patches individual structure fields and leaves the rest intact', () => {
      const started = startMesocycleBuilder({
        startMethod: 'PrebuiltTemplate',
        templateId: 'UpperLower',
        exercises: SEEDED_EXERCISES,
      });

      const state = updateMesocycleBuilderStructure(started, {
        name: 'Spring Cut',
        loadUnit: 'kg',
      });

      expect(state.structure.name).toBe('Spring Cut');
      expect(state.structure.loadUnit).toBe('kg');
      expect(state.structure.workoutsPerWeek).toBe(4);
      expect(state.structure.microcycleCount).toBe(4);
      expect(state.startMethod).toBe('PrebuiltTemplate');
      expect(state.templateId).toBe('UpperLower');
      expect(state.musclePriorities.Chest).toBe('Emphasize');
    });
  });

  describe('Recovery Budget', () => {
    it('revalidates used and remaining points across all 14 Muscle Groups', () => {
      const started = updateMesocycleBuilderStructure(
        startMesocycleBuilder({
          startMethod: 'CustomPriorities',
          exercises: SEEDED_EXERCISES,
        }),
        { name: 'Winter Block' }
      );

      // 4 Emphasize (3 pts) + 1 Grow (2 pts) + 9 Maintain (1 pt) = 23 pts.
      const overBudget = updateMesocycleBuilderMusclePriorities(started, {
        Chest: 'Emphasize',
        Back: 'Emphasize',
        Quads: 'Emphasize',
        Biceps: 'Emphasize',
        Hamstrings: 'Grow',
      });

      expect(overBudget.recoveryBudget.counts).toEqual({
        Emphasize: 4,
        Grow: 1,
        Maintain: 9,
      });
      expect(overBudget.recoveryBudget.usedPoints).toBe(23);
      expect(overBudget.recoveryBudget.maxPoints).toBe(22);
      expect(overBudget.recoveryBudget.remainingPoints).toBe(-1);
      expect(overBudget.recoveryBudget.isWithinBudget).toBe(false);
      expect(overBudget.musclePriorities.Chest).toBe('Emphasize');
      expect(overBudget.musclePriorities.Abs).toBe('Maintain');

      const backWithin = updateMesocycleBuilderMusclePriorities(overBudget, {
        Biceps: 'Maintain',
      });
      expect(backWithin.recoveryBudget.usedPoints).toBe(21);
      expect(backWithin.recoveryBudget.remainingPoints).toBe(1);
      expect(backWithin.recoveryBudget.isWithinBudget).toBe(true);
    });
  });

  describe('wizard flow', () => {
    it('advances Setup → Budget → Slots with the state each step needs', () => {
      const setup = updateMesocycleBuilderStructure(
        startMesocycleBuilder({
          startMethod: 'CustomPriorities',
          exercises: SEEDED_EXERCISES,
        }),
        { name: 'Winter Block', workoutsPerWeek: 3, microcycleCount: 5 }
      );
      expect(setup.canAdvance).toBe(true);
      expect(setup.canSave).toBe(false);

      const budget = advanceMesocycleBuilderStep(setup);
      expect(budget.step).toBe('Budget');
      expect(budget.structure.name).toBe('Winter Block');
      expect(budget.musclePriorities.Chest).toBe('Maintain');
      expect(budget.recoveryBudget.isWithinBudget).toBe(true);
      expect(budget.draftWorkouts).toEqual([]);
      expect(budget.canSave).toBe(false);

      const slots = advanceMesocycleBuilderStep(budget);
      expect(slots.step).toBe('Slots');
      expect(slots.canAdvance).toBe(false);
      expect(slots.canSave).toBe(true);
      expect(slots.draftWorkouts).toHaveLength(3);
      expect(slots.draftWorkouts[0].dayNumber).toBe(1);
      expect(slots.draftWorkouts[0].label).toBe('Full Body A');
      expect(slots.draftWorkouts[1].label).toBe('Full Body B');
      expect(slots.draftWorkouts[2].label).toBe('Full Body C');
      for (const day of slots.draftWorkouts) {
        for (const slot of day.slots) {
          expect(slot.exerciseId).not.toBeNull();
        }
      }
    });

    it('blocks advancing from Setup while structure inputs are invalid', () => {
      const unnamed = startMesocycleBuilder({
        startMethod: 'CustomPriorities',
        exercises: SEEDED_EXERCISES,
      });
      expect(unnamed.structureValidation.isValid).toBe(false);
      expect(unnamed.canAdvance).toBe(false);

      const blocked = advanceMesocycleBuilderStep(unnamed);
      expect(blocked.step).toBe('Setup');
      expect(blocked).toBe(unnamed);
    });

    it('blocks advancing from Budget while over budget, then passes once corrected', () => {
      const budget = advanceMesocycleBuilderStep(
        updateMesocycleBuilderStructure(
          startMesocycleBuilder({
            startMethod: 'CustomPriorities',
            exercises: SEEDED_EXERCISES,
          }),
          { name: 'Winter Block' }
        )
      );

      const overBudget = updateMesocycleBuilderMusclePriorities(budget, {
        Chest: 'Emphasize',
        Back: 'Emphasize',
        Quads: 'Emphasize',
        Biceps: 'Emphasize',
        Hamstrings: 'Grow',
      });
      expect(overBudget.canAdvance).toBe(false);

      const blocked = advanceMesocycleBuilderStep(overBudget);
      expect(blocked.step).toBe('Budget');
      expect(blocked.draftWorkouts).toEqual([]);

      const corrected = updateMesocycleBuilderMusclePriorities(overBudget, {
        Biceps: 'Maintain',
      });
      expect(corrected.canAdvance).toBe(true);

      const slots = advanceMesocycleBuilderStep(corrected);
      expect(slots.step).toBe('Slots');
    });
  });

  describe('draft schedule', () => {
    it('auto-fills every slot through the active Equipment Profile', () => {
      const dumbbellsAndCables = createDefaultEquipmentProfile({
        availableEquipmentTypes: ['Dumbbell', 'Cable'],
      });
      const slots = advanceMesocycleBuilderStep(
        advanceMesocycleBuilderStep(
          updateMesocycleBuilderStructure(
            startMesocycleBuilder({
              startMethod: 'CustomPriorities',
              equipmentProfile: dumbbellsAndCables,
              exercises: SEEDED_EXERCISES,
            }),
            { name: 'Winter Block', workoutsPerWeek: 4 }
          )
        )
      );

      expect(slots.draftWorkouts.length).toBeGreaterThan(0);
      for (const day of slots.draftWorkouts) {
        expect(day.slots.length).toBeGreaterThan(0);
        for (const slot of day.slots) {
          expect(slot.exerciseId).not.toBeNull();
        }
      }

      // Every auto-filled Exercise uses only the profile's Equipment Types:
      // the seeded catalog's Barbell Bench Press (id ...0002) and every
      // Machine or Bodyweight movement must be absent.
      const filledIds = slots.draftWorkouts.flatMap((day) =>
        day.slots.map((slot) => slot.exerciseId)
      );
      expect(filledIds).not.toContain('00000000-0000-4000-8000-000000000002');
      for (const id of filledIds) {
        const exercise = slots.exercises.find((ex) => ex.id === id);
        if (!exercise) {
          throw new Error(`auto-fill chose an unknown Exercise: ${id}`);
        }
        expect(dumbbellsAndCables.availableEquipmentTypes).toContain(
          exercise.equipmentType
        );
      }
      expect(slots.canSave).toBe(true);
    });
  });

  describe('slot operations', () => {
    function makeSlotsState(
      equipmentProfile?: ReturnType<typeof createDefaultEquipmentProfile>
    ) {
      return advanceMesocycleBuilderStep(
        advanceMesocycleBuilderStep(
          updateMesocycleBuilderStructure(
            startMesocycleBuilder({
              startMethod: 'PrebuiltTemplate',
              templateId: 'UpperLower',
              equipmentProfile,
              exercises: SEEDED_EXERCISES,
            }),
            { name: 'Winter Block' }
          )
        )
      );
    }

    it('remove leaves the slot out and compacts the remaining orderIndex', () => {
      const slots = makeSlotsState();
      const dayOne = slots.draftWorkouts[0];
      expect(dayOne.slots.length).toBeGreaterThan(2);

      const victim = dayOne.slots[2];
      const without = removeMesocycleBuilderExerciseSlot(slots, {
        dayNumber: dayOne.dayNumber,
        slotId: victim.id,
      });

      const dayOneAfter = without.draftWorkouts[0];
      expect(dayOneAfter.slots.some((s) => s.id === victim.id)).toBe(false);
      expect(dayOneAfter.slots.length).toBe(dayOne.slots.length - 1);
      dayOneAfter.slots.forEach((slot, index) => {
        expect(slot.orderIndex).toBe(index + 1);
      });

      // Other days keep their slots and their order untouched.
      expect(without.draftWorkouts[1]).toBe(slots.draftWorkouts[1]);
      expect(without.canSave).toBe(true);
    });

    it('replace swaps the Exercise and realigns the Primary Muscle Group', () => {
      const slots = makeSlotsState();
      const dayOne = slots.draftWorkouts[0];
      const target = dayOne.slots[0];
      const replacement = SEEDED_EXERCISES.find(
        (ex) => ex.name === 'Neutral Grip Lat Pulldown'
      );
      if (!replacement) {
        throw new Error('fixture setup failed: replacement exercise missing');
      }
      expect(target.muscleGroup).not.toBe(replacement.primaryMuscleGroup);

      const replaced = replaceMesocycleBuilderSlotExercise(slots, {
        dayNumber: dayOne.dayNumber,
        slotId: target.id,
        exerciseId: replacement.id,
      });

      const slotAfter = replaced.draftWorkouts[0].slots.find(
        (s) => s.id === target.id
      );
      if (!slotAfter) {
        throw new Error('fixture setup failed: replaced slot missing');
      }
      expect(slotAfter.exerciseId).toBe(replacement.id);
      expect(slotAfter.muscleGroup).toBe(replacement.primaryMuscleGroup);
      expect(slotAfter.muscleGroup).toBe('Back');
      expect(slotAfter.orderIndex).toBe(target.orderIndex);
      expect(slotAfter.week1SetCount).toBe(target.week1SetCount);
      expect(replaced.canSave).toBe(true);
    });

    it('adds the chosen Exercise at the end of the day and leaves Save gating unchanged', () => {
      const slots = makeSlotsState();
      const dayOne = slots.draftWorkouts[0];
      const addition = SEEDED_EXERCISES.find(
        (ex) => ex.name === 'Kneeling Cable Crunch'
      );
      if (!addition) {
        throw new Error('fixture setup failed: addition exercise missing');
      }

      const added = addMesocycleBuilderExerciseSlot(slots, {
        dayNumber: dayOne.dayNumber,
        exerciseId: addition.id,
      });

      const dayOneAfter = added.draftWorkouts[0];
      expect(dayOneAfter.slots.length).toBe(dayOne.slots.length + 1);
      const tail = dayOneAfter.slots[dayOneAfter.slots.length - 1];
      if (!tail) {
        throw new Error('fixture setup failed: added slot missing');
      }
      expect(tail.exerciseId).toBe(addition.id);
      expect(tail.muscleGroup).toBe(addition.primaryMuscleGroup);
      expect(tail.orderIndex).toBe(dayOne.slots.length + 1);
      expect(added.canSave).toBe(true);

      // Other days keep their object identity; removing the added slot restores the count
      expect(added.draftWorkouts[1]).toBe(slots.draftWorkouts[1]);
      const removed = removeMesocycleBuilderExerciseSlot(added, {
        dayNumber: dayOne.dayNumber,
        slotId: tail.id,
      });
      expect(removed.draftWorkouts[0].slots.length).toBe(dayOne.slots.length);
      expect(removed.canSave).toBe(true);
    });

    it('offers replacement choices filtered by the active Equipment Profile', () => {
      const dumbbellsAndCables = createDefaultEquipmentProfile({
        availableEquipmentTypes: ['Dumbbell', 'Cable'],
      });
      const slots = makeSlotsState(dumbbellsAndCables);
      const choices = getMesocycleBuilderExerciseChoices(slots);

      expect(choices.length).toBeGreaterThan(0);
      for (const exercise of choices) {
        expect(dumbbellsAndCables.availableEquipmentTypes).toContain(
          exercise.equipmentType
        );
      }
      const names = choices.map((ex) => ex.name);
      expect(names).toContain('Incline Dumbbell Bench Press');
      expect(names).not.toContain('Barbell Bent-Over Row');
      expect(names).not.toContain('Standing Calf Raise');

      // Without a profile, the full catalog (all Equipment Types) is offered.
      const unfiltered = getMesocycleBuilderExerciseChoices(makeSlotsState());
      expect(unfiltered.map((ex) => ex.name)).toContain(
        'Barbell Bent-Over Row'
      );
    });

    it('reorders slots into the requested permutation with contiguous order and leaves Save gating unchanged', () => {
      const slots = makeSlotsState();
      const dayOne = slots.draftWorkouts[0];
      expect(dayOne.slots.length).toBeGreaterThan(2);
      const beforeIds = dayOne.slots.map((s) => s.id);
      const reversedIds = [...beforeIds].reverse();

      const reordered = reorderMesocycleBuilderExerciseSlots(slots, {
        dayNumber: dayOne.dayNumber,
        orderedSlotIds: reversedIds,
      });

      const dayOneAfter = reordered.draftWorkouts[0];
      expect(dayOneAfter.slots.map((s) => s.id)).toEqual(reversedIds);
      dayOneAfter.slots.forEach((slot, index) => {
        expect(slot.orderIndex).toBe(index + 1);
        // Nothing but position changes: the Exercise and set plan ride along
        const before = dayOne.slots.find((s) => s.id === slot.id);
        expect(slot.exerciseId).toBe(before?.exerciseId);
        expect(slot.week1SetCount).toBe(before?.week1SetCount);
      });

      // Other days keep their object identity; Save stays gated open.
      expect(reordered.draftWorkouts[1]).toBe(slots.draftWorkouts[1]);
      expect(reordered.canSave).toBe(true);
    });

    it('moves one slot up or down with the neighbour swap and clamps at the ends', () => {
      const slots = makeSlotsState();
      const dayOne = slots.draftWorkouts[0];
      expect(dayOne.slots.length).toBeGreaterThan(2);
      const [first, second, third] = dayOne.slots;
      if (!first || !second || !third) {
        throw new Error('fixture setup failed: day one needs 3 slots');
      }

      // Move the middle slot up: it swaps with the head
      const movedUp = moveMesocycleBuilderExerciseSlot(slots, {
        dayNumber: dayOne.dayNumber,
        slotId: second.id,
        direction: 'up',
      });
      expect(movedUp.draftWorkouts[0].slots.map((s) => s.id)).toEqual([
        second.id,
        first.id,
        ...dayOne.slots.slice(2).map((s) => s.id),
      ]);
      expect(movedUp.draftWorkouts[0].slots.map((s) => s.orderIndex)).toEqual(
        movedUp.draftWorkouts[0].slots.map((_, index) => index + 1)
      );

      // Move the head down restores the original arrangement
      const movedDown = moveMesocycleBuilderExerciseSlot(movedUp, {
        dayNumber: dayOne.dayNumber,
        slotId: second.id,
        direction: 'down',
      });
      expect(movedDown.draftWorkouts[0].slots.map((s) => s.id)).toEqual(
        dayOne.slots.map((s) => s.id)
      );

      // Clamped ends and unknown slots leave the state untouched
      expect(
        moveMesocycleBuilderExerciseSlot(slots, {
          dayNumber: dayOne.dayNumber,
          slotId: first.id,
          direction: 'up',
        })
      ).toBe(slots);
      const last = dayOne.slots[dayOne.slots.length - 1];
      if (!last) {
        throw new Error('fixture setup failed: day one tail missing');
      }
      expect(
        moveMesocycleBuilderExerciseSlot(slots, {
          dayNumber: dayOne.dayNumber,
          slotId: last.id,
          direction: 'down',
        })
      ).toBe(slots);
      expect(
        moveMesocycleBuilderExerciseSlot(slots, {
          dayNumber: dayOne.dayNumber,
          slotId: 'does-not-exist',
          direction: 'up',
        })
      ).toBe(slots);
    });

    it('narrows choices by name search ANDed with the Equipment Profile', () => {
      const dumbbellsAndCables = createDefaultEquipmentProfile({
        availableEquipmentTypes: ['Dumbbell', 'Cable'],
      });
      const slots = makeSlotsState(dumbbellsAndCables);

      const bench = getMesocycleBuilderExerciseChoices(slots, 'bench');
      expect(bench.length).toBeGreaterThan(0);
      for (const exercise of bench) {
        expect(exercise.name.toLowerCase()).toContain('bench');
        expect(dumbbellsAndCables.availableEquipmentTypes).toContain(
          exercise.equipmentType
        );
      }
      expect(bench.map((ex) => ex.name)).toContain(
        'Incline Dumbbell Bench Press'
      );
      // Barbell Bench Press matches the name but not the profile.
      expect(bench.map((ex) => ex.name)).not.toContain('Barbell Bench Press');

      // Case-insensitive and trimmed.
      expect(
        getMesocycleBuilderExerciseChoices(slots, '  BENCH  ').map(
          (ex) => ex.id
        )
      ).toEqual(bench.map((ex) => ex.id));
    });

    it('appends a Custom Exercise to the catalog without touching slots', () => {
      const slots = makeSlotsState();
      const custom = createCustomExercise({
        name: 'My Custom Bench Special',
        primaryMuscleGroup: 'Chest',
        equipmentType: 'Dumbbell',
        minLoadIncrement: 2.5,
      });

      const withCustom = addMesocycleBuilderExercise(slots, custom);
      expect(withCustom.exercises.map((ex) => ex.id)).toContain(custom.id);
      expect(withCustom.draftWorkouts).toBe(slots.draftWorkouts);
      expect(getMesocycleBuilderExerciseChoices(withCustom)).toContain(custom);

      // Idempotent on the same id.
      expect(addMesocycleBuilderExercise(withCustom, custom)).toBe(withCustom);
    });
  });

  describe('unfilled slot scan', () => {
    it('lists every slot without an Exercise as a day/slot ref in schedule order', () => {
      const seeded = SEEDED_EXERCISES[0];
      if (!seeded) {
        throw new Error('fixture setup failed: seed catalog is empty');
      }
      const draft: readonly DraftScheduledWorkout[] = [
        {
          dayNumber: 1,
          label: 'Push Hypertrophy',
          slots: [
            {
              id: 'day-1-slot-1',
              orderIndex: 1,
              muscleGroup: 'Chest',
              exerciseId: null,
              week1SetCount: 6,
              deloadSetCount: 3,
            },
            {
              id: 'day-1-slot-2',
              orderIndex: 2,
              muscleGroup: 'Traps',
              exerciseId: seeded.id,
              week1SetCount: 2,
              deloadSetCount: 1,
            },
          ],
        },
        {
          dayNumber: 2,
          label: 'Pull Hypertrophy',
          slots: [
            {
              id: 'day-2-slot-1',
              orderIndex: 1,
              muscleGroup: 'Back',
              exerciseId: null,
              week1SetCount: 6,
              deloadSetCount: 3,
            },
          ],
        },
      ];

      expect(findUnfilledSlots(draft)).toEqual([
        { dayNumber: 1, slotId: 'day-1-slot-1' },
        { dayNumber: 2, slotId: 'day-2-slot-1' },
      ]);
    });

    it('returns no refs for an empty draft or a fully auto-filled one', () => {
      expect(findUnfilledSlots([])).toEqual([]);

      const slots = advanceMesocycleBuilderStep(
        advanceMesocycleBuilderStep(
          updateMesocycleBuilderStructure(
            startMesocycleBuilder({
              startMethod: 'CustomPriorities',
              exercises: SEEDED_EXERCISES,
            }),
            { name: 'Winter Block' }
          )
        )
      );
      expect(slots.canSave).toBe(true);
      expect(findUnfilledSlots(slots.draftWorkouts)).toEqual([]);
    });
  });

  describe('Save', () => {
    const NOW = '2026-03-01T00:00:00.000Z';

    it('materializes the Mesocycle with the Deload week and Week-1 set counts', () => {
      const slots = advanceMesocycleBuilderStep(
        advanceMesocycleBuilderStep(
          updateMesocycleBuilderStructure(
            startMesocycleBuilder({
              startMethod: 'PrebuiltTemplate',
              templateId: 'UpperLower',
              exercises: SEEDED_EXERCISES,
            }),
            {
              name: '  Winter Block  ',
              workoutsPerWeek: 3,
              microcycleCount: 5,
              loadUnit: 'kg',
            }
          )
        )
      );

      // Slot operations survive into the materialized plan.
      const dayOne = slots.draftWorkouts[0];
      const trimmed = removeMesocycleBuilderExerciseSlot(slots, {
        dayNumber: dayOne.dayNumber,
        slotId: dayOne.slots[0].id,
      });
      expect(trimmed.canSave).toBe(true);

      const saved = saveMesocycle(trimmed, { now: NOW });

      expect(saved.name).toBe('Winter Block');
      expect(saved.workoutsPerWeek).toBe(3);
      expect(saved.microcycleCount).toBe(5);
      expect(saved.loadUnit).toBe('kg');
      expect(saved.startMethod).toBe('PrebuiltTemplate');
      expect(saved.templateId).toBe('UpperLower');
      expect(saved.sourceMesocycleId).toBeNull();
      expect(saved.status).toBe('Active');
      expect(saved.createdAt).toBe(NOW);

      // Five Microcycles: four accumulation weeks, then the Deload.
      expect(saved.microcycles).toHaveLength(5);
      const weekOne = saved.microcycles[0];
      const deload = saved.microcycles[4];
      expect(weekOne.weekNumber).toBe(1);
      expect(weekOne.isDeload).toBe(false);
      expect(weekOne.targetRir).toBe(3);
      expect(deload.weekNumber).toBe(5);
      expect(deload.isDeload).toBe(true);
      expect(deload.targetRir).toBe(4);

      // Week 1 mirrors the edited draft: same slots, same Exercises, and
      // one Set Row per planned Week-1 set.
      const draftDayOne = trimmed.draftWorkouts[0];
      const savedDayOne = weekOne.workouts.find(
        (w) => w.dayNumber === draftDayOne.dayNumber
      );
      if (!savedDayOne) {
        throw new Error('fixture setup failed: saved day missing');
      }
      expect(savedDayOne.status).toBe('Planned');
      expect(savedDayOne.exerciseSlots).toHaveLength(draftDayOne.slots.length);
      draftDayOne.slots.forEach((draftSlot, index) => {
        const savedSlot = savedDayOne.exerciseSlots[index];
        if (!savedSlot) {
          throw new Error('fixture setup failed: saved slot missing');
        }
        expect(savedSlot.exerciseId).toBe(draftSlot.exerciseId);
        expect(savedSlot.muscleGroup).toBe(draftSlot.muscleGroup);
        expect(savedSlot.orderIndex).toBe(draftSlot.orderIndex);
        expect(savedSlot.setRows).toHaveLength(draftSlot.week1SetCount);
        expect(
          savedSlot.setRows.every((sr) => sr.prescription.targetRir === 3)
        ).toBe(true);
      });

      // The Deload halves the working sets, floor to a minimum of one.
      const deloadDayOne = deload.workouts.find(
        (w) => w.dayNumber === draftDayOne.dayNumber
      );
      if (!deloadDayOne) {
        throw new Error('fixture setup failed: deload day missing');
      }
      draftDayOne.slots.forEach((draftSlot, index) => {
        const deloadSlot = deloadDayOne.exerciseSlots[index];
        if (!deloadSlot) {
          throw new Error('fixture setup failed: deload slot missing');
        }
        expect(deloadSlot.setRows).toHaveLength(
          Math.max(1, Math.floor(draftSlot.week1SetCount / 2))
        );
        expect(
          deloadSlot.setRows.every((sr) => sr.prescription.targetRir === 4)
        ).toBe(true);
      });
    });

    it('seeds Week-1 Prescriptions from the cloned source Mesocycle', () => {
      const source = makeLoggedSourceMesocycle();
      const slots = advanceMesocycleBuilderStep(
        advanceMesocycleBuilderStep(
          updateMesocycleBuilderStructure(
            startMesocycleBuilder({
              startMethod: 'ClonePreviousMesocycle',
              sourceMesocycle: source.mesocycle,
              exercises: SEEDED_EXERCISES,
            }),
            { name: 'Spring Block' }
          )
        )
      );
      expect(slots.canSave).toBe(true);

      const saved = saveMesocycle(slots, { now: NOW });

      expect(saved.sourceMesocycleId).toBe(source.mesocycle.id);
      expect(saved.startMethod).toBe('ClonePreviousMesocycle');

      const weekOneSlots = saved.microcycles
        .find((m) => m.weekNumber === 1)
        ?.workouts.flatMap((w) => w.exerciseSlots);
      if (!weekOneSlots) {
        throw new Error('fixture setup failed: week-one slots missing');
      }

      const seededSlot = weekOneSlots.find(
        (s) => s.exerciseId === source.loggedExerciseId
      );
      if (!seededSlot) {
        throw new Error('fixture setup failed: seeded slot missing');
      }
      expect(seededSlot.setRows[0].prescription.targetLoad).toBe(225);
      expect(seededSlot.setRows[0].prescription.targetReps).toBe(8);

      const unseededSlot = weekOneSlots.find(
        (s) => s.exerciseId !== source.loggedExerciseId
      );
      if (!unseededSlot) {
        throw new Error('fixture setup failed: unseeded slot missing');
      }
      expect(unseededSlot.setRows[0].prescription.targetLoad).toBeNull();
      expect(unseededSlot.setRows[0].prescription.targetReps).toBeNull();
    });

    it('refuses to Save outside the Slots step or with unfilled slots', () => {
      const setup = updateMesocycleBuilderStructure(
        startMesocycleBuilder({
          startMethod: 'CustomPriorities',
          exercises: SEEDED_EXERCISES,
        }),
        { name: 'Winter Block' }
      );
      expect(() => saveMesocycle(setup, { now: NOW })).toThrow(/Slots step/);

      const barbellOnlyTraps = createCustomExercise({
        name: 'Barbell Only Shrug',
        primaryMuscleGroup: 'Traps',
        equipmentType: 'Barbell',
        minLoadIncrement: 5,
      });
      const noBarbell = createDefaultEquipmentProfile({
        availableEquipmentTypes: ['Dumbbell', 'Cable'],
      });
      const slots = advanceMesocycleBuilderStep(
        advanceMesocycleBuilderStep(
          updateMesocycleBuilderMusclePriorities(
            updateMesocycleBuilderStructure(
              startMesocycleBuilder({
                startMethod: 'CustomPriorities',
                structure: { name: 'Winter Block' },
                exercises: [
                  ...SEEDED_EXERCISES.filter(
                    (ex) => ex.primaryMuscleGroup !== 'Traps'
                  ),
                  barbellOnlyTraps,
                ],
                equipmentProfile: noBarbell,
              }),
              { name: 'Winter Block' }
            ),
            { Traps: 'Grow' }
          )
        )
      );

      const unfilled = slots.draftWorkouts
        .flatMap((day) => day.slots)
        .filter((s) => s.exerciseId === null);
      expect(unfilled.length).toBeGreaterThan(0);
      expect(slots.canSave).toBe(false);
      expect(() => saveMesocycle(slots, { now: NOW })).toThrow(
        /without an Exercise/i
      );
    });
  });
});
