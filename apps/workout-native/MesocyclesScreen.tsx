import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  EquipmentProfile,
  Exercise,
  Mesocycle,
  MuscleGroup,
  MusclePriority,
  PrebuiltTemplateId,
  PrimaryMuscleGroup,
} from '@monorepo/workout-domain';
import {
  EquipmentProfileRepository,
  ExerciseRepository,
  MesocycleRepository,
} from '@monorepo/workout-data-access/core';
import {
  advanceMesocycleBuilderStep,
  getMesocycleBuilderExerciseChoices,
  MesocycleBuilderState,
  MesocycleBuilderStructure,
  removeMesocycleBuilderExerciseSlot,
  replaceMesocycleBuilderSlotExercise,
  saveMesocycle,
  startMesocycleBuilder,
  updateMesocycleBuilderMusclePriorities,
  updateMesocycleBuilderStructure,
} from './mesocycle-builder-engine';
import {
  getBudgetStepHint,
  getMesocycleOverview,
  getMusclePriorityRows,
  getPrebuiltTemplateOptions,
  getRecoveryBudgetMeter,
  getSetupChoiceCards,
  getSetupStepHint,
  getSlotStepDayNav,
  getSlotStepDayNumberForScrollOffset,
  getSlotStepReplaceChoices,
  getSlotStepReplaceScopeOptions,
  getSlotStepSlotCards,
  getSlotsStepSaveHint,
  getWizardStepTabs,
  MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS,
  MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS,
  MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS,
  MUSCLE_PRIORITY_SEGMENT_OPTIONS,
  SetupChoiceCard,
  SetupChoiceSelection,
  SLOT_STEP_INLINE_CHOICE_LIMIT,
  SlotStepReplaceScope,
  SlotStepSlotCard,
} from './mesocycle-wizard-view-model';

export interface MesocyclesScreenProps {
  readonly mesocycleRepository: MesocycleRepository;
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
}

const PALETTE = {
  bg: '#111412',
  panel: '#1a1e1b',
  panel2: '#222823',
  line: '#343b35',
  text: '#e2e5df',
  muted: '#a0a79f',
  dim: '#7b847b',
  lime: '#a6b49b',
  limeInk: '#1b211a',
  orange: '#c59b80',
  btnFill: '#899583',
  btnInk: '#141a14',
  bgDeep: '#0c100d',
  headLine: '#202620',
  limeSoft: 'rgba(166, 180, 155, 0.08)',
  limeFaint: 'rgba(166, 180, 155, 0.04)',
  chipLine: '#596252',
  chipFill: 'rgba(166, 180, 155, 0.07)',
  removeBg: '#211814',
  removeLine: '#45352e',
  modalBg: '#202521',
  modalLine: '#3a443a',
  backdrop: 'rgba(3, 5, 4, 0.79)',
} as const;

interface WizardAssets {
  readonly exercises: readonly Exercise[];
  readonly equipmentProfile: EquipmentProfile | null;
}

/**
 * The Exercise Slot the replace sheet is editing. The sheet's muscle scope
 * starts at the slot's own Primary Muscle Group; widening to All Muscle
 * Groups keeps the engine's realignment law reachable (a replacement from
 * another muscle retargets the slot).
 */
interface ReplaceTargetSlot {
  readonly dayNumber: number;
  readonly slotId: string;
  readonly muscleGroup: PrimaryMuscleGroup;
  readonly exerciseName: string | null;
}

