import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CreateCustomExerciseInput,
  EQUIPMENT_TYPES,
  EquipmentType,
  MUSCLE_GROUPS,
  PrimaryMuscleGroup,
  SecondaryMuscleGroup,
} from '@monorepo/workout-domain';
import {
  getMesocycleBuilderExerciseChoices,
  MesocycleBuilderSlotRef,
  MesocycleBuilderState,
} from '../mesocycle-builder-engine';
import {
  getReplaceSheetEmptyMessage,
  getReplaceSheetTitle,
  getSlotStepReplaceChoices,
  getSlotStepReplaceScopeOptions,
  SlotStepReplaceScope,
} from '../mesocycle-wizard-view-model';
import { errorToMessage, PALETTE, optionPillStyles } from '../shared-ui';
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
  readonly searchQuery: string;
  readonly onSelectScope: (scope: SlotStepReplaceScope) => void;
  readonly onSearchChange: (query: string) => void;
  readonly onChooseExercise: (exerciseId: string) => void;
  readonly onClose: () => void;
  /**
   * Persists the inline Custom Exercise to the same on-device catalog as
   * the Exercises tab and applies it to the caller's target (replace
   * auto-selects into the slot; add appends the slot). Resolves on success;
   * the wrapper surfaces rejections inline without leaving the sheet.
   */
  readonly onConfirmCreateCustom: (
    input: CreateCustomExerciseInput
  ) => Promise<unknown>;
}

/**
 * Wizard wiring over the reusable ExercisePickerSheet: the full Exercise
 * catalog filtered by the active Equipment Profile, scoped by Muscle
 * Group, narrowed by name search — plus the inline New Custom Exercise
 * flow. Any future "add an Exercise" surface reuses ExercisePickerSheet
 * directly with its own catalog mapping; creation stays wizard-only here.
 */
