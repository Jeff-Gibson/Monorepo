import { useCallback, useEffect, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  CreateCustomExerciseInput,
  EquipmentProfile,
  Exercise,
  Mesocycle,
  MuscleGroup,
  MusclePriority,
  PrebuiltTemplateId,
} from '@monorepo/workout-domain';
import {
  EquipmentProfileRepository,
  ExerciseRepository,
  MesocycleRepository,
} from '@monorepo/workout-data-access/core';
import {
  addMesocycleBuilderExercise,
  advanceMesocycleBuilderStep,
  MesocycleBuilderSlotRef,
  MesocycleBuilderState,
  MesocycleBuilderStructure,
  addMesocycleBuilderExerciseSlot,
  regenerateMesocycleBuilderDay,
  removeMesocycleBuilderExerciseSlot,
  replaceMesocycleBuilderSlotExercise,
  reorderMesocycleBuilderExerciseSlots,
  retreatMesocycleBuilderStep,
  saveMesocycle,
  startMesocycleBuilder,
  updateMesocycleBuilderMusclePriorities,
  updateMesocycleBuilderStructure,
} from './mesocycle-builder-engine';
import {
  getBudgetStepHint,
  getMesocycleOverview,
  getSetupChoiceCards,
  getSetupStepHint,
  getSlotStepDayNumberForScrollOffset,
  getSlotsStepSaveHint,
  getWizardStepTabs,
  SetupChoiceCard,
  SetupChoiceSelection,
  SlotStepReplaceScope,
} from './mesocycle-wizard-view-model';
import {
  PALETTE,
  emptyStateStyles,
  errorToMessage,
  iconButtonStyles,
} from './shared-ui';
import { BudgetStep } from './mesocycle-wizard/BudgetStep';
import {
  ReplaceExerciseSheet,
  ReplaceTargetSlot,
} from './mesocycle-wizard/ReplaceExerciseSheet';
import { SetupStep } from './mesocycle-wizard/SetupStep';
import { SlotsStep } from './mesocycle-wizard/SlotsStep';

export interface MesocyclesScreenProps {
  readonly mesocycleRepository: MesocycleRepository;
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
}

interface WizardAssets {
  readonly exercises: readonly Exercise[];
  readonly equipmentProfile: EquipmentProfile | null;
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
  const [replaceSearchQuery, setReplaceSearchQuery] = useState('');
  const [addTargetDay, setAddTargetDay] = useState<number | null>(null);
  const [addScope, setAddScope] = useState<SlotStepReplaceScope>('All');
  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [isSavingMesocycle, setIsSavingMesocycle] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const slotsPagerRef = useRef<ScrollViewInstance>(null);
  const { width: windowWidth } = useWindowDimensions();