export function MesocyclesScreen({
  mesocycleRepository,
  exerciseRepository,
  equipmentProfileRepository,
}: MesocyclesScreenProps): React.ReactElement {
  const [mesocycles, setMesocycles] = useState<readonly Mesocycle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [wizard, setWizard] = useState<MesocycleBuilderState | null>(null);
  const [wizardAssets, setWizardAssets] = useState<WizardAssets | null>(null);
  const [slotsDayNumber, setSlotsDayNumber] = useState(1);
  const [replaceTarget, setReplaceTarget] = useState<ReplaceTargetSlot | null>(
    null
  );
  const [replaceScope, setReplaceScope] = useState<SlotStepReplaceScope>('All');
  const [isSavingMesocycle, setIsSavingMesocycle] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const slotsPagerRef = useRef<ScrollViewInstance>(null);
  const { width: windowWidth } = useWindowDimensions();

  const loadMesocycles = useCallback(async () => {
    try {
      setLoadError(null);
      setMesocycles(await mesocycleRepository.findAll());
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load Mesocycles.'
      );
    }
  }, [mesocycleRepository]);

  useEffect(() => {
    void loadMesocycles();
  }, [loadMesocycles]);

  const overview = getMesocycleOverview(mesocycles);

  // Every choice or template change restarts the builder so the engine
  // re-seeds the recommended structure, default Muscle Priorities, and —
  // for Clone Previous — the seeded Prescriptions. Only the typed name
  // carries over: the engine never seeds the name from a source.
  const restartWizard = (
    selection: SetupChoiceSelection,
    wizardState: MesocycleBuilderState
  ): void => {
    if (wizardAssets === null) {
      return;
    }
    setWizard(
      startMesocycleBuilder({
        ...selection,
        structure: { name: wizardState.structure.name },
        exercises: wizardAssets.exercises,
        equipmentProfile: wizardAssets.equipmentProfile,
      })
    );
  };

  const handleOpenWizard = async (): Promise<void> => {
    try {
      setLoadError(null);
      setSaveError(null);
      const [exercises, equipmentProfile] = await Promise.all([
        exerciseRepository.listAll(),
        equipmentProfileRepository.getActiveProfile(),
      ]);
      const assets: WizardAssets = { exercises, equipmentProfile };
      setWizardAssets(assets);

      // Default entry: the first choice card — Prebuilt Template with the
      // first template. The engine seeds its recommended structure and
      // default Muscle Priorities.
      const [defaultChoice] = getSetupChoiceCards({
        startMethod: 'PrebuiltTemplate',
        templateId: null,
        cloneSourceMesocycle: overview.cloneSourceMesocycle,
      });
      setWizard(
        startMesocycleBuilder({
          ...defaultChoice.selection,
          exercises: assets.exercises,
          equipmentProfile: assets.equipmentProfile,
        })
      );
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Failed to open the Mesocycle builder.'
      );
    }
  };

  const handleSelectChoice = (card: SetupChoiceCard): void => {
    if (wizard === null) {
      return;
    }
    restartWizard(card.selection, wizard);
  };

  const handleSelectTemplate = (templateId: PrebuiltTemplateId): void => {
    if (wizard === null || wizard.startMethod !== 'PrebuiltTemplate') {
      return;
    }
    restartWizard({ startMethod: 'PrebuiltTemplate', templateId }, wizard);
  };

  const handleUpdateStructure = (
    patch: Partial<MesocycleBuilderStructure>
  ): void => {
    if (wizard === null) {
      return;
    }
    setWizard(updateMesocycleBuilderStructure(wizard, patch));
  };

  const handleSelectMusclePriority = (
    muscleGroup: MuscleGroup,
    priority: MusclePriority
  ): void => {
    if (wizard === null) {
      return;
    }
    const patch: Partial<Record<MuscleGroup, MusclePriority>> = {};
    patch[muscleGroup] = priority;
    setWizard(updateMesocycleBuilderMusclePriorities(wizard, patch));
  };

  const handleAdvanceStep = (): void => {
    if (wizard === null) {
      return;
    }
    const next = advanceMesocycleBuilderStep(wizard);
    setWizard(next);
    // Entering Slots regenerates the draft from the current structure and
    // Muscle Priorities, so day navigation restarts at Day 1.
    if (next.step === 'Slots') {
      setSlotsDayNumber(1);
    }
  };

  const goToSlotsDay = (dayNumber: number): void => {
    setSlotsDayNumber(dayNumber);
    slotsPagerRef.current?.scrollTo({
      x: (dayNumber - 1) * windowWidth,
      animated: true,
    });
  };

  const handleSlotsPagerSettle = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ): void => {
    if (wizard === null) {
      return;
    }
    setSlotsDayNumber(
      getSlotStepDayNumberForScrollOffset(
        event.nativeEvent.contentOffset.x,
        windowWidth,
        wizard.draftWorkouts.length
      )
    );
  };

  const handleRemoveSlot = (dayNumber: number, slotId: string): void => {
    if (wizard === null) {
      return;
    }
    // Remove-and-leave-out: the engine drops the slot outright and
    // compacts the remaining orderIndex.
    setWizard(
      removeMesocycleBuilderExerciseSlot(wizard, { dayNumber, slotId })
    );
  };

  const applySlotExercise = (
    dayNumber: number,
    slotId: string,
    exerciseId: string
  ): void => {
    if (wizard === null) {
      return;
    }
    setWizard(
      replaceMesocycleBuilderSlotExercise(wizard, {
        dayNumber,
        slotId,
        exerciseId,
      })
    );
  };

  const openReplaceSheet = (target: ReplaceTargetSlot): void => {
    setReplaceTarget(target);
    setReplaceScope(target.muscleGroup);
  };

  const handleChooseReplacement = (exerciseId: string): void => {
    if (replaceTarget === null) {
      return;
    }
    applySlotExercise(
      replaceTarget.dayNumber,
      replaceTarget.slotId,
      exerciseId
    );
    setReplaceTarget(null);
  };

  const handleSaveMesocycle = async (): Promise<void> => {
    if (wizard === null || isSavingMesocycle) {
      return;
    }
    try {
      setIsSavingMesocycle(true);
      setSaveError(null);
      // The engine materializes (and throws on any slot without an
      // Exercise — canSave already gates the button); the repository
      // persists the whole aggregate on-device.
      const mesocycle = saveMesocycle(wizard);
      await mesocycleRepository.create(mesocycle);
      setWizard(null);
      setReplaceTarget(null);
      await loadMesocycles();
    } catch (err: unknown) {
      setSaveError(
        err instanceof Error ? err.message : 'Failed to save the Mesocycle.'
      );
    } finally {
      setIsSavingMesocycle(false);
    }
  };

  const handleCloseWizard = (): void => {
    setWizard(null);
    setReplaceTarget(null);
    setSaveError(null);
  };

  const renderOverview = (): React.ReactElement => (
    <>
      <View style={styles.headerBand}>
        <Text style={styles.headerTitle}>Mesocycles</Text>
        <Pressable
          style={styles.secondaryButton}
          onPress={() => void handleOpenWizard()}
        >
          <Text style={styles.secondaryButtonText}>+ New Mesocycle</Text>
        </Pressable>
      </View>
      {loadError !== null && <Text style={styles.formError}>{loadError}</Text>}
      <ScrollView contentContainerStyle={styles.screenBody}>
        {!overview.hasMesocycles ? (
          <View style={styles.emptyStateCard}>
            <Text style={styles.emptyStateTitle}>No Mesocycles yet</Text>
            <Text style={styles.emptyStateBody}>
              Start your first training block — plan Microcycles, set Muscle
              Priorities within the Recovery Budget, and fill Exercise Slots.
            </Text>
          </View>
        ) : (
          overview.cards.map((card) => (
            <View key={card.id} style={styles.mesoCard}>
              <View style={styles.mesoCardTop}>
                <View style={styles.mesoCardHeading}>
                  <Text style={styles.mesoCardTitle}>{card.name}</Text>
                  <Text style={styles.mesoCardSummary}>{card.summary}</Text>
                </View>
                <Text
                  style={
                    card.status === 'Active'
                      ? styles.mesoBadge
                      : styles.mesoBadgeDone
                  }
                >
                  {card.status === 'Active' ? 'Active' : 'Completed'}
                </Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </>
  );

  const renderChoiceCard = (card: SetupChoiceCard): React.ReactElement => (
    <Pressable
      key={card.key}
      style={[styles.choiceCard, card.isSelected && styles.choiceCardSelected]}
      onPress={() => handleSelectChoice(card)}
    >
      <View style={styles.choiceTextColumn}>
        <Text style={styles.choiceTitle}>{card.title}</Text>
        <Text style={styles.choiceSubtitle}>{card.subtitle}</Text>
      </View>
      <Text
        style={[
          styles.choiceRadio,
          card.isSelected && styles.choiceRadioSelected,
        ]}
      >
        {card.isSelected ? '✓' : ''}
      </Text>
    </Pressable>
  );

  const renderStructureInput = (): React.ReactElement => (
    <>
      <Text style={styles.sectionLabel}>Name</Text>
      <TextInput
        style={styles.nameInput}
        placeholder="e.g., Winter Block"
        placeholderTextColor={PALETTE.dim}
        value={wizard?.structure.name ?? ''}
        onChangeText={(name) => handleUpdateStructure({ name })}
      />

      <Text style={styles.sectionLabel}>Workouts per Week</Text>
      <View style={styles.optionRow}>
        {MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS.map((option) => {
          const isActive = wizard?.structure.workoutsPerWeek === option;
          return (
            <Pressable
              key={option}
              style={[styles.optionPill, isActive && styles.optionPillActive]}
              onPress={() => handleUpdateStructure({ workoutsPerWeek: option })}
            >
              <Text
                style={[
                  styles.optionPillText,
                  isActive && styles.optionPillTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Microcycles</Text>
      <View style={styles.optionRow}>
        {MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS.map((option) => {
          const isActive = wizard?.structure.microcycleCount === option;
          return (
            <Pressable
              key={option}
              style={[styles.optionPill, isActive && styles.optionPillActive]}
              onPress={() => handleUpdateStructure({ microcycleCount: option })}
            >
              <Text
                style={[
                  styles.optionPillText,
                  isActive && styles.optionPillTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Load Unit</Text>
      <View style={styles.optionRow}>
        {MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS.map((option) => {
          const isActive = wizard?.structure.loadUnit === option;
          return (
            <Pressable
              key={option}
              style={[styles.optionPill, isActive && styles.optionPillActive]}
              onPress={() => handleUpdateStructure({ loadUnit: option })}
            >
              <Text
                style={[
                  styles.optionPillText,
                  isActive && styles.optionPillTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );

  const renderSetupStep = (): React.ReactElement => {
    if (wizard === null) {
      return <View />;
    }
    const choiceCards = getSetupChoiceCards({
      startMethod: wizard.startMethod,
      templateId: wizard.templateId,
      cloneSourceMesocycle: overview.cloneSourceMesocycle,
    });

    return (
      <>
        {choiceCards.map(renderChoiceCard)}

        {wizard.startMethod === 'PrebuiltTemplate' && (
          <>
            <Text style={styles.sectionLabel}>Prebuilt Template</Text>
            <View style={styles.templateRow}>
              {getPrebuiltTemplateOptions().map((option) => {
                const isActive = wizard.templateId === option.id;
                return (
                  <Pressable
                    key={option.id}
                    style={[
                      styles.templateOption,
                      isActive && styles.templateOptionActive,
                    ]}
                    onPress={() => handleSelectTemplate(option.id)}
                  >
                    <Text
                      style={[
                        styles.templateOptionLabel,
                        isActive && styles.templateOptionLabelActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.templateOptionDetail}>
                      {option.detail}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {renderStructureInput()}
      </>
    );
  };

  const renderBudgetStep = (): React.ReactElement => {
    if (wizard === null) {
      return <View />;
    }
    const meter = getRecoveryBudgetMeter(wizard.recoveryBudget);

    return (
      <>
        <View style={styles.budgetCard}>
          <View style={styles.budgetTop}>
            <Text style={styles.budgetLabel}>Recovery Budget</Text>
            <Text
              style={[
                styles.budgetPoints,
                meter.isOverBudget && styles.budgetPointsOver,
              ]}
            >
              {meter.label}
            </Text>
          </View>
          <View style={styles.budgetTrack}>
            <View
              style={[
                styles.budgetFill,
                meter.isOverBudget && styles.budgetFillOver,
                { width: `${meter.fillPercent}%` },
              ]}
            />
          </View>
        </View>

        {getMusclePriorityRows(wizard.musclePriorities).map((row) => (
          <View key={row.muscleGroup} style={styles.priorityRow}>
            <Text style={styles.priorityRowHead}>{row.muscleGroup}</Text>
            <View style={styles.prioritySegment}>
              {MUSCLE_PRIORITY_SEGMENT_OPTIONS.map((option) => {
                const isActive = row.priority === option;
                return (
                  <Pressable
                    key={option}
                    style={[
                      styles.priorityButton,
                      isActive && styles.priorityButtonActive,
                    ]}
                    onPress={() =>
                      handleSelectMusclePriority(row.muscleGroup, option)
                    }
                  >
                    <Text
                      style={[
                        styles.priorityButtonText,
                        isActive && styles.priorityButtonTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </>
    );
  };

  // ---------------------------------------------------------------------
  // Step 3 — day-by-day Exercise Slots. Day pills / prev-next arrows /
  // horizontal paging all drive one activeDayNumber; every pane renders
  // its own slot cards. All slot operations run through the engine.
  // ---------------------------------------------------------------------
  const renderSlotCard = (
    dayNumber: number,
    card: SlotStepSlotCard,
    exerciseChoices: readonly Exercise[]
  ): React.ReactElement => {
    const openSheet = (): void => {
      openReplaceSheet({
        dayNumber,
        slotId: card.slotId,
        muscleGroup: card.muscleGroup,
        exerciseName: card.exerciseName,
      });
    };

    if (card.isEmpty) {
      // Empty slots offer the same filtered choices as replacements:
      // quick-pick chips scoped to the slot's Muscle Group, plus the
      // sheet for the full Equipment Profile-filtered catalog.
      const scopedChoices = getSlotStepReplaceChoices(
        exerciseChoices,
        card.muscleGroup
      );
      const inlineChoices = scopedChoices.slice(
        0,
        SLOT_STEP_INLINE_CHOICE_LIMIT
      );
      const remainingCount = scopedChoices.length - inlineChoices.length;

      return (
        <View key={card.slotId} style={[styles.slotCard, styles.slotCardEmpty]}>
          <Text style={styles.slotMuscle}>{card.muscleGroup} — Empty Slot</Text>
          <Text style={styles.slotEquip}>{card.setCountsLabel}</Text>
          <View style={styles.replaceChips}>
            {inlineChoices.map((exercise) => (
              <Pressable
                key={exercise.id}
                style={styles.replaceChip}
                onPress={() =>
                  applySlotExercise(dayNumber, card.slotId, exercise.id)
                }
              >
                <Text style={styles.replaceChipText}>
                  + {exercise.name} ({exercise.equipmentType})
                </Text>
              </Pressable>
            ))}
            <Pressable style={styles.replaceChip} onPress={openSheet}>
              <Text style={styles.replaceChipText}>
                {remainingCount > 0
                  ? `+ ${remainingCount} more…`
                  : 'More Exercises…'}
              </Text>
            </Pressable>
          </View>
        </View>
      );
    }

    return (
      <View key={card.slotId} style={styles.slotCard}>
        <View style={styles.slotTop}>
          <View style={styles.slotHeading}>
            <Text style={styles.slotMuscle}>{card.muscleGroup}</Text>
            <Text style={styles.slotName}>{card.exerciseName}</Text>
          </View>
          <Pressable
            style={styles.removeButton}
            onPress={() => handleRemoveSlot(dayNumber, card.slotId)}
            accessibilityLabel="Remove Exercise"
          >
            <Text style={styles.removeButtonText}>✕</Text>
          </Pressable>
        </View>
        <Text style={styles.slotEquip}>
          {card.equipmentType} • {card.setCountsLabel}
        </Text>
        <Pressable style={styles.replaceChip} onPress={openSheet}>
          <Text style={styles.replaceChipText}>Replace Exercise</Text>
        </Pressable>
      </View>
    );
  };

  const renderSlotsStep = (): React.ReactElement => {
    if (wizard === null) {
      return <View />;
    }
    const dayNav = getSlotStepDayNav(wizard.draftWorkouts, slotsDayNumber);
    const exerciseChoices = getMesocycleBuilderExerciseChoices(wizard);

    return (
      <View style={styles.slotsStep}>
        <View style={styles.dayNavBar}>
          <Pressable
            style={[
              styles.iconButton,
              !dayNav.canGoPrevious && styles.iconButtonDisabled,
            ]}
            disabled={!dayNav.canGoPrevious}
            onPress={() => goToSlotsDay(dayNav.activeDayNumber - 1)}
            accessibilityLabel="Previous Day"
          >
            <Text style={styles.iconButtonText}>‹</Text>
          </Pressable>
          <ScrollView
            style={styles.dayPills}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayPillsContent}
          >
            {dayNav.pills.map((pill) => (
              <Pressable
                key={pill.dayNumber}
                style={[styles.dayPill, pill.isActive && styles.dayPillActive]}
                onPress={() => goToSlotsDay(pill.dayNumber)}
              >
                <Text
                  style={[
                    styles.dayPillText,
                    pill.isActive && styles.dayPillTextActive,
                  ]}
                >
                  {pill.dayNumber}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable
            style={[
              styles.iconButton,
              !dayNav.canGoNext && styles.iconButtonDisabled,
            ]}
            disabled={!dayNav.canGoNext}
            onPress={() => goToSlotsDay(dayNav.activeDayNumber + 1)}
            accessibilityLabel="Next Day"
          >
            <Text style={styles.iconButtonText}>›</Text>
          </Pressable>
        </View>

        <Text style={styles.dayTitleStrip}>{dayNav.title}</Text>

        <ScrollView
          ref={slotsPagerRef}
          style={styles.slotsPager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleSlotsPagerSettle}
        >
          {wizard.draftWorkouts.map((day) => (
            <View
              key={day.dayNumber}
              style={[styles.dayPane, { width: windowWidth }]}
            >
              <ScrollView contentContainerStyle={styles.dayPaneBody}>
                {day.slots.length === 0 ? (
                  <View style={styles.dayEmptyCard}>
                    <Text style={styles.dayEmptyText}>
                      Every Exercise Slot was removed from this Workout.
                    </Text>
                  </View>
                ) : (
                  getSlotStepSlotCards(
                    wizard.draftWorkouts,
                    day.dayNumber,
                    wizard.exercises
                  ).map((card) =>
                    renderSlotCard(day.dayNumber, card, exerciseChoices)
                  )
                )}
              </ScrollView>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderReplaceSheet = (): React.ReactElement | null => {
    if (wizard === null || replaceTarget === null) {
      return null;
    }
    const exerciseChoices = getMesocycleBuilderExerciseChoices(wizard);
    const scopedChoices = getSlotStepReplaceChoices(
      exerciseChoices,
      replaceScope
    );

    return (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setReplaceTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.replaceSheetCard}>
            <Text style={styles.replaceSheetTitle}>
              {replaceTarget.exerciseName === null
                ? 'Choose Exercise'
                : 'Replace Exercise'}
            </Text>
            <Text style={styles.replaceSheetSubtitle}>
              Day {replaceTarget.dayNumber} • {replaceTarget.muscleGroup}
              {replaceTarget.exerciseName === null
                ? ' — Empty Slot'
                : ` — ${replaceTarget.exerciseName}`}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.replaceScopeRow}
            >
              {getSlotStepReplaceScopeOptions(replaceScope).map((option) => (
                <Pressable
                  key={option.scope}
                  style={[
                    styles.optionPill,
                    option.isActive && styles.optionPillActive,
                  ]}
                  onPress={() => setReplaceScope(option.scope)}
                >
                  <Text
                    style={[
                      styles.optionPillText,
                      option.isActive && styles.optionPillTextActive,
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
                <Text style={styles.replaceEmptyText}>
                  {replaceScope === 'All'
                    ? 'No Exercises match the active Equipment Profile.'
                    : `No ${replaceScope} Exercises match the active Equipment Profile — try All Muscle Groups.`}
                </Text>
              ) : (
                scopedChoices.map((exercise) => (
                  <Pressable
                    key={exercise.id}
                    style={styles.replaceOptionRow}
                    onPress={() => handleChooseReplacement(exercise.id)}
                  >
                    <Text style={styles.replaceOptionName}>
                      {exercise.name}
                    </Text>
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
  };

  if (wizard === null || wizardAssets === null) {
    return <View style={styles.screen}>{renderOverview()}</View>;
  }

  const setupHint = getSetupStepHint(wizard.structureValidation);
  const budgetBlocked =
    wizard.step === 'Budget' && !wizard.recoveryBudget.isWithinBudget;
  const slotsSaveHint =
    wizard.step === 'Slots' ? getSlotsStepSaveHint(wizard.draftWorkouts) : null;

  // The Slots step owns its layout (day nav + horizontal pager fill the
  // remaining height); the other steps scroll vertically as before.
  let wizardBody: React.ReactElement;
  if (wizard.step === 'Slots') {
    wizardBody = renderSlotsStep();
  } else {
    const stepPane =
      wizard.step === 'Setup' ? renderSetupStep() : renderBudgetStep();
    wizardBody = (
      <ScrollView contentContainerStyle={styles.wizardBody}>
        {stepPane}
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.wizardHeader}>
        <Pressable style={styles.iconButton} onPress={handleCloseWizard}>
          <Text style={styles.iconButtonText}>‹</Text>
        </Pressable>
        <Text style={styles.wizardTitle}>New Mesocycle</Text>
      </View>

      <View style={styles.stepBar}>
        {getWizardStepTabs(wizard.step).map((tab) => (
          <View
            key={tab.id}
            style={[styles.stepTab, tab.isActive && styles.stepTabActive]}
          >
            <Text
              style={[
                styles.stepTabText,
                tab.isActive && styles.stepTabTextActive,
              ]}
            >
              {tab.label}
            </Text>
          </View>
        ))}
      </View>

      {wizardBody}

      <View style={styles.ctaWrap}>
        {wizard.step === 'Setup' && (
          <Pressable
            style={[
              styles.primaryButton,
              !wizard.canAdvance && styles.primaryButtonDisabled,
            ]}
            disabled={!wizard.canAdvance}
            onPress={handleAdvanceStep}
          >
            <Text style={styles.primaryButtonText}>
              Next: Recovery Budget →
            </Text>
          </Pressable>
        )}
        {wizard.step === 'Budget' && (
          <>
            <Pressable
              style={[
                styles.primaryButton,
                !wizard.canAdvance && styles.primaryButtonDisabled,
              ]}
              disabled={!wizard.canAdvance}
              onPress={handleAdvanceStep}
            >
              <Text style={styles.primaryButtonText}>
                Next: Exercise Slots →
              </Text>
            </Pressable>
            {/* One hint line: remaining pts while within budget, the
                orange block explanation while over. */}
            <Text style={budgetBlocked ? styles.ctaHint : styles.ctaCaption}>
              {getBudgetStepHint(wizard.recoveryBudget)}
            </Text>
          </>
        )}
        {wizard.step === 'Slots' && (
          <>
            <Pressable
              style={[
                styles.primaryButton,
                (!wizard.canSave || isSavingMesocycle) &&
                  styles.primaryButtonDisabled,
              ]}
              disabled={!wizard.canSave || isSavingMesocycle}
              onPress={() => void handleSaveMesocycle()}
            >
              <Text style={styles.primaryButtonText}>
                {isSavingMesocycle ? 'Saving…' : 'Save Mesocycle'}
              </Text>
            </Pressable>
            {/* The engine's canSave is the guard; the hint only voices
                why it is off. A failed repository write surfaces here
                too. */}
            {saveError !== null && (
              <Text style={styles.ctaHint}>{saveError}</Text>
            )}
            {saveError === null && slotsSaveHint !== null && (
              <Text style={styles.ctaHint}>{slotsSaveHint}</Text>
            )}
          </>
        )}
        {wizard.step === 'Setup' && setupHint !== null && (
          <Text style={styles.ctaHint}>{setupHint}</Text>
        )}
      </View>

      {renderReplaceSheet()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },

  // Overview subview
  headerBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.headLine,
  },
  headerTitle: {
    color: PALETTE.text,
    fontSize: 22,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
  },
  screenBody: {
    padding: 16,
    paddingBottom: 22,
    gap: 12,
  },
  emptyStateCard: {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: '#596252',
    backgroundColor: PALETTE.limeFaint,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyStateTitle: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyStateBody: {
    color: PALETTE.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  mesoCard: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 15,
    padding: 14,
  },
  mesoCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  mesoCardHeading: {
    flexShrink: 1,
    gap: 2,
  },
  mesoCardTitle: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  mesoCardSummary: {
    color: PALETTE.muted,
    fontSize: 11,
  },
  mesoBadge: {
    color: PALETTE.lime,
    backgroundColor: PALETTE.limeSoft,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  mesoBadgeDone: {
    color: PALETTE.muted,
    backgroundColor: PALETTE.panel2,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  formError: {
    color: PALETTE.orange,
    fontSize: 13,
    paddingHorizontal: 16,
    paddingTop: 10,
  },

  // Wizard shell
  wizardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.headLine,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
  },
  iconButtonText: {
    color: PALETTE.lime,
    fontSize: 16,
    fontWeight: '700',
  },
  wizardTitle: {
    color: PALETTE.text,
    fontSize: 17,
    fontWeight: '700',
    flex: 1,
  },
  stepBar: {
    flexDirection: 'row',
    gap: 6,
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  stepTab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
  },
  stepTabActive: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  stepTabText: {
    color: PALETTE.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  stepTabTextActive: {
    color: PALETTE.lime,
  },
  wizardBody: {
    padding: 16,
    paddingBottom: 22,
    gap: 12,
  },

  // Step 1 — choice cards, template picker, structure inputs
  choiceCard: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  choiceCardSelected: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  choiceTextColumn: {
    flexShrink: 1,
    gap: 3,
  },
  choiceTitle: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  choiceSubtitle: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  choiceRadio: {
    width: 22,
    height: 22,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: PALETTE.dim,
    color: PALETTE.limeInk,
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    textAlignVertical: 'center',
    lineHeight: 18,
  },
  choiceRadioSelected: {
    borderColor: PALETTE.lime,
    backgroundColor: PALETTE.lime,
  },
  sectionLabel: {
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  templateRow: {
    flexDirection: 'row',
    gap: 6,
  },
  templateOption: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
  },
  templateOptionActive: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  templateOptionLabel: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  templateOptionLabelActive: {
    color: PALETTE.lime,
  },
  templateOptionDetail: {
    color: PALETTE.dim,
    fontSize: 10,
  },
  nameInput: {
    backgroundColor: PALETTE.bg,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    color: PALETTE.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  optionPill: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  optionPillActive: {
    backgroundColor: PALETTE.lime,
    borderColor: PALETTE.lime,
  },
  optionPillText: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  optionPillTextActive: {
    color: PALETTE.limeInk,
  },

  // Step 2 — Recovery Budget meter + Muscle Priority rows
  budgetCard: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    gap: 8,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  budgetLabel: {
    color: PALETTE.text,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetPoints: {
    color: PALETTE.lime,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetPointsOver: {
    color: PALETTE.orange,
  },
  budgetTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: PALETTE.bgDeep,
    borderColor: PALETTE.line,
    borderWidth: 1,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
    backgroundColor: PALETTE.btnFill,
  },
  budgetFillOver: {
    backgroundColor: PALETTE.orange,
  },
  priorityRow: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  priorityRowHead: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
  },
  prioritySegment: {
    flexDirection: 'row',
    gap: 6,
  },
  priorityButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.bgDeep,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
  },
  priorityButtonActive: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  priorityButtonText: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  priorityButtonTextActive: {
    color: PALETTE.lime,
  },

  // Step 3 — day nav, swipeable day panes, Exercise Slot cards
  slotsStep: {
    flex: 1,
  },
  dayNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  dayPills: {
    flex: 1,
  },
  dayPillsContent: {
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPill: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 11,
  },
  dayPillActive: {
    backgroundColor: PALETTE.btnFill,
    borderColor: PALETTE.btnFill,
  },
  dayPillText: {
    color: PALETTE.muted,
    fontFamily: 'monospace',
    fontSize: 13,
    fontWeight: '700',
  },
  dayPillTextActive: {
    color: PALETTE.btnInk,
  },
  dayTitleStrip: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    flexGrow: 0,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 2,
  },
  slotsPager: {
    flex: 1,
  },
  dayPane: {
    flex: 1,
  },
  dayPaneBody: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 9,
  },
  dayEmptyCard: {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: PALETTE.chipLine,
    backgroundColor: PALETTE.limeFaint,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
  },
  dayEmptyText: {
    color: PALETTE.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  slotCard: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  slotCardEmpty: {
    borderStyle: 'dashed',
    borderColor: PALETTE.chipLine,
    backgroundColor: PALETTE.limeFaint,
    justifyContent: 'center',
  },
  slotTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  slotHeading: {
    flexShrink: 1,
    gap: 3,
  },
  slotMuscle: {
    color: PALETTE.lime,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  slotName: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  slotEquip: {
    color: PALETTE.muted,
    fontSize: 11,
  },
  removeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.removeBg,
    borderColor: PALETTE.removeLine,
    borderWidth: 1,
    borderRadius: 12,
  },
  removeButtonText: {
    color: PALETTE.orange,
    fontSize: 16,
    fontWeight: '700',
  },
  replaceChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  replaceChip: {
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
  replaceChipText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
  },

  // Step 3 — replace sheet (Choose / Replace Exercise)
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
  iconButtonDisabled: {
    opacity: 0.45,
  },

  // Bottom CTA
  ctaWrap: {
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: PALETTE.headLine,
    gap: 6,
  },
  primaryButton: {
    backgroundColor: PALETTE.btnFill,
    borderRadius: 15,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonText: {
    color: PALETTE.btnInk,
    fontSize: 14,
    fontWeight: '800',
  },
  ctaHint: {
    color: PALETTE.orange,
    fontSize: 11,
    textAlign: 'center',
  },
  ctaCaption: {
    color: PALETTE.dim,
    fontSize: 11,
    textAlign: 'center',
  },
});