export function ReplaceExerciseSheet({
  wizard,
  target,
  scope,
  searchQuery,
  onSelectScope,
  onSearchChange,
  onChooseExercise,
  onClose,
  onConfirmCreateCustom,
}: ReplaceExerciseSheetProps): React.ReactElement {
  const exerciseChoices = getMesocycleBuilderExerciseChoices(
    wizard,
    searchQuery
  );
  const scopedChoices = getSlotStepReplaceChoices(
    exerciseChoices,
    scope,
    searchQuery
  );
  const scopeOptions: readonly ExercisePickerScopeOption<SlotStepReplaceScope>[] =
    getSlotStepReplaceScopeOptions(scope);
  const isAddMode = target.mode === 'add';

  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrimaryMuscle, setCustomPrimaryMuscle] =
    useState<PrimaryMuscleGroup>(
      target.mode === 'replace' ? target.muscleGroup : 'Chest'
    );
  const [customSecondaryMuscles, setCustomSecondaryMuscles] = useState<
    SecondaryMuscleGroup[]
  >([]);
  const [customEquipmentType, setCustomEquipmentType] =
    useState<EquipmentType>('Dumbbell');
  const [customMinLoadIncrement, setCustomMinLoadIncrement] = useState('5');
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isCreatingCustom) {
      setCustomName('');
      setCustomPrimaryMuscle(
        target.mode === 'replace' ? target.muscleGroup : 'Chest'
      );
      setCustomSecondaryMuscles([]);
      setCustomEquipmentType('Dumbbell');
      setCustomMinLoadIncrement('5');
      setCustomFormError(null);
    }
  }, [isCreatingCustom, target]);

  const handleToggleSecondaryMuscle = (muscle: SecondaryMuscleGroup): void => {
    setCustomSecondaryMuscles((prev) =>
      prev.includes(muscle)
        ? prev.filter((m) => m !== muscle)
        : [...prev, muscle]
    );
  };

  const handleConfirmCreate = (): void => {
    setCustomFormError(null);
    void onConfirmCreateCustom({
      name: customName,
      primaryMuscleGroup: customPrimaryMuscle,
      secondaryMuscleGroups: customSecondaryMuscles,
      equipmentType: customEquipmentType,
      minLoadIncrement: Number(customMinLoadIncrement),
    }).then(
      () => {
        setIsCreatingCustom(false);
      },
      (err: unknown) => {
        setCustomFormError(
          errorToMessage(err, 'Failed to create Custom Exercise.')
        );
      }
    );
  };

  if (isCreatingCustom) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.modalBackdrop}>
          <View style={styles.createSheetCard}>
            <Text style={styles.sheetTitle}>
              {getReplaceSheetTitle(null, 'create')}
            </Text>
            <Text style={styles.sheetSubtitle}>
              {target.mode === 'add'
                ? `Day ${target.dayNumber} • Add Exercise`
                : `Day ${target.dayNumber} • ${target.muscleGroup}`}
            </Text>
            <ScrollView contentContainerStyle={styles.createBody}>
              {customFormError !== null && (
                <Text style={styles.formError}>{customFormError}</Text>
              )}

              <Text style={styles.detailLabel}>Exercise Name</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g., Pendulum Squat"
                placeholderTextColor={PALETTE.dim}
                value={customName}
                onChangeText={setCustomName}
                accessibilityLabel="Custom exercise name"
                accessibilityHint="Name the custom exercise freely"
              />

              <Text style={styles.detailLabel}>Primary Muscle Group</Text>
              <View style={styles.pillWrap}>
                {MUSCLE_GROUPS.map((muscle) => (
                  <Pressable
                    key={muscle}
                    style={[
                      optionPillStyles.optionPill,
                      muscle === customPrimaryMuscle &&
                        optionPillStyles.optionPillActive,
                    ]}
                    onPress={() =>
                      setCustomPrimaryMuscle(muscle as PrimaryMuscleGroup)
                    }
                    accessibilityLabel={`Primary muscle group ${muscle}`}
                  >
                    <Text
                      style={[
                        optionPillStyles.optionPillText,
                        muscle === customPrimaryMuscle &&
                          optionPillStyles.optionPillTextActive,
                      ]}
                    >
                      {muscle}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.detailLabel}>
                Secondary Muscle Groups (Optional)
              </Text>
              <View style={styles.pillWrap}>
                {MUSCLE_GROUPS.filter(
                  (muscle) => muscle !== customPrimaryMuscle
                ).map((muscle) => (
                  <Pressable
                    key={muscle}
                    style={[
                      optionPillStyles.optionPill,
                      customSecondaryMuscles.includes(
                        muscle as SecondaryMuscleGroup
                      ) && optionPillStyles.optionPillActive,
                    ]}
                    onPress={() =>
                      handleToggleSecondaryMuscle(
                        muscle as SecondaryMuscleGroup
                      )
                    }
                    accessibilityLabel={`Secondary muscle group ${muscle}`}
                  >
                    <Text
                      style={[
                        optionPillStyles.optionPillText,
                        customSecondaryMuscles.includes(
                          muscle as SecondaryMuscleGroup
                        ) && optionPillStyles.optionPillTextActive,
                      ]}
                    >
                      {muscle}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.detailLabel}>Equipment Type</Text>
              <View style={styles.pillWrap}>
                {EQUIPMENT_TYPES.map((equipment) => (
                  <Pressable
                    key={equipment}
                    style={[
                      optionPillStyles.optionPill,
                      equipment === customEquipmentType &&
                        optionPillStyles.optionPillActive,
                    ]}
                    onPress={() =>
                      setCustomEquipmentType(equipment as EquipmentType)
                    }
                    accessibilityLabel={`Equipment type ${equipment}`}
                  >
                    <Text
                      style={[
                        optionPillStyles.optionPillText,
                        equipment === customEquipmentType &&
                          optionPillStyles.optionPillTextActive,
                      ]}
                    >
                      {equipment}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.detailLabel}>Minimum Load Increment</Text>
              <TextInput
                style={styles.formInput}
                keyboardType="numeric"
                value={customMinLoadIncrement}
                onChangeText={setCustomMinLoadIncrement}
                accessibilityLabel="Minimum load increment"
                accessibilityHint="Smallest load step for progression math"
              />

              <View style={styles.createActions}>
                <Pressable
                  style={styles.saveButton}
                  onPress={handleConfirmCreate}
                  accessibilityLabel="Save custom exercise"
                >
                  <Text style={styles.saveButtonText}>
                    Save Custom Exercise
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.cancelButton}
                  onPress={() => setIsCreatingCustom(false)}
                  accessibilityLabel="Cancel custom exercise creation"
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <ExercisePickerSheet
      title={
        target.mode === 'replace'
          ? getReplaceSheetTitle(target.exerciseName, 'browse')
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
      exercises={scopedChoices.map((exercise) => ({
        id: exercise.id,
        name: exercise.name,
        primaryMuscleGroup: exercise.primaryMuscleGroup,
        equipmentType: exercise.equipmentType,
        isCustom: exercise.isCustom,
      }))}
      emptyText={getReplaceSheetEmptyMessage(scope, searchQuery)}
      isAddMode={isAddMode}
      onChooseExercise={onChooseExercise}
      onClose={onClose}
      searchControl={
        <TextInput
          style={styles.searchInput}
          placeholder="Search exercises by name…"
          placeholderTextColor={PALETTE.dim}
          value={searchQuery}
          onChangeText={onSearchChange}
          accessibilityLabel="Search Exercises"
          accessibilityHint="Filters the picker by exercise name"
          autoCorrect={false}
        />
      }
      footerControl={
        <Pressable
          style={styles.createButton}
          onPress={() => setIsCreatingCustom(true)}
          accessibilityLabel="Create custom exercise"
        >
          <Text style={styles.createButtonText}>+ New Custom Exercise</Text>
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: PALETTE.backdrop,
    justifyContent: 'center',
    padding: 16,
  },
  createSheetCard: {
    backgroundColor: PALETTE.modalBg,
    borderColor: PALETTE.modalLine,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 10,
    maxHeight: '82%',
  },
  sheetTitle: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: '700',
  },
  sheetSubtitle: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  searchInput: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    color: PALETTE.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  createButton: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.chipLine,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  createButtonText: {
    color: PALETTE.text,
    fontSize: 13,
    fontWeight: '700',
  },
  createBody: {
    gap: 8,
    paddingBottom: 4,
  },
  detailLabel: {
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 6,
  },
  formInput: {
    backgroundColor: PALETTE.bg,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    color: PALETTE.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  formError: {
    color: PALETTE.orange,
    fontSize: 13,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  createActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  saveButton: {
    backgroundColor: PALETTE.btnFill,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexGrow: 1,
    alignItems: 'center',
  },
  saveButtonText: {
    color: PALETTE.btnInk,
    fontSize: 13,
    fontWeight: '700',
  },
  cancelButton: {
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  cancelButtonText: {
    color: PALETTE.muted,
    fontSize: 13,
    fontWeight: '600',
  },
});
