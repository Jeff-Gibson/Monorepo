import { PrimaryMuscleGroup } from '@monorepo/workout-domain';
import {
  getMesocycleBuilderExerciseChoices,
  MesocycleBuilderSlotRef,
  MesocycleBuilderState,
} from '../mesocycle-builder-engine';
import {
  getSlotStepReplaceChoices,
  getSlotStepReplaceScopeOptions,
  SlotStepReplaceScope,
} from '../mesocycle-wizard-view-model';
import {
  ExercisePickerSheet,
  ExercisePickerScopeOption,
} from './ExercisePickerSheet';

/**
 * The Exercise sheet's target. Add and Replace are explicit modes — never a
 * sentinel slotId — so the sheet always knows whether a slot exists. The
 * screen passes `{ mode: 'add', dayNumber }` for a new slot, and SlotsStep
 * passes the filled (or empty) slot for a replacement.
 */
export interface ReplaceTargetSlot extends MesocycleBuilderSlotRef {
  readonly mode: 'replace';
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseName: string | null;
}

export interface AddTargetSlot {
  readonly mode: 'add';
  readonly dayNumber: number;
}

export type ExerciseSheetTarget = AddTargetSlot | ReplaceTargetSlot;

interface ReplaceExerciseSheetProps {
  readonly wizard: MesocycleBuilderState;
  readonly target: ExerciseSheetTarget;
  readonly scope: SlotStepReplaceScope;
  readonly onSelectScope: (scope: SlotStepReplaceScope) => void;
  readonly onChooseExercise: (exerciseId: string) => void;
  readonly onClose: () => void;
}

/**
 * Wizard wiring over the reusable ExercisePickerSheet: the full Exercise
 * catalog filtered by the active Equipment Profile, scoped by Muscle
 * Group. Any future "add an Exercise" surface reuses ExercisePickerSheet
 * directly with its own catalog mapping — this wrapper stays wizard-only.
 */
export function ReplaceExerciseSheet({
  wizard,
  target,
  scope,
  onSelectScope,
  onChooseExercise,
  onClose,
}: ReplaceExerciseSheetProps): React.ReactElement {
  const exerciseChoices = getMesocycleBuilderExerciseChoices(wizard);
  const scopedChoices = getSlotStepReplaceChoices(exerciseChoices, scope);
  // Quick-picks are an Add-mode shortcut only: the first four of the scoped
  // list (v1 common-choices rule). The Replace sheet keeps its existing
  // single list, so a replacement never duplicates the main list.
  const isAddMode = target.mode === 'add';
  const quickPicks = isAddMode ? scopedChoices.slice(0, 4) : [];
  const scopeOptions: readonly ExercisePickerScopeOption<SlotStepReplaceScope>[] =
    getSlotStepReplaceScopeOptions(scope);

  return (
    <ExercisePickerSheet
      title={
        target.mode === 'replace' && target.exerciseName !== null
          ? 'Replace Exercise'
          : 'Choose Exercise'
      }
      subtitle={
        target.mode === 'add'
          ? `Day ${target.dayNumber} • Add Exercise`
          : `Day ${target.dayNumber} • ${target.muscleGroup}${
              target.exerciseName === null
                ? ' — Empty Slot'
                : ` — ${target.exerciseName}`
            }`
      }
      scopeOptions={scopeOptions}
      onSelectScope={onSelectScope}
      quickPicks={quickPicks}
      exercises={scopedChoices}
      emptyText={
        scope === 'All'
          ? 'No Exercises match the active Equipment Profile.'
          : `No ${scope} Exercises match the active Equipment Profile — try All Muscle Groups.`
      }
      isAddMode={isAddMode}
      onChooseExercise={onChooseExercise}
      onClose={onClose}
    />
  );
}
