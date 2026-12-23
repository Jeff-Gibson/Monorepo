import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  evaluateJointPainCoachingAlert,
  evaluateSorenessCoachingAlert,
  evaluateWorkoutFinishGate,
  getTodayWorkoutContext,
  needsPostExerciseBiofeedbackPrompt,
  previewNextWeekAutoregulation,
  type Exercise,
  type ExerciseSlot,
  type JointPainRating,
  type Mesocycle,
  type PrimaryMuscleGroup,
  type PumpRating,
  type SetRow,
  type SetRowPatch,
  type SorenessRating,
  type TodayExerciseSlotContext,
  type WorkloadRating,
} from '@monorepo/workout-domain';
import {
  ExerciseRepository,
  MesocycleRepository,
} from '@monorepo/workout-data-access/core';
import { getTodayEmptyState, type TodayEmptyState } from './today-empty-state';
import { emptyStateStyles, errorToMessage } from './shared-ui';

export interface TodayScreenProps {
  readonly mesocycleRepository: MesocycleRepository;
  readonly exerciseRepository: ExerciseRepository;
  /** Opens the Mesocycles tab — Today's empty states nudge there (JEF-33). */
  readonly onOpenMesocycles: () => void;
}

const PALETTE = {
  bg: '#111412',
  panel: '#1a1e1b',
  line: '#343b35',
  text: '#e2e5df',
  muted: '#a0a79f',
  dim: '#7b847b',
  lime: '#a6b49b',
  limeInk: '#1b211a',
  btnFill: '#899583',
  btnInk: '#141a14',
  modalBg: '#202521',
  modalLine: '#3a443a',
  bgDeep: '#0c100d',
  headLine: '#202620',
  cardLine: '#29312a',
  cardDoneBg: '#1b211b',
  cardDoneLine: '#465044',
  orange: '#c59b80',
} as const;

// Scale wording follows the merged design direction's short words; the
// domain's long-form labels remain the behavioral reference vocabulary.
interface ScaleOption<Rating extends number> {
  readonly rating: Rating;
  readonly word: string;
}

// Today's no-Workout copy (JEF-33): both no-Active states point at the
// Mesocycles tab, where the builder lives. Wording follows the domain
// glossary — Mesocycle, Workout — and the landed screens' tone.
const TODAY_EMPTY_STATE_COPY: Record<
  Extract<
    TodayEmptyState,
    { kind: 'noMesocycles' | 'noActiveMesocycle' }
  >['kind'],
  { readonly title: string; readonly body: string }
> = {
  noMesocycles: {
    title: 'No Mesocycle yet',
    body: 'Nothing is planned — build your first Mesocycle and its next Workout shows up here.',
  },
  noActiveMesocycle: {
    title: 'No active Mesocycle',
    body: 'No Mesocycle is Active right now — build a new one and its next Workout shows up here.',
  },
};

const SORENESS_SCALE: readonly ScaleOption<SorenessRating>[] = [
  { rating: 1, word: 'None' },
  { rating: 2, word: 'Low' },
  { rating: 3, word: 'Mod' },
  { rating: 4, word: 'High' },
];

const JOINT_PAIN_SCALE: readonly ScaleOption<JointPainRating>[] = [
  { rating: 0, word: 'None' },
  { rating: 1, word: 'Mild' },
  { rating: 2, word: 'High' },
];

const PUMP_SCALE: readonly ScaleOption<PumpRating>[] = [
  { rating: 1, word: 'Low' },
  { rating: 2, word: 'Mod' },
  { rating: 3, word: 'Full' },
];

const WORKLOAD_SCALE: readonly ScaleOption<WorkloadRating>[] = [
  { rating: 1, word: 'Easy' },
  { rating: 2, word: 'Good' },
  { rating: 3, word: 'Hard' },
  { rating: 4, word: 'Max' },
];

interface SlotInteractionContext {
  readonly slotId: string;
  readonly primaryMuscle: PrimaryMuscleGroup;
}

function parseSetInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

function setRowDisplayValue(setRow: SetRow, field: 'load' | 'reps'): string {
  if (field === 'load') {
    if (setRow.loggedLoad !== null) {
      return String(setRow.loggedLoad);
    }
    return setRow.prescription.targetLoad !== null
      ? String(setRow.prescription.targetLoad)
      : '';
  }
  if (setRow.loggedReps !== null) {
    return String(setRow.loggedReps);
  }
  return setRow.prescription.targetReps !== null
    ? String(setRow.prescription.targetReps)
    : '';
}

