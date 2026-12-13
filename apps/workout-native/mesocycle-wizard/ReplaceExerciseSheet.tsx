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
  readonly searchQuery: string;
  readonly isCreatingCustom: boolean;
  readonly createCustomError: string | null;
  readonly onSelectScope: (scope: SlotStepReplaceScope) => void;
  readonly onSearchChange: (query: string) => void;
  readonly onChooseExercise: (exerciseId: string) => void;
  readonly onClose: () => void;
  readonly onStartCreateCustom: () => void;
  readonly onCancelCreateCustom: () => void;
  readonly onConfirmCreateCustom: (
    input: CreateCustomExerciseInput
  ) => Promise<void> | void;
}

/**
 * The full Exercise catalog filtered by the active Equipment Profile and
 * scoped by Muscle Group — the Choose / Replace sheet behind every
 * slot card. Search narrows by name within the active filters; the
 * inline creation form reuses the Exercises tab fields and persists to
 * the same on-device catalog, auto-selecting into the slot.
 */
export function ReplaceExerciseSheet({
  wizard,
  target,
  scope,
  searchQuery,
  isCreatingCustom,
  createCustomError,
  onSelectScope,
  onSearchChange,
  onChooseExercise,
  onClose,
  onStartCreateCustom,
  onCancelCreateCustom,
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
  const title = getReplaceSheetTitle(
    target.exerciseName,
    isCreatingCustom ? 'create' : 'browse'
  );

  const [customName, setCustomName] = useState('');
  const [customPrimaryMuscle, setCustomPrimaryMuscle] =
    useState<PrimaryMuscleGroup>(target.muscleGroup);
  const [customSecondaryMuscles, setCustomSecondaryMuscles] = useState<
    SecondaryMuscleGroup[]
  >([]);
  const [customEquipmentType, setCustomEquipmentType] =
    useState<EquipmentType>('Dumbbell');
  const [customMinLoadIncrement, setCustomMinLoadIncrement] = useState('5');

  useEffect(() => {
    if (isCreatingCustom) {
      setCustomName('');
      setCustomPrimaryMuscle(target.muscleGroup);
      setCustomSecondaryMuscles([]);
      setCustomEquipmentType('Dumbbell');
      setCustomMinLoadIncrement('5');
    }
  }, [isCreatingCustom, target.muscleGroup, target.dayNumber, target.slotId]);

  const handleToggleSecondaryMuscle = (muscle: SecondaryMuscleGroup): void => {
    setCustomSecondaryMuscles((prev) =>
      prev.includes(muscle)
        ? prev.filter((m) => m !== muscle)
        : [...prev, muscle]
    );
  };

  const handleConfirmCreate = (): void => {
    void onConfirmCreateCustom({
      name: customName,
      primaryMuscleGroup: customPrimaryMuscle,
      secondaryMuscleGroups: customSecondaryMuscles,
      equipmentType: customEquipmentType,
      minLoadIncrement: Number(customMinLoadIncrement),
    });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.replaceSheetCard}>
          <Text style={styles.replaceSheetTitle}>{title}</Text>
          <Text style={styles.replaceSheetSubtitle}>
            Day {target.dayNumber} • {target.muscleGroup}
            {target.exerciseName === null
              ? ' — Empty Slot'
              : ` — ${target.exerciseName}`}
          </Text>

          {isCreatingCustom ? (
            <ScrollView contentContainerStyle={styles.createBody}>
              {createCustomError !== null && (
                <Text style={styles.formError}>{createCustomError}</Text>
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
                  onPress={onCancelCreateCustom}
                  accessibilityLabel="Cancel custom exercise creation"
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
              </View>
            </ScrollView>
          ) : (
            <>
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
                        option.isActive &&
                          optionPillStyles.optionPillTextActive,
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
                {scopedChoices.length === 0 ? (
                  <>
                    <Text style={styles.replaceEmptyText}>
                      {getReplaceSheetEmptyMessage(scope, searchQuery)}
                    </Text>
                    <Pressable
                      style={styles.createButton}
                      onPress={onStartCreateCustom}
                      accessibilityLabel="Create custom exercise"
                    >
                      <Text style={styles.createButtonText}>
                        + New Custom Exercise
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    {scopedChoices.map((exercise) => (
                      <Pressable
                        key={exercise.id}
                        style={styles.replaceOptionRow}
                        onPress={() => onChooseExercise(exercise.id)}
                      >
                        <Text style={styles.replaceOptionName}>
                          {exercise.name}
                        </Text>
                        <Text style={styles.replaceOptionDetail}>
                          {exercise.primaryMuscleGroup} •{' '}
                          {exercise.equipmentType}
                          {exercise.isCustom ? ' • Custom' : ''}
                        </Text>
                      </Pressable>
                    ))}
                    <Pressable
                      style={styles.createButton}
                      onPress={onStartCreateCustom}
                      accessibilityLabel="Create custom exercise"
                    >
                      <Text style={styles.createButtonText}>
                        + New Custom Exercise
                      </Text>
                    </Pressable>
                  </>
                )}
              </ScrollView>
            </>
          )}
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
  replaceScopeRow: {
    gap: 6,
    paddingVertical: 2,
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
