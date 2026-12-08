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
 * The Exercise Slot the replace sheet is editing. The sheet's muscle scope
 * starts at the slot's own Primary Muscle Group; widening to All Muscle
 * Groups keeps the engine's realignment law reachable (a replacement from
 * another muscle retargets the slot).
 */
export interface ReplaceTargetSlot extends MesocycleBuilderSlotRef {
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseName: string | null;
}

interface ReplaceExerciseSheetProps {
  readonly wizard: MesocycleBuilderState;
  readonly target: ReplaceTargetSlot;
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
  // Add mode reuses this sheet in Choose Exercise mode: the screen passes a
  // placeholder slotId ('') since there is no slot yet. The title already
  // reads Choose Exercise when no Exercise is set; the subtitle names the day.
  const isAddMode = target.slotId === '';
  const quickPicks = scopedChoices.slice(0, 4);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.replaceSheetCard}>
          <Text style={styles.replaceSheetTitle}>
            {target.exerciseName === null
              ? 'Choose Exercise'
              : 'Replace Exercise'}
          </Text>
          <Text style={styles.replaceSheetSubtitle}>
            {isAddMode
              ? `Day ${target.dayNumber} • Add Exercise`
              : `Day ${target.dayNumber} • ${target.muscleGroup}`}
            {!isAddMode &&
              (target.exerciseName === null
                ? ' — Empty Slot'
                : ` — ${target.exerciseName}`)}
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
                  accessibilityLabel={`Choose ${exercise.name}`}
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
