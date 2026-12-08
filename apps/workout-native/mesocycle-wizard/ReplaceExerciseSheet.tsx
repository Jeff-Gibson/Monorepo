import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
import { PALETTE, optionPillStyles } from '../shared-ui';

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
 * The full Exercise catalog filtered by the active Equipment Profile and
 * scoped by Muscle Group — the Choose / Replace sheet behind every
 * slot card.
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

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.replaceSheetCard}>
          <Text style={styles.replaceSheetTitle}>
            {target.mode === 'replace' && target.exerciseName !== null
              ? 'Replace Exercise'
              : 'Choose Exercise'}
          </Text>
          <Text style={styles.replaceSheetSubtitle}>
            {target.mode === 'add'
              ? `Day ${target.dayNumber} • Add Exercise`
              : `Day ${target.dayNumber} • ${target.muscleGroup}${
                  target.exerciseName === null
                    ? ' — Empty Slot'
                    : ` — ${target.exerciseName}`
                }`}
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.replaceScopeRow}
          >
            {getSlotStepReplaceScopeOptions(scope).map((option) => (
              <Pressable
                key={option.scope}
                style={[
                  optionPillStyles.optionPill,
                  option.isActive && optionPillStyles.optionPillActive,
                ]}
                onPress={() => onSelectScope(option.scope)}
              >
                <Text
                  style={[
                    optionPillStyles.optionPillText,
                    option.isActive && optionPillStyles.optionPillTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView
            style={styles.replaceList}
            contentContainerStyle={styles.replaceListBody}
          >
            {quickPicks.length > 0 && (
              <View style={styles.quickPickRow}>
                {quickPicks.map((exercise) => (
                  <Pressable
                    key={`quick-${exercise.id}`}
                    style={styles.quickPickChip}
                    onPress={() => onChooseExercise(exercise.id)}
                    accessibilityLabel={`Quick pick ${exercise.name}`}
                  >
                    <Text style={styles.quickPickText}>+ {exercise.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {scopedChoices.length === 0 ? (
              <Text style={styles.replaceEmptyText}>
                {scope === 'All'
                  ? 'No Exercises match the active Equipment Profile.'
                  : `No ${scope} Exercises match the active Equipment Profile — try All Muscle Groups.`}
              </Text>
            ) : (
              scopedChoices.map((exercise) => (
                <Pressable
                  key={exercise.id}
                  style={styles.replaceOptionRow}
                  onPress={() => onChooseExercise(exercise.id)}
                  accessibilityLabel={
                    isAddMode ? `Choose ${exercise.name}` : undefined
                  }
                >
                  <Text style={styles.replaceOptionName}>{exercise.name}</Text>
                  <Text style={styles.replaceOptionDetail}>
                    {exercise.primaryMuscleGroup} • {exercise.equipmentType}
                  </Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: PALETTE.backdrop,
    justifyContent: 'center',
    padding: 16,
  },
  replaceSheetCard: {
    backgroundColor: PALETTE.modalBg,
    borderColor: PALETTE.modalLine,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 10,
    maxHeight: '82%',
  },
  replaceSheetTitle: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: '700',
  },
  replaceSheetSubtitle: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  replaceScopeRow: {
    gap: 6,
    paddingVertical: 2,
  },
  quickPickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickPickChip: {
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.chipFill,
    borderColor: PALETTE.chipLine,
    borderWidth: 1,
    borderRadius: 10,
  },
  quickPickText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
  },
  replaceList: {
    flexGrow: 0,
  },
  replaceListBody: {
    gap: 8,
    paddingBottom: 4,
  },
  replaceOptionRow: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 3,
  },
  replaceOptionName: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
  },
  replaceOptionDetail: {
    color: PALETTE.muted,
    fontSize: 11,
  },
  replaceEmptyText: {
    color: PALETTE.dim,
    fontSize: 12,
    lineHeight: 18,
    paddingVertical: 12,
  },
});