function ScaleGrid<Rating extends number>({
  options,
  selected,
  onSelect,
}: {
  readonly options: readonly ScaleOption<Rating>[];
  readonly selected: Rating;
  readonly onSelect: (rating: Rating) => void;
}): React.ReactElement {
  return (
    <View style={styles.scaleGrid}>
      {options.map((option) => {
        const isActive = selected === option.rating;
        return (
          <Pressable
            key={option.rating}
            style={[styles.scaleBtn, isActive && styles.scaleBtnActive]}
            onPress={() => onSelect(option.rating)}
            accessibilityState={{ selected: isActive }}
          >
            <Text style={[styles.scaleNum, isActive && styles.scaleNumActive]}>
              {option.rating}
            </Text>
            <Text style={styles.scaleWord}>{option.word}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface TypedInputProps {
  readonly item: TodayExerciseSlotContext;
  readonly setRow: SetRow;
  readonly field: 'load' | 'reps';
  readonly onPatch: (
    setRowId: string,
    patch: SetRowPatch,
    slotContext: SlotInteractionContext
  ) => Promise<void>;
}

function TypedInput({
  item,
  setRow,
  field,
  onPatch,
}: TypedInputProps): React.ReactElement {
  const slotContext: SlotInteractionContext = {
    slotId: item.slot.id,
    primaryMuscle: item.primaryMuscleGroup,
  };
  const label = field === 'load' ? 'weight' : 'reps';

  const type = (raw: string): void => {
    const parsed = parseSetInput(raw);
    void onPatch(
      setRow.id,
      field === 'load' ? { loggedLoad: parsed } : { loggedReps: parsed },
      slotContext
    );
  };

  return (
    <View
      style={[styles.typedField, field === 'reps' && styles.typedFieldReps]}
    >
      <TextInput
        style={styles.numInput}
        keyboardType="numeric"
        value={setRowDisplayValue(setRow, field)}
        placeholder={
          field === 'reps' ? `${setRow.prescription.targetRir} RIR` : undefined
        }
        placeholderTextColor="#7b847b"
        onChangeText={type}
        accessibilityLabel={`Set ${setRow.setNumber} ${label}`}
      />
    </View>
  );
}

interface PopupSheetFrameProps {
  readonly title: string;
  readonly subtitle: string;
  readonly bottomInset: number;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

function PopupSheetFrame({
  title,
  subtitle,
  bottomInset,
  onClose,
  children,
}: PopupSheetFrameProps): React.ReactElement {
  return (
    <Pressable style={styles.sheetBackdrop} onPress={onClose}>
      <Pressable style={[styles.popupSheet, { paddingBottom: bottomInset }]}>
        <View style={styles.popupHead}>
          <View style={styles.popupHeadCopy}>
            <Text style={styles.popupTitle}>{title}</Text>
            <Text style={styles.sheetSub}>{subtitle}</Text>
          </View>
          <Pressable
            style={styles.iconBtn}
            onPress={onClose}
            accessibilityLabel="Close biofeedback"
          >
            <Text style={styles.iconBtnText}>✕</Text>
          </Pressable>
        </View>
        {children}
      </Pressable>
    </Pressable>
  );
}

export function TodayScreen({
  mesocycleRepository,
  exerciseRepository,
  onOpenMesocycles,
}: TodayScreenProps): React.ReactElement {
  const insets = useSafeAreaInsets();

  const [activeMesocycle, setActiveMesocycle] = useState<Mesocycle | null>(
    null
  );
  const [priorMesocycles, setPriorMesocycles] = useState<readonly Mesocycle[]>(
    []
  );
  // Drives Today's fresh-install distinction (JEF-33): no Mesocycle at
  // all nudges building the first one; Mesocycles without an Active one
  // nudges building the next.
  const [totalMesocycles, setTotalMesocycles] = useState(0);
  const [exercises, setExercises] = useState<readonly Exercise[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Pre-Exercise Biofeedback pop-up: targets the tapped Exercise Slot's
  // muscle; the stored rating is per Muscle Group per Workout, so every
  // box of the same muscle edits the same value.
  const [sorenessSlotId, setSorenessSlotId] = useState<string | null>(null);
  const [sorenessDraft, setSorenessDraft] = useState<SorenessRating>(1);
  // Muscles the pre-exercise sheet has already auto-prompted in this
  // Workout: on-device the sheet is a focus-stealing bottom Modal, so an
  // explicit dismissal must stick (the trigger-bar button keeps the sheet
  // re-openable at any time regardless).
  const [autoPromptedMuscles, setAutoPromptedMuscles] = useState<
    readonly PrimaryMuscleGroup[]
  >([]);

  // Post-Exercise Biofeedback pop-up (per Exercise Slot).
  const [postBioSlotId, setPostBioSlotId] = useState<string | null>(null);
  const [jointPainDraft, setJointPainDraft] = useState<JointPainRating>(0);
  const [pumpDraft, setPumpDraft] = useState<PumpRating>(2);
  const [workloadDraft, setWorkloadDraft] = useState<WorkloadRating>(2);

  const loadTodayData = useCallback(async () => {
    try {
      const [catalog, active, allMesocycles] = await Promise.all([
        exerciseRepository.listAll(),
        mesocycleRepository.findActive(),
        mesocycleRepository.findAll(),
      ]);
      setExercises(catalog);
      setActiveMesocycle(active);
      setPriorMesocycles(
        allMesocycles.filter((m) => !active || m.id !== active.id)
      );
      setTotalMesocycles(allMesocycles.length);
      setLoadError(null);
    } catch (err: unknown) {
      setLoadError(errorToMessage(err, 'Failed to load today’s workout.'));
    } finally {
      setIsLoading(false);
    }
  }, [exerciseRepository, mesocycleRepository]);

  useEffect(() => {
    void loadTodayData();
  }, [loadTodayData]);

  if (loadError !== null) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.centerStateTitle}>Today's Workout</Text>
        <Text style={styles.centerStateBody}>{loadError}</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.centerState}>
        <Text style={styles.centerStateBody}>Loading today's workout…</Text>
      </View>
    );
  }

  const todayContext =
    activeMesocycle === null
      ? null
      : getTodayWorkoutContext(activeMesocycle, exercises, priorMesocycles);

  const emptyState = getTodayEmptyState({
    activeMesocycle,
    totalMesocycles,
    hasTodayWorkout: todayContext !== null,
  });

  if (emptyState !== null) {
    if (emptyState.kind === 'allWorkoutsCompleted') {
      return (
        <View style={styles.centerState}>
          <Text style={styles.centerStateTitle}>
            {emptyState.mesocycle.name}
          </Text>
          <Text style={styles.centerStateBody}>
            All scheduled Workouts in this Mesocycle are Completed!
          </Text>
        </View>
      );
    }

    const copy = TODAY_EMPTY_STATE_COPY[emptyState.kind];
    return (
      <View style={styles.centerState}>
        <View style={emptyStateStyles.emptyStateCard}>
          <Text style={emptyStateStyles.emptyStateTitle}>{copy.title}</Text>
          <Text style={emptyStateStyles.emptyStateBody}>{copy.body}</Text>
          <Pressable
            style={styles.emptyStateAction}
            onPress={onOpenMesocycles}
            accessibilityLabel="Open the Mesocycles tab to build a Mesocycle"
          >
            <Text style={styles.emptyStateActionText}>Build a Mesocycle →</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // getTodayEmptyState returns null only when todayContext found a
  // Workout to train, so this guard is unreachable by contract — it
  // keeps the destructuring below narrowed for TypeScript.
  if (todayContext === null) {
    return <View style={styles.screen} />;
  }

  const { mesocycle, microcycle, workout, totalSets, estimatedMinutes, slots } =
    todayContext;

  const workoutIsActive = workout.status === 'InProgress';

  // JEF-46: End goes through the domain finish gate, the same one mobile web
  // Today uses. Saving Post-Exercise Biofeedback is the autoregulation
  // engine's trigger — it is what computes next week's Prescription — so
  // finishing is blocked while any Exercise Slot still needs it (the
  // Week-2 unseeded gap found on-device came from ending without saving).
  const finishGate = workoutIsActive
    ? evaluateWorkoutFinishGate(workout, exercises)
    : null;

  const openSorenessSheet = (slotId: string): void => {
    const slotContext = slots.find((s) => s.slot.id === slotId);
    if (!slotContext) {
      return;
    }
    setSorenessDraft(
      workout.sorenessRatings?.[slotContext.primaryMuscleGroup] ?? 1
    );
    setSorenessSlotId(slotId);
  };

  const openPostBioSheet = (slot: ExerciseSlot): void => {
    setJointPainDraft(slot.biofeedback?.jointPain ?? 0);
    setPumpDraft(slot.biofeedback?.pump ?? 2);
    setWorkloadDraft(slot.biofeedback?.workload ?? 2);
    setPostBioSlotId(slot.id);
  };

  const handleStartWorkout = async (): Promise<void> => {
    const updated = await mesocycleRepository.startWorkout(
      mesocycle.id,
      workout.id
    );
    setActiveMesocycle(updated);
    // Each Workout carries its own Soreness ratings.
    setAutoPromptedMuscles([]);
  };

  const completeWorkout = async (): Promise<void> => {
    const updated = await mesocycleRepository.completeWorkout(
      mesocycle.id,
      workout.id
    );
    setActiveMesocycle(updated);
    setSorenessSlotId(null);
    setPostBioSlotId(null);
  };

  // Biofeedback first, then a confirmation of the Set Rows that will be
  // logged as skipped. Confirming leaves the blanks exactly as they are.
  const handleFinishWorkout = async (
    skippedSetsConfirmed = false
  ): Promise<void> => {
    const gate = evaluateWorkoutFinishGate(workout, exercises);
    if (gate.outcome === 'Blocked') {
      // Route to the first pending sheet rather than completing without
      // the engine's input; the banner above explains why End did not
      // finish the Workout.
      openPostBioSheet(gate.pendingBiofeedbackSlots[0]);
      return;
    }
    if (gate.outcome === 'NeedsSkippedConfirmation' && !skippedSetsConfirmed) {
      Alert.alert('Finish with skipped sets?', gate.message, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finish Workout',
          onPress: () => void handleFinishWorkout(true),
        },
      ]);
      return;
    }
    await completeWorkout();
  };

  // JEF-46: an Exercise Slot asks for its Post-Exercise Biofeedback as soon
  // as every Set Row is completed — again whenever an edit cleared it.
  const openPostBioSheetIfPrompted = (
    updated: Mesocycle,
    slotId: string
  ): void => {
    const updatedWorkout = updated.microcycles
      .flatMap((micro) => micro.workouts)
      .find((w) => w.id === workout.id);
    const updatedSlot = updatedWorkout?.exerciseSlots.find(
      (s) => s.id === slotId
    );
    if (updatedSlot && needsPostExerciseBiofeedbackPrompt(updatedSlot)) {
      openPostBioSheet(updatedSlot);
    }
  };

  const handleUpdateSetRow = async (
    setRowId: string,
    patch: SetRowPatch,
    slotContext: SlotInteractionContext
  ): Promise<void> => {
    // First interaction with an unrated muscle opens the pre-exercise
    // sheet once per muscle — web-harness parity without the re-open loop
    // a focus-stealing Modal would create on-device.
    if (
      workout.sorenessRatings?.[slotContext.primaryMuscle] === undefined &&
      !autoPromptedMuscles.includes(slotContext.primaryMuscle)
    ) {
      setAutoPromptedMuscles((prev) => [...prev, slotContext.primaryMuscle]);
      openSorenessSheet(slotContext.slotId);
    }

    const updated = await mesocycleRepository.saveSetRow(
      mesocycle.id,
      setRowId,
      patch
    );
    setActiveMesocycle(updated);

    if (patch.completed === true) {
      openPostBioSheetIfPrompted(updated, slotContext.slotId);
    }
  };

  const handleAddSetRow = async (slotId: string): Promise<void> => {
    const updated = await mesocycleRepository.addSetRow(mesocycle.id, slotId);
    setActiveMesocycle(updated);
  };

  const handleRemoveSetRow = async (
    slotId: string,
    setRowId: string
  ): Promise<void> => {
    const updated = await mesocycleRepository.removeSetRow(
      mesocycle.id,
      slotId,
      setRowId
    );
    setActiveMesocycle(updated);
    // Removing a Set Row can leave every remaining one completed (JEF-46).
    openPostBioSheetIfPrompted(updated, slotId);
  };

  const handleSaveSoreness = async (): Promise<void> => {
    if (sorenessSlotId === null) {
      return;
    }
    const slotContext = slots.find((s) => s.slot.id === sorenessSlotId);
    if (!slotContext) {
      setSorenessSlotId(null);
      return;
    }
    const updated = await mesocycleRepository.savePreExerciseSoreness(
      mesocycle.id,
      {
        workoutId: workout.id,
        muscleGroup: slotContext.primaryMuscleGroup,
        soreness: sorenessDraft,
      }
    );
    setActiveMesocycle(updated);
    setSorenessSlotId(null);
  };

  const handleApplySorenessReduction = async (): Promise<void> => {
    if (sorenessSlotId === null) {
      return;
    }
    const slotContext = slots.find((s) => s.slot.id === sorenessSlotId);
    if (!slotContext) {
      setSorenessSlotId(null);
      return;
    }
    const rated = await mesocycleRepository.savePreExerciseSoreness(
      mesocycle.id,
      {
        workoutId: workout.id,
        muscleGroup: slotContext.primaryMuscleGroup,
        soreness: 4,
      }
    );
    const reduced = await mesocycleRepository.applySorenessCoachingReduction(
      rated.id,
      {
        workoutId: workout.id,
        muscleGroup: slotContext.primaryMuscleGroup,
        exercises,
      }
    );
    setActiveMesocycle(reduced);
    setSorenessSlotId(null);
  };

  const handleSavePostBio = async (): Promise<void> => {
    if (postBioSlotId === null) {
      return;
    }
    const updated = await mesocycleRepository.savePostExerciseBiofeedback(
      mesocycle.id,
      {
        workoutId: workout.id,
        exerciseSlotId: postBioSlotId,
        biofeedback: {
          jointPain: jointPainDraft,
          pump: pumpDraft,
          workload: workloadDraft,
        },
        exercises,
      }
    );
    setActiveMesocycle(updated);
    setPostBioSlotId(null);
  };

  const renderSetRowCard = (
    item: TodayExerciseSlotContext,
    setRow: SetRow
  ): React.ReactElement => {
    const interaction: SlotInteractionContext = {
      slotId: item.slot.id,
      primaryMuscle: item.primaryMuscleGroup,
    };
    const isDone = setRow.completed;

    return (
      <View
        key={setRow.id}
        style={[styles.setCard, isDone && styles.setCardDone]}
      >
        <Text style={styles.setIdx}>{setRow.setNumber}</Text>
        <TypedInput
          item={item}
          setRow={setRow}
          field="load"
          onPatch={handleUpdateSetRow}
        />
        <TypedInput
          item={item}
          setRow={setRow}
          field="reps"
          onPatch={handleUpdateSetRow}
        />
        <Pressable
          style={[styles.checkBtn, isDone && styles.checkBtnDone]}
          onPress={() =>
            void handleUpdateSetRow(
              setRow.id,
              { completed: !isDone },
              interaction
            )
          }
          accessibilityLabel={`Set ${setRow.setNumber} complete`}
          accessibilityState={{ selected: isDone }}
        >
          <Text style={styles.checkBtnText}>✓</Text>
        </Pressable>
        {!isDone && item.setRows.length > 1 ? (
          <Pressable
            style={styles.skipBtn}
            onPress={() => void handleRemoveSetRow(item.slot.id, setRow.id)}
            accessibilityLabel={`Skip set ${setRow.setNumber}`}
          >
            <Text style={styles.skipBtnText}>Skip</Text>
          </Pressable>
        ) : (
          <View style={styles.skipPlaceholder} />
        )}
      </View>
    );
  };

  const renderBoxHead = (
    item: TodayExerciseSlotContext
  ): React.ReactElement => (
    <View style={styles.boxHead}>
      <Text style={styles.todayMuscle}>{item.primaryMuscleGroup}</Text>
      <Text style={styles.todayExercise}>
        {item.exercise?.name ?? 'Assigned Exercise'}
      </Text>
    </View>
  );

  const renderActiveSlotBox = (
    item: TodayExerciseSlotContext
  ): React.ReactElement => {
    const sorenessValue =
      item.sorenessRating !== null
        ? `Soreness ${item.sorenessRating}/4`
        : 'Not rated yet';
    const postValue =
      item.slot.biofeedback !== null && item.slot.biofeedback !== undefined
        ? `${item.slot.biofeedback.jointPain} • ${item.slot.biofeedback.pump} • ${item.slot.biofeedback.workload}`
        : 'Not logged yet';

    return (
      <View key={item.slot.id} style={styles.exerciseBox}>
        {renderBoxHead(item)}
        <View style={styles.bioTriggerBar}>
          <Pressable
            style={styles.bioBtn}
            onPress={() => openSorenessSheet(item.slot.id)}
          >
            <View style={styles.bioBtnCopy}>
              <Text style={styles.bioBtnLabel}>Pre Biofeedback</Text>
              <Text style={styles.bioBtnVal}>{sorenessValue}</Text>
            </View>
            <Text style={styles.bioBtnIcon}>✎</Text>
          </Pressable>
          <Pressable
            style={styles.bioBtn}
            onPress={() => openPostBioSheet(item.slot)}
          >
            <View style={styles.bioBtnCopy}>
              <Text style={styles.bioBtnLabel}>Post Biofeedback</Text>
              <Text style={styles.bioBtnVal}>{postValue}</Text>
            </View>
            <Text style={styles.bioBtnIcon}>✎</Text>
          </Pressable>
        </View>
        <View style={styles.setList}>
          <View style={styles.setHeadRow}>
            <Text style={styles.setHeadIdx}>SET</Text>
            <Text style={[styles.setHeadLabel, styles.setHeadLoad]}>LBS</Text>
            <Text style={[styles.setHeadLabel, styles.setHeadReps]}>REPS</Text>
            <Text style={styles.setHeadDone}>DONE</Text>
            <View style={styles.skipPlaceholder} />
          </View>
          {item.setRows.map((setRow) => renderSetRowCard(item, setRow))}
        </View>
        <Pressable
          style={styles.addSetBtn}
          onPress={() => void handleAddSetRow(item.slot.id)}
        >
          <Text style={styles.addSetBtnText}>+ Add Set</Text>
        </Pressable>
      </View>
    );
  };

  const headerTitle = `DAY ${workout.dayNumber} of ${mesocycle.workoutsPerWeek} — ${workout.label}`;
  const headerMeta = `Week ${microcycle.weekNumber} / ${mesocycle.microcycleCount} • ${
    microcycle.isDeload
      ? `Deload (${microcycle.targetRir} RIR)`
      : `${microcycle.targetRir} RIR`
  } • ~${estimatedMinutes} min • ${totalSets} Sets`;

  const sorenessSheetSlot =
    sorenessSlotId !== null
      ? (slots.find((s) => s.slot.id === sorenessSlotId) ?? null)
      : null;
  const sorenessAlertMessage =
    sorenessSheetSlot !== null && sorenessDraft === 4
      ? (evaluateSorenessCoachingAlert(
          sorenessDraft,
          sorenessSheetSlot.primaryMuscleGroup
        )?.message ?? null)
      : null;

  const postBioSheetSlot =
    postBioSlotId !== null
      ? (slots.find((s) => s.slot.id === postBioSlotId) ?? null)
      : null;
  const postBioForecast =
    postBioSheetSlot !== null
      ? previewNextWeekAutoregulation(mesocycle, {
          workoutId: workout.id,
          exerciseSlotId: postBioSheetSlot.slot.id,
          biofeedback: {
            jointPain: jointPainDraft,
            pump: pumpDraft,
            workload: workloadDraft,
          },
          exercises,
        })
      : null;
  const jointPainAlert =
    postBioSheetSlot !== null
      ? evaluateJointPainCoachingAlert({
          jointPain: jointPainDraft,
          pump: pumpDraft,
          workload: workloadDraft,
        })
      : null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
          <Text style={styles.headerMeta}>{headerMeta}</Text>
        </View>
        {workoutIsActive && (
          <Pressable
            style={styles.endButton}
            onPress={() => void handleFinishWorkout()}
            accessibilityLabel="Finish Workout"
          >
            <Text style={styles.endButtonText}>End</Text>
          </Pressable>
        )}
      </View>

      {finishGate !== null && finishGate.outcome === 'Blocked' && (
        <View style={styles.finishGuardWrap}>
          <Text style={styles.finishGuardText}>{finishGate.message}</Text>
        </View>
      )}

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
      >
        {slots.map((item) =>
          workoutIsActive ? (
            renderActiveSlotBox(item)
          ) : (
            <View key={item.slot.id} style={styles.exerciseBox}>
              {renderBoxHead(item)}
            </View>
          )
        )}
      </ScrollView>

      {!workoutIsActive && (
        <View style={styles.bottomCtaWrap}>
          <Pressable
            style={styles.startButton}
            onPress={() => void handleStartWorkout()}
            accessibilityLabel="Start Workout"
          >
            <Text style={styles.startButtonText}>Start Workout →</Text>
          </Pressable>
        </View>
      )}

      {workoutIsActive && sorenessSheetSlot !== null && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setSorenessSlotId(null)}
        >
          <PopupSheetFrame
            title="Pre-Exercise Biofeedback"
            subtitle={`${sorenessSheetSlot.primaryMuscleGroup} — ${
              sorenessSheetSlot.exercise?.name ?? 'Assigned Exercise'
            }`}
            bottomInset={insets.bottom + 16}
            onClose={() => setSorenessSlotId(null)}
          >
            <View style={styles.scaleBlock}>
              <Text style={styles.scaleTitle}>Soreness (1–4)</Text>
              <ScaleGrid
                options={SORENESS_SCALE}
                selected={sorenessDraft}
                onSelect={setSorenessDraft}
              />
            </View>

            {sorenessAlertMessage !== null && (
              <View style={styles.coachingAlert}>
                <Text style={styles.coachingAlertText}>
                  {sorenessAlertMessage}
                </Text>
                <Pressable
                  style={styles.alertAction}
                  onPress={() => void handleApplySorenessReduction()}
                >
                  <Text style={styles.alertActionText}>
                    Reduce Today's Sets (−1)
                  </Text>
                </Pressable>
              </View>
            )}

            <Pressable
              style={styles.sheetSaveBtn}
              onPress={() => void handleSaveSoreness()}
            >
              <Text style={styles.sheetSaveBtnText}>Save</Text>
            </Pressable>
          </PopupSheetFrame>
        </Modal>
      )}

      {workoutIsActive && postBioSheetSlot !== null && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setPostBioSlotId(null)}
        >
          <PopupSheetFrame
            title="Post-Exercise Biofeedback"
            subtitle={`${
              postBioSheetSlot.exercise?.name ?? 'Assigned Exercise'
            } (${postBioSheetSlot.primaryMuscleGroup}, ${
              postBioSheetSlot.exercise?.equipmentType ?? 'Barbell'
            })`}
            bottomInset={insets.bottom + 16}
            onClose={() => setPostBioSlotId(null)}
          >
            <View style={styles.scaleBlock}>
              <Text style={styles.scaleTitle}>Joint Pain (0–2)</Text>
              <ScaleGrid
                options={JOINT_PAIN_SCALE}
                selected={jointPainDraft}
                onSelect={setJointPainDraft}
              />
            </View>

            <View style={styles.scaleBlock}>
              <Text style={styles.scaleTitle}>Pump (1–3)</Text>
              <ScaleGrid
                options={PUMP_SCALE}
                selected={pumpDraft}
                onSelect={setPumpDraft}
              />
            </View>

            <View style={styles.scaleBlock}>
              <Text style={styles.scaleTitle}>Workload (1–4)</Text>
              <ScaleGrid
                options={WORKLOAD_SCALE}
                selected={workloadDraft}
                onSelect={setWorkloadDraft}
              />
            </View>

            {postBioForecast !== null && (
              <Text style={styles.forecastText}>
                Engine Forecast (Week {postBioForecast.nextWeekNumber}
                {postBioForecast.isNextWeekDeload ? ' Deload' : ''}):{' '}
                {postBioForecast.setDelta > 0
                  ? `+${postBioForecast.setDelta}`
                  : postBioForecast.setDelta}{' '}
                Set
                {Math.abs(postBioForecast.setDelta) === 1 ? '' : 's'} (
                {postBioForecast.nextSetCount} Sets) •{' '}
                {postBioForecast.nextPrescription.targetLoad !== null
                  ? `${postBioForecast.nextPrescription.targetLoad} ${mesocycle.loadUnit} × ${postBioForecast.nextPrescription.targetReps}`
                  : 'Unseeded'}{' '}
                @ {postBioForecast.nextPrescription.targetRir} RIR
              </Text>
            )}

            {jointPainAlert !== null && (
              <View style={styles.coachingAlert}>
                <Text style={styles.coachingAlertText}>
                  {jointPainAlert.message}
                </Text>
              </View>
            )}

            <Pressable
              style={styles.sheetSaveBtn}
              onPress={() => void handleSavePostBio()}
            >
              <Text style={styles.sheetSaveBtnText}>Save</Text>
            </Pressable>
          </PopupSheetFrame>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
    backgroundColor: PALETTE.bg,
  },
  centerStateTitle: {
    color: PALETTE.text,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  centerStateBody: {
    color: PALETTE.muted,
    fontSize: 14,
    textAlign: 'center',
  },
  emptyStateAction: {
    marginTop: 6,
    backgroundColor: PALETTE.btnFill,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateActionText: {
    color: PALETTE.btnInk,
    fontSize: 13,
    fontWeight: '800',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.headLine,
  },
  headerCopy: {
    flexShrink: 1,
    gap: 3,
  },
  headerTitle: {
    color: PALETTE.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerMeta: {
    color: PALETTE.dim,
    fontSize: 12,
  },
  endButton: {
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginLeft: 12,
  },
  endButtonText: {
    color: PALETTE.muted,
    fontSize: 13,
    fontWeight: '700',
  },
  finishGuardWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: '#211814',
    borderColor: '#45352e',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  finishGuardText: {
    color: PALETTE.orange,
    fontSize: 12,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    paddingBottom: 26,
    gap: 12,
  },
  exerciseBox: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.cardLine,
    borderWidth: 1,
    borderRadius: 15,
    padding: 15,
    gap: 12,
  },
  boxHead: {
    gap: 3,
  },
  todayMuscle: {
    color: PALETTE.lime,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  todayExercise: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: '700',
  },
  bioTriggerBar: {
    flexDirection: 'row',
    gap: 8,
  },
  bioBtn: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: PALETTE.bgDeep,
    borderColor: PALETTE.cardLine,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bioBtnCopy: {
    flexShrink: 1,
    gap: 2,
  },
  bioBtnLabel: {
    color: PALETTE.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  bioBtnVal: {
    color: PALETTE.lime,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  bioBtnIcon: {
    color: PALETTE.lime,
    fontSize: 14,
  },
  setList: {
    gap: 7,
  },
  setHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  setHeadIdx: {
    width: 24,
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  setHeadLabel: {
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  setHeadLoad: {
    flex: 1,
  },
  setHeadReps: {
    flex: 1.2,
  },
  setHeadDone: {
    width: 44,
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  setCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.cardLine,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
  },
  setCardDone: {
    backgroundColor: PALETTE.cardDoneBg,
    borderColor: PALETTE.cardDoneLine,
  },
  setIdx: {
    width: 24,
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  typedField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.bgDeep,
    borderRadius: 10,
    minHeight: 44,
    overflow: 'hidden',
    paddingHorizontal: 6,
  },
  typedFieldReps: {
    flex: 1.2,
  },
  numInput: {
    flex: 1,
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'monospace',
    textAlign: 'center',
    paddingVertical: 8,
  },
  checkBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderColor: PALETTE.cardLine,
    borderWidth: 1,
  },
  checkBtnDone: {
    backgroundColor: PALETTE.btnFill,
    borderColor: PALETTE.btnFill,
  },
  checkBtnText: {
    color: PALETTE.muted,
    fontSize: 16,
    fontWeight: '800',
  },
  skipBtn: {
    width: 56,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderColor: PALETTE.cardLine,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  skipBtnText: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  skipPlaceholder: {
    width: 56,
    minHeight: 44,
  },
  addSetBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: '#4a5449',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 11,
  },
  addSetBtnText: {
    color: PALETTE.muted,
    fontSize: 13,
    fontWeight: '700',
  },
  bottomCtaWrap: {
    borderTopWidth: 1,
    borderTopColor: PALETTE.headLine,
    backgroundColor: '#101411',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  startButton: {
    backgroundColor: PALETTE.btnFill,
    borderRadius: 15,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startButtonText: {
    color: PALETTE.btnInk,
    fontSize: 14,
    fontWeight: '800',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 5, 4, 0.79)',
    justifyContent: 'flex-end',
  },
  popupSheet: {
    backgroundColor: PALETTE.modalBg,
    borderTopWidth: 1,
    borderTopColor: PALETTE.modalLine,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 12,
  },
  popupHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  popupHeadCopy: {
    flexShrink: 1,
    gap: 3,
  },
  popupTitle: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: '700',
  },
  sheetSub: {
    color: PALETTE.muted,
    fontSize: 13,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    color: PALETTE.muted,
    fontSize: 16,
    fontWeight: '700',
  },
  scaleBlock: {
    gap: 8,
  },
  scaleTitle: {
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  scaleGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  scaleBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: PALETTE.bgDeep,
    borderColor: PALETTE.cardLine,
    borderWidth: 1,
    borderRadius: 12,
  },
  scaleBtnActive: {
    borderColor: PALETTE.btnFill,
    backgroundColor: 'rgba(166, 180, 155, 0.11)',
  },
  scaleNum: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  scaleNumActive: {
    color: PALETTE.lime,
  },
  scaleWord: {
    color: PALETTE.muted,
    fontSize: 11,
  },
  coachingAlert: {
    backgroundColor: '#211814',
    borderColor: '#45352e',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  coachingAlertText: {
    color: PALETTE.orange,
    fontSize: 13,
  },
  alertAction: {
    alignSelf: 'flex-start',
    borderColor: '#45352e',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  alertActionText: {
    color: PALETTE.orange,
    fontSize: 12,
    fontWeight: '700',
  },
  forecastText: {
    color: PALETTE.dim,
    fontSize: 12,
  },
  sheetSaveBtn: {
    backgroundColor: PALETTE.btnFill,
    borderRadius: 15,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSaveBtnText: {
    color: PALETTE.btnInk,
    fontSize: 14,
    fontWeight: '800',
  },
});
