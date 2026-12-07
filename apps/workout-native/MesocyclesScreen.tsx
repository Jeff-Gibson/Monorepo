import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  EquipmentProfile,
  Exercise,
  LoadUnit,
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
  advanceMesocycleBuilderStep,
  MesocycleBuilderState,
  MesocycleBuilderStructure,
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
  getWizardStepTabs,
  MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS,
  MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS,
  MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS,
  MUSCLE_PRIORITY_SEGMENT_OPTIONS,
  SetupChoiceCard,
  SetupChoiceSelection,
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
} as const;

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
    setWizard(advanceMesocycleBuilderStep(wizard));
  };

  const handleCloseWizard = (): void => {
    setWizard(null);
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
              onPress={() =>
                handleUpdateStructure({ loadUnit: option as LoadUnit })
              }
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
    const hint = getBudgetStepHint(wizard.recoveryBudget);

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
          <Text
            style={[
              styles.budgetHint,
              meter.isOverBudget && styles.budgetHintOver,
            ]}
          >
            {hint}
          </Text>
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
  // JEF-35 STEP 3 STUB — the Exercise Slots pane is intentionally a
  // placeholder. The follow-up ticket replaces renderSlotsStep entirely:
  // day pills with swipeable day panes, slot cards with remove/replace
  // (removeMesocycleBuilderExerciseSlot / replaceMesocycleBuilderSlotExercise),
  // and the Save flow (saveMesocycle + mesocycleRepository.create). The
  // wizard routing above already reaches this pane, and the engine has
  // generated and auto-filled the draft schedule on entry.
  // ---------------------------------------------------------------------
  const renderSlotsStep = (): React.ReactElement => {
    if (wizard === null) {
      return <View />;
    }
    const slotCount = wizard.draftWorkouts.reduce(
      (total, day) => total + day.slots.length,
      0
    );

    return (
      <View style={styles.stubCard}>
        <Text style={styles.stubTitle}>3. Slots — Exercise Slots</Text>
        <Text style={styles.stubBody}>
          Draft ready: {wizard.draftWorkouts.length} Days • {slotCount} Exercise
          Slots.
        </Text>
        <Text style={styles.stubBody}>
          The Exercise Slots editor and Save arrive in the next update.
        </Text>
      </View>
    );
  };

  if (wizard === null || wizardAssets === null) {
    return <View style={styles.screen}>{renderOverview()}</View>;
  }

  const setupHint = getSetupStepHint(wizard.structureValidation);
  const budgetBlocked =
    wizard.step === 'Budget' && !wizard.recoveryBudget.isWithinBudget;

  let stepPane: React.ReactElement;
  if (wizard.step === 'Setup') {
    stepPane = renderSetupStep();
  } else if (wizard.step === 'Budget') {
    stepPane = renderBudgetStep();
  } else {
    stepPane = renderSlotsStep();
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

      <ScrollView contentContainerStyle={styles.wizardBody}>
        {stepPane}
      </ScrollView>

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
          <Pressable
            style={[
              styles.primaryButton,
              !wizard.canAdvance && styles.primaryButtonDisabled,
            ]}
            disabled={!wizard.canAdvance}
            onPress={handleAdvanceStep}
          >
            <Text style={styles.primaryButtonText}>Next: Exercise Slots →</Text>
          </Pressable>
        )}
        {wizard.step === 'Slots' && (
          <>
            <Pressable
              style={[styles.primaryButton, styles.primaryButtonDisabled]}
              disabled
            >
              <Text style={styles.primaryButtonText}>Save Mesocycle</Text>
            </Pressable>
            <Text style={styles.ctaCaption}>
              Save unlocks with the Exercise Slots editor (next update).
            </Text>
          </>
        )}
        {wizard.step === 'Setup' && setupHint !== null && (
          <Text style={styles.ctaHint}>{setupHint}</Text>
        )}
        {budgetBlocked && (
          <Text style={styles.ctaHint}>
            {getBudgetStepHint(wizard.recoveryBudget)}
          </Text>
        )}
      </View>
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
  budgetHint: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  budgetHintOver: {
    color: PALETTE.orange,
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

  // Step 3 stub
  stubCard: {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: '#596252',
    backgroundColor: PALETTE.limeFaint,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  stubTitle: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  stubBody: {
    color: PALETTE.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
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