  const loadMesocycles = useCallback(async () => {
    try {
      setLoadError(null);
      setMesocycles(await mesocycleRepository.findAll());
    } catch (err: unknown) {
      setLoadError(errorToMessage(err, 'Failed to load Mesocycles.'));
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
        errorToMessage(err, 'Failed to open the Mesocycle builder.')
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
    // Entering Slots regenerates the untouched days from the current
    // structure and Muscle Priorities (edited days are preserved), so
    // day navigation restarts at Day 1.
    if (next.step === 'Slots') {
      setSlotsDayNumber(1);
    }
  };

  /**
   * Slots retreats to Budget with the draft and edit marks intact, so
   * rethinking emphasis never restarts the wizard. Any open sheet
   * closes; re-advancing regenerates only the untouched days.
   */
  const handleRetreatStep = (): void => {
    if (wizard === null) {
      return;
    }
    closeReplaceSheet();
    closeAddSheet();
    setWizard(retreatMesocycleBuilderStep(wizard));
  };

  const handleRegenerateDay = (dayNumber: number): void => {
    if (wizard === null) {
      return;
    }
    // The edited day opts back into the current plan; every other day
    // keeps its slots exactly as they are.
    setWizard(regenerateMesocycleBuilderDay(wizard, { dayNumber }));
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

  const handleRemoveSlot = (slotRef: MesocycleBuilderSlotRef): void => {
    if (wizard === null) {
      return;
    }
    // Remove-and-leave-out: the engine drops the slot outright and
    // compacts the remaining orderIndex.
    setWizard(removeMesocycleBuilderExerciseSlot(wizard, slotRef));
  };

  const handleReorderSlots = (
    dayNumber: number,
    orderedSlotIds: readonly string[]
  ): void => {
    if (wizard === null) {
      return;
    }
    // Drag-drop commit: the engine reorders the day's slots to the dropped
    // order and reassigns contiguous orderIndex; nothing else changes.
    setWizard(
      reorderMesocycleBuilderExerciseSlots(wizard, {
        dayNumber,
        orderedSlotIds,
      })
    );
  };

  const applySlotExercise = (
    slotRef: MesocycleBuilderSlotRef,
    exerciseId: string
  ): void => {
    if (wizard === null) {
      return;
    }
    setWizard(
      replaceMesocycleBuilderSlotExercise(wizard, {
        ...slotRef,
        exerciseId,
      })
    );
  };

  const openReplaceSheet = (target: ReplaceTargetSlot): void => {
    setReplaceTarget(target);
    setReplaceScope(target.muscleGroup);
    setReplaceSearchQuery('');
  };

  const closeReplaceSheet = (): void => {
    setReplaceTarget(null);
    setReplaceSearchQuery('');
  };

  const closeAddSheet = (): void => {
    setAddTargetDay(null);
    setAddSearchQuery('');
  };

  const handleChooseReplacement = (exerciseId: string): void => {
    if (replaceTarget === null) {
      return;
    }
    applySlotExercise(replaceTarget, exerciseId);
    closeReplaceSheet();
  };

  /**
   * Persists a Custom Exercise created inline in either sheet to the same
   * on-device catalog as the Exercises tab (same domain factory, identical
   * validation, same custom identity) and grows the builder catalog so the
   * new Exercise is immediately selectable. The caller applies it to its
   * own target (replace auto-selects into the slot; add appends the slot).
   */
  const handleCreateCustomExercise = async (
    input: CreateCustomExerciseInput
  ): Promise<Exercise> => {
    if (wizard === null) {
      throw new Error('The Mesocycle builder is not open.');
    }
    const created = await exerciseRepository.createCustom(input);
    setWizardAssets((prev) =>
      prev === null
        ? prev
        : {
            exercises: [...prev.exercises, created],
            equipmentProfile: prev.equipmentProfile,
          }
    );
    // Grow the builder catalog without touching draft slots, set counts,
    // or order — the caller's choose handler performs the slot operation,
    // which preserves position and set counts by engine law.
    setWizard((prev) =>
      prev === null ? prev : addMesocycleBuilderExercise(prev, created)
    );
    return created;
  };

  const handleConfirmReplaceCreateCustom = async (
    input: CreateCustomExerciseInput
  ): Promise<string> => {
    const created = await handleCreateCustomExercise(input);
    if (replaceTarget !== null) {
      applySlotExercise(replaceTarget, created.id);
      closeReplaceSheet();
    }
    return created.id;
  };

  const handleConfirmAddCreateCustom = async (
    input: CreateCustomExerciseInput
  ): Promise<string> => {
    const created = await handleCreateCustomExercise(input);
    if (wizard !== null && addTargetDay !== null) {
      setWizard(
        addMesocycleBuilderExerciseSlot(wizard, {
          dayNumber: addTargetDay,
          exerciseId: created.id,
        })
      );
      closeAddSheet();
    }
    return created.id;
  };

  const openAddSheet = (dayNumber: number): void => {
    setAddTargetDay(dayNumber);
    setAddScope('All');
    setAddSearchQuery('');
  };

  const handleChooseAddition = (exerciseId: string): void => {
    if (wizard === null || addTargetDay === null) {
      return;
    }
    setWizard(
      addMesocycleBuilderExerciseSlot(wizard, {
        dayNumber: addTargetDay,
        exerciseId,
      })
    );
    closeAddSheet();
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
      closeReplaceSheet();
      closeAddSheet();
      await loadMesocycles();
    } catch (err: unknown) {
      setSaveError(errorToMessage(err, 'Failed to save the Mesocycle.'));
    } finally {
      setIsSavingMesocycle(false);
    }
  };

  const handleCloseWizard = (): void => {
    setWizard(null);
    closeReplaceSheet();
    closeAddSheet();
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
          <View style={emptyStateStyles.emptyStateCard}>
            <Text style={emptyStateStyles.emptyStateTitle}>
              No Mesocycles yet
            </Text>
            <Text style={emptyStateStyles.emptyStateBody}>
              Start your first Mesocycle — plan your weeks, set Muscle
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
    wizardBody = (
      <SlotsStep
        wizard={wizard}
        activeDayNumber={slotsDayNumber}
        paneWidth={windowWidth}
        pagerRef={slotsPagerRef}
        onSelectDay={goToSlotsDay}
        onPagerSettle={handleSlotsPagerSettle}
        onRemoveSlot={handleRemoveSlot}
        onReorderSlots={handleReorderSlots}
        onApplySlotExercise={applySlotExercise}
        onOpenReplaceSheet={openReplaceSheet}
        onOpenAddSheet={openAddSheet}
        onRegenerateDay={handleRegenerateDay}
      />
    );
  } else {
    const stepPane =
      wizard.step === 'Setup' ? (
        <SetupStep
          wizard={wizard}
          cloneSourceMesocycle={overview.cloneSourceMesocycle}
          onSelectChoice={handleSelectChoice}
          onSelectTemplate={handleSelectTemplate}
          onUpdateStructure={handleUpdateStructure}
        />
      ) : (
        <BudgetStep
          wizard={wizard}
          onSelectMusclePriority={handleSelectMusclePriority}
        />
      );
    wizardBody = (
      <ScrollView contentContainerStyle={styles.wizardBody}>
        {stepPane}
      </ScrollView>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.wizardHeader}>
        <Pressable
          style={iconButtonStyles.iconButton}
          onPress={handleCloseWizard}
        >
          <Text style={iconButtonStyles.iconButtonText}>‹</Text>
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
            {/* Retreating keeps the draft and every edit, so rethinking
                emphasis never restarts the wizard. */}
            <Pressable
              style={styles.secondaryButton}
              onPress={handleRetreatStep}
            >
              <Text style={styles.secondaryButtonText}>
                ‹ Back: Recovery Budget
              </Text>
            </Pressable>
          </>
        )}
        {wizard.step === 'Setup' && setupHint !== null && (
          <Text style={styles.ctaHint}>{setupHint}</Text>
        )}
      </View>

      {replaceTarget !== null && (
        <ReplaceExerciseSheet
          wizard={wizard}
          target={replaceTarget}
          scope={replaceScope}
          searchQuery={replaceSearchQuery}
          onSelectScope={setReplaceScope}
          onSearchChange={setReplaceSearchQuery}
          onChooseExercise={handleChooseReplacement}
          onClose={closeReplaceSheet}
          onConfirmCreateCustom={handleConfirmReplaceCreateCustom}
        />
      )}

      {addTargetDay !== null && (
        <ReplaceExerciseSheet
          wizard={wizard}
          target={{
            mode: 'add',
            dayNumber: addTargetDay,
          }}
          scope={addScope}
          searchQuery={addSearchQuery}
          onSelectScope={setAddScope}
          onSearchChange={setAddSearchQuery}
          onChooseExercise={handleChooseAddition}
          onClose={closeAddSheet}
          onConfirmCreateCustom={handleConfirmAddCreateCustom}
        />
      )}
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
