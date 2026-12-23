import React, { useEffect, useState, useCallback } from 'react';
import {
  addSetRowToSlot,
  applySorenessSetReduction,
  autoFillExerciseSlots,
  calculateBiofeedbackTrends,
  calculateExerciseProgressionAnalytics,
  calculateVolumeLandmarkAnalytics,
  CreateCustomExerciseInput,
  createMaterializedMesocycle,
  DEFAULT_VOLUME_LANDMARKS,
  DraftScheduledWorkout,
  EQUIPMENT_TYPES,
  EquipmentProfile,
  EquipmentType,
  evaluateJointPainCoachingAlert,
  evaluateWorkoutFinishGate,
  Exercise,
  ExerciseSlot,
  ExerciseSwapScope,
  extractClonedDraftScheduleFromMesocycle,
  extractSeededPrescriptionsFromMesocycles,
  filterExercises,
  finishWorkout,
  generateDraftWorkoutSchedule,
  getDefaultMusclePriorities,
  getExerciseHistoricalPerformance,
  getMesocycleMatrixSummary,
  getPrebuiltSplitTemplate,
  getTodayWorkoutContext,
  getWeek1TargetDirectSets,
  JOINT_PAIN_RATING_LABELS,
  JointPainRating,
  LoadUnit,
  logPreExerciseSoreness,
  Mesocycle,
  MesocycleStartMethod,
  MUSCLE_GROUPS,
  MUSCLE_PRIORITIES,
  MuscleGroup,
  MusclePriority,
  needsPostExerciseBiofeedbackPrompt,
  PREBUILT_SPLIT_TEMPLATES,
  PrebuiltTemplateId,
  previewNextWeekAutoregulation,
  PrimaryMuscleGroup,
  PUMP_RATING_LABELS,
  PumpRating,
  removeSetRowFromSlot,
  rolloverMesocycle,
  SecondaryMuscleGroup,
  SetRowPatch,
  SORENESS_RATING_LABELS,
  SorenessRating,
  startWorkout,
  submitPostExerciseBiofeedback,
  swapExerciseInSlot,
  updateSetRow,
  validateRecoveryBudget,
  WORKLOAD_RATING_LABELS,
  WorkloadRating,
  WorkoutFinishGate,
} from '@monorepo/workout-domain';
import {
  EquipmentProfileRepository,
  ExerciseRepository,
  MesocycleRepository,
} from '@monorepo/workout-data-access';

export type WorkoutTabName = 'Today' | 'Mesocycles' | 'Exercises' | 'Progress';

export const WORKOUT_TABS: readonly {
  readonly id: WorkoutTabName;
  readonly label: string;
  readonly icon: string;
}[] = [
  { id: 'Today', label: 'Today', icon: '⚡' },
  { id: 'Mesocycles', label: 'Mesocycles', icon: '📅' },
  { id: 'Exercises', label: 'Exercises', icon: '🏋️' },
  { id: 'Progress', label: 'Progress', icon: '📈' },
] as const;

export interface ExercisesScreenProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
  readonly mesocycleRepository?: MesocycleRepository;
}

export function ExercisesScreen({
  exerciseRepository,
  equipmentProfileRepository,
  mesocycleRepository,
}: ExercisesScreenProps): React.ReactElement {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [mesocycles, setMesocycles] = useState<Mesocycle[]>([]);
  const [equipmentProfile, setEquipmentProfile] =
    useState<EquipmentProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState<
    PrimaryMuscleGroup | 'All'
  >('All');
  const [selectedEquipmentFilter, setSelectedEquipmentFilter] = useState<
    EquipmentType | 'All'
  >('All');
  const [filterByProfileOnly, setFilterByProfileOnly] =
    useState<boolean>(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(
    null
  );
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);

  // Custom exercise form state
  const [customName, setCustomName] = useState<string>('');
  const [customPrimaryMuscle, setCustomPrimaryMuscle] =
    useState<PrimaryMuscleGroup>('Chest');
  const [customSecondaryMuscles, setCustomSecondaryMuscles] = useState<
    SecondaryMuscleGroup[]
  >([]);
  const [customEquipmentType, setCustomEquipmentType] =
    useState<EquipmentType>('Dumbbell');
  const [customMinLoadIncrement, setCustomMinLoadIncrement] =
    useState<string>('5');
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    const [profile, allMesos] = await Promise.all([
      equipmentProfileRepository.getActiveProfile(),
      mesocycleRepository ? mesocycleRepository.findAll() : Promise.resolve([]),
    ]);
    setEquipmentProfile(profile);
    setMesocycles(allMesos);

    const results = await exerciseRepository.query({
      searchQuery,
      primaryMuscleGroup: selectedMuscleGroup,
      equipmentType: selectedEquipmentFilter,
      equipmentProfile: filterByProfileOnly ? profile : undefined,
    });
    setExercises(results);
  }, [
    equipmentProfileRepository,
    exerciseRepository,
    mesocycleRepository,
    searchQuery,
    selectedMuscleGroup,
    selectedEquipmentFilter,
    filterByProfileOnly,
  ]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleToggleProfileEquipment = async (equipmentType: EquipmentType) => {
    const updated =
      await equipmentProfileRepository.toggleEquipmentType(equipmentType);
    setEquipmentProfile(updated);
    if (filterByProfileOnly) {
      const results = await exerciseRepository.query({
        searchQuery,
        primaryMuscleGroup: selectedMuscleGroup,
        equipmentType: selectedEquipmentFilter,
        equipmentProfile: updated,
      });
      setExercises(results);
    }
  };

  const handleToggleSecondaryMuscle = (muscle: SecondaryMuscleGroup) => {
    setCustomSecondaryMuscles((prev) =>
      prev.includes(muscle)
        ? prev.filter((m) => m !== muscle)
        : [...prev, muscle]
    );
  };

  const handleCreateCustomExercise = async () => {
    try {
      setCustomFormError(null);
      const increment = Number(customMinLoadIncrement);
      const input: CreateCustomExerciseInput = {
        name: customName,
        primaryMuscleGroup: customPrimaryMuscle,
        secondaryMuscleGroups: customSecondaryMuscles,
        equipmentType: customEquipmentType,
        minLoadIncrement: increment,
      };
      const created = await exerciseRepository.createCustom(input);
      setCustomName('');
      setCustomSecondaryMuscles([]);
      setIsCustomModalOpen(false);
      await loadCatalog();
      setSelectedExercise(created);
    } catch (err) {
      setCustomFormError(
        err instanceof Error ? err.message : 'Failed to create exercise'
      );
    }
  };

  return (
    <div data-testid="exercises-screen">
      {/* Header */}
      <header>
        <div>
          <h1>Exercise Catalog</h1>
          <p>{exercises.length} Exercises • Local SQLite Offline</p>
        </div>
        <button
          type="button"
          onClick={() => setIsCustomModalOpen(true)}
          data-testid="open-custom-exercise-modal"
        >
          + Custom
        </button>
      </header>

      {/* Search Bar */}
      <div>
        <input
          type="search"
          aria-label="Search exercises"
          placeholder="Search exercises (e.g., Squat, Flye, Curl)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Equipment Profile Card */}
      {equipmentProfile && (
        <section aria-label="My Gym Equipment Profile">
          <div>
            <span>My Gym Equipment Profile</span>
            <span>
              {equipmentProfile.availableEquipmentTypes.length} /{' '}
              {EQUIPMENT_TYPES.length} Active
            </span>
          </div>
          <div>
            {EQUIPMENT_TYPES.map((eq) => {
              const isAvailable =
                equipmentProfile.availableEquipmentTypes.includes(eq);
              return (
                <button
                  key={eq}
                  type="button"
                  aria-pressed={isAvailable}
                  onClick={() => void handleToggleProfileEquipment(eq)}
                >
                  {isAvailable ? `✓ ${eq}` : eq}
                </button>
              );
            })}
          </div>
          <label>
            <input
              type="checkbox"
              checked={filterByProfileOnly}
              onChange={(e) => setFilterByProfileOnly(e.target.checked)}
            />
            Filter catalog by active Equipment Profile
          </label>
        </section>
      )}

      {/* Primary Muscle Group Filter Pills */}
      <section aria-label="Filter by Primary Muscle Group">
        <button
          type="button"
          aria-pressed={selectedMuscleGroup === 'All'}
          onClick={() => setSelectedMuscleGroup('All')}
        >
          All Muscles ({MUSCLE_GROUPS.length})
        </button>
        {MUSCLE_GROUPS.map((muscle) => (
          <button
            key={muscle}
            type="button"
            aria-pressed={selectedMuscleGroup === muscle}
            onClick={() => setSelectedMuscleGroup(muscle)}
          >
            {muscle}
          </button>
        ))}
      </section>

      {/* Equipment Type Filter Pills */}
      <section aria-label="Filter by Equipment Type">
        <button
          type="button"
          aria-pressed={selectedEquipmentFilter === 'All'}
          onClick={() => setSelectedEquipmentFilter('All')}
        >
          All Equipment
        </button>
        {EQUIPMENT_TYPES.map((equipment) => (
          <button
            key={equipment}
            type="button"
            aria-pressed={selectedEquipmentFilter === equipment}
            onClick={() => setSelectedEquipmentFilter(equipment)}
          >
            {equipment}
          </button>
        ))}
      </section>

      {/* Exercise Detail View */}
      {selectedExercise &&
        (() => {
          const historicalPerformance = getExerciseHistoricalPerformance(
            mesocycles,
            selectedExercise.id
          );
          return (
            <aside
              aria-label="Exercise Details"
              data-testid="exercise-detail-view"
            >
              <div>
                <h2>{selectedExercise.name}</h2>
                <button
                  type="button"
                  onClick={() => setSelectedExercise(null)}
                  aria-label="Close detail view"
                >
                  Close
                </button>
              </div>
              <dl>
                <dt>Primary Muscle Group</dt>
                <dd>{selectedExercise.primaryMuscleGroup}</dd>
                <dt>Secondary Muscle Groups</dt>
                <dd>
                  {selectedExercise.secondaryMuscleGroups.length > 0
                    ? selectedExercise.secondaryMuscleGroups.join(', ')
                    : 'None (Isolation)'}
                </dd>
                <dt>Equipment Type</dt>
                <dd>{selectedExercise.equipmentType}</dd>
                <dt>Minimum Load Increment</dt>
                <dd>{selectedExercise.minLoadIncrement} lbs</dd>
                <dt>
                  Volume Landmarks ({selectedExercise.primaryMuscleGroup})
                </dt>
                <dd>
                  MV:{' '}
                  {
                    DEFAULT_VOLUME_LANDMARKS[
                      selectedExercise.primaryMuscleGroup
                    ].mv
                  }{' '}
                  • MEV:{' '}
                  {
                    DEFAULT_VOLUME_LANDMARKS[
                      selectedExercise.primaryMuscleGroup
                    ].mev
                  }{' '}
                  • MAV:{' '}
                  {
                    DEFAULT_VOLUME_LANDMARKS[
                      selectedExercise.primaryMuscleGroup
                    ].mav
                  }{' '}
                  • MRV:{' '}
                  {
                    DEFAULT_VOLUME_LANDMARKS[
                      selectedExercise.primaryMuscleGroup
                    ].mrv
                  }
                </dd>
                <dt>Historical Performance</dt>
                <dd data-testid="exercise-detail-history">
                  {historicalPerformance.entries.length === 0 ? (
                    <span>No prior logged working sets yet.</span>
                  ) : (
                    <div>
                      <div>
                        <strong>
                          Best e1RM: {historicalPerformance.personalBest1RM} lbs
                        </strong>{' '}
                        • {historicalPerformance.totalCompletedSets} completed
                        sets
                      </div>
                      <ul>
                        {historicalPerformance.entries.map((entry, idx) => (
                          <li
                            key={`${entry.mesocycleId}-w${entry.weekNumber}-d${entry.dayNumber}-${idx}`}
                          >
                            {entry.mesocycleName} • W{entry.weekNumber} D
                            {entry.dayNumber}: {entry.workingLoad} ×{' '}
                            {entry.workingReps} ({entry.completedSets} sets •
                            e1RM {entry.estimated1RM} lbs)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </dd>
              </dl>
            </aside>
          );
        })()}

      {/* Custom Exercise Creation Modal */}
      {isCustomModalOpen && (
        <section
          aria-label="Create Custom Exercise"
          data-testid="custom-exercise-modal"
        >
          <h2>Create Custom Exercise</h2>
          {customFormError && <p role="alert">{customFormError}</p>}
          <div>
            <label>
              Exercise Name
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g., Pendulum Squat"
              />
            </label>
          </div>
          <div>
            <label>
              Primary Muscle Group
              <select
                value={customPrimaryMuscle}
                onChange={(e) =>
                  setCustomPrimaryMuscle(e.target.value as PrimaryMuscleGroup)
                }
              >
                {MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <span>Secondary Muscle Groups (Optional)</span>
            <div>
              {MUSCLE_GROUPS.filter((m) => m !== customPrimaryMuscle).map(
                (m) => (
                  <label key={m}>
                    <input
                      type="checkbox"
                      checked={customSecondaryMuscles.includes(m)}
                      onChange={() => handleToggleSecondaryMuscle(m)}
                    />
                    {m}
                  </label>
                )
              )}
            </div>
          </div>
          <div>
            <label>
              Equipment Type
              <select
                value={customEquipmentType}
                onChange={(e) =>
                  setCustomEquipmentType(e.target.value as EquipmentType)
                }
              >
                {EQUIPMENT_TYPES.map((eq) => (
                  <option key={eq} value={eq}>
                    {eq}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <label>
              Minimum Load Increment
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={customMinLoadIncrement}
                onChange={(e) => setCustomMinLoadIncrement(e.target.value)}
              />
            </label>
          </div>
          <div>
            <button
              type="button"
              onClick={() => void handleCreateCustomExercise()}
            >
              Save Custom Exercise
            </button>
            <button type="button" onClick={() => setIsCustomModalOpen(false)}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* Exercise Catalog List */}
      <ul aria-label="Exercise Catalog List">
        {exercises.map((exercise) => (
          <li key={exercise.id}>
            <button type="button" onClick={() => setSelectedExercise(exercise)}>
              <div>
                <strong>{exercise.name}</strong>
                {exercise.isCustom && <span> (Custom)</span>}
              </div>
              <div>
                {exercise.primaryMuscleGroup} (Primary)
                {exercise.secondaryMuscleGroups.length > 0
                  ? ` • ${exercise.secondaryMuscleGroups.join(', ')}`
                  : ''}
              </div>
              <div>
                Equip: {exercise.equipmentType} • Step:{' '}
                {exercise.minLoadIncrement} lbs
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface MesocyclesScreenProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
  readonly mesocycleRepository?: MesocycleRepository;
}

export function MesocyclesScreen({
  exerciseRepository,
  equipmentProfileRepository,
  mesocycleRepository,
}: MesocyclesScreenProps): React.ReactElement {
  const [activeMesocycle, setActiveMesocycle] = useState<Mesocycle | null>(
    null
  );
  const [allMesocycles, setAllMesocycles] = useState<Mesocycle[]>([]);
  const [isBuilderOpen, setIsBuilderOpen] = useState<boolean>(true);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  // Catalog & profile state
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [equipmentProfile, setEquipmentProfile] =
    useState<EquipmentProfile | null>(null);

  // Step 1 state
  const [mesoName, setMesoName] = useState<string>(
    'Upper / Lower Mesocycle #1'
  );
  const [startMethod, setStartMethod] =
    useState<MesocycleStartMethod>('PrebuiltTemplate');
  const [templateId, setTemplateId] =
    useState<PrebuiltTemplateId>('UpperLower');
  const [sourceMesocycleId, setSourceMesocycleId] = useState<string | null>(
    null
  );
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState<number>(4);
  const [microcycleCount, setMicrocycleCount] = useState<number>(5);
  const [loadUnit, setLoadUnit] = useState<LoadUnit>('lbs');

  // Step 2 state
  const [musclePriorities, setMusclePriorities] = useState<
    Record<MuscleGroup, MusclePriority>
  >(() => getPrebuiltSplitTemplate('UpperLower').defaultMusclePriorities);

  // Step 3 state
  const [draftWorkouts, setDraftWorkouts] = useState<DraftScheduledWorkout[]>(
    []
  );
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [selectedMatrixWeekNumber, setSelectedMatrixWeekNumber] = useState<
    number | null
  >(null);

  const loadInitialData = useCallback(async () => {
    const [catalog, profile, existingActive, allSaved] = await Promise.all([
      exerciseRepository.listAll(),
      equipmentProfileRepository.getActiveProfile(),
      mesocycleRepository
        ? mesocycleRepository.findActive()
        : Promise.resolve(null),
      mesocycleRepository ? mesocycleRepository.findAll() : Promise.resolve([]),
    ]);
    setExercises(catalog);
    setEquipmentProfile(profile);
    setAllMesocycles(allSaved);
    if (existingActive) {
      setActiveMesocycle(existingActive);
      setSourceMesocycleId(existingActive.id);
      setIsBuilderOpen(false);
    } else if (allSaved.length > 0) {
      setSourceMesocycleId(allSaved[0].id);
    }
  }, [equipmentProfileRepository, exerciseRepository, mesocycleRepository]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const recoveryBudget = validateRecoveryBudget(musclePriorities);

  const handleSelectTemplate = (nextTemplateId: PrebuiltTemplateId) => {
    setTemplateId(nextTemplateId);
    const tpl = getPrebuiltSplitTemplate(nextTemplateId);
    setWorkoutsPerWeek(tpl.recommendedWorkoutsPerWeek);
    setMusclePriorities({ ...tpl.defaultMusclePriorities });
    setMesoName(`${tpl.name} Hypertrophy Mesocycle`);
  };

  const handleSetMusclePriority = (
    muscle: MuscleGroup,
    priority: MusclePriority
  ) => {
    setMusclePriorities((prev) => ({
      ...prev,
      [muscle]: priority,
    }));
  };

  const handleProceedToStep2 = () => {
    setBuilderError(null);
    setWizardStep(2);
  };

  const handleProceedToStep3 = () => {
    if (!recoveryBudget.isWithinBudget) {
      setBuilderError(
        `Over Recovery Budget (${recoveryBudget.usedPoints} / ${recoveryBudget.maxPoints} pts). Lower one or more muscles to Grow or Maintain.`
      );
      return;
    }
    setBuilderError(null);

    const sourceMeso =
      startMethod === 'ClonePreviousMesocycle'
        ? (allMesocycles.find((m) => m.id === sourceMesocycleId) ??
          activeMesocycle)
        : null;

    const generated =
      sourceMeso && sourceMeso.workoutsPerWeek === workoutsPerWeek
        ? extractClonedDraftScheduleFromMesocycle(sourceMeso, musclePriorities)
        : generateDraftWorkoutSchedule({
            workoutsPerWeek,
            startMethod,
            templateId: startMethod === 'PrebuiltTemplate' ? templateId : null,
            musclePriorities,
          });
    setDraftWorkouts(generated);
    setWizardStep(3);
  };

  const handleAutoFillSlots = () => {
    setBuilderError(null);
    const filled = autoFillExerciseSlots(draftWorkouts, {
      exercises,
      equipmentProfile: equipmentProfile ?? undefined,
    });
    setDraftWorkouts(filled);
  };

  const handleSelectSlotExercise = (
    dayNumber: number,
    slotId: string,
    exerciseId: string
  ) => {
    setDraftWorkouts((prev) =>
      prev.map((day) => {
        if (day.dayNumber !== dayNumber) {
          return day;
        }
        return {
          ...day,
          slots: day.slots.map((slot) =>
            slot.id === slotId ? { ...slot, exerciseId } : slot
          ),
        };
      })
    );
  };

  const handleCreateMesocycle = async () => {
    try {
      setBuilderError(null);
      const priorMesocycles = mesocycleRepository
        ? await mesocycleRepository.findAll()
        : [];
      const seededPrescriptionsByExerciseId =
        extractSeededPrescriptionsFromMesocycles(priorMesocycles);

      const sourceMeso =
        startMethod === 'ClonePreviousMesocycle'
          ? (allMesocycles.find((m) => m.id === sourceMesocycleId) ??
            activeMesocycle)
          : null;

      if (
        startMethod === 'ClonePreviousMesocycle' &&
        sourceMeso &&
        mesocycleRepository
      ) {
        const rolledOver = await mesocycleRepository.rolloverMesocycle(
          sourceMeso.id,
          {
            name: mesoName,
            workoutsPerWeek,
            microcycleCount,
            loadUnit,
            musclePriorities,
            draftWorkouts,
            exercises,
            equipmentProfile: equipmentProfile ?? undefined,
          }
        );
        setActiveMesocycle(rolledOver);
        setAllMesocycles(await mesocycleRepository.findAll());
        setIsBuilderOpen(false);
        return;
      }

      const materialized = createMaterializedMesocycle({
        name: mesoName,
        workoutsPerWeek,
        microcycleCount,
        loadUnit,
        startMethod,
        templateId: startMethod === 'PrebuiltTemplate' ? templateId : null,
        sourceMesocycleId:
          startMethod === 'ClonePreviousMesocycle'
            ? (sourceMeso?.id ?? null)
            : null,
        musclePriorities,
        draftWorkouts,
        exercises,
        equipmentProfile: equipmentProfile ?? undefined,
        seededPrescriptionsByExerciseId,
      });

      const saved = mesocycleRepository
        ? await mesocycleRepository.save(materialized)
        : materialized;

      setActiveMesocycle(saved);
      setAllMesocycles((prev) => [
        saved,
        ...prev.filter((m) => m.id !== saved.id),
      ]);
      setIsBuilderOpen(false);
    } catch (err) {
      setBuilderError(
        err instanceof Error ? err.message : 'Failed to create Mesocycle'
      );
    }
  };

  if (!isBuilderOpen && activeMesocycle) {
    const summary = getMesocycleMatrixSummary(activeMesocycle, exercises);
    const week1DirectSets = summary.weeklyDirectSetsByWeek[1] ?? {};
    const resolvedMatrixWeekNumber =
      selectedMatrixWeekNumber ?? summary.nextWorkout?.weekNumber ?? 1;
    const selectedWeekDirectSets =
      summary.weeklyDirectSetsByWeek[resolvedMatrixWeekNumber] ??
      week1DirectSets;

    return (
      <section data-testid="mesocycles-screen">
        <header>
          <div>
            <h1>{activeMesocycle.name}</h1>
            <p>
              {activeMesocycle.microcycleCount} Microcycles •{' '}
              {activeMesocycle.workoutsPerWeek} Workouts/Wk •{' '}
              {activeMesocycle.loadUnit}
            </p>
          </div>
          <button
            type="button"
            data-testid="open-new-meso-builder"
            onClick={() => {
              setWizardStep(1);
              setIsBuilderOpen(true);
            }}
          >
            + New Meso
          </button>
        </header>

        <section
          aria-label="Mesocycle Calendar Matrix"
          data-testid="mesocycle-calendar-matrix"
        >
          <div>
            <h2>Microcycle Schedule &amp; RIR Ramp</h2>
            <span>{summary.completionPercentage}% Complete</span>
          </div>

          <table>
            <thead>
              <tr>
                <th>Workout</th>
                {summary.headers.map((header) => (
                  <th key={header.weekNumber}>
                    W{header.weekNumber} •{' '}
                    {header.isDeload
                      ? 'Deload (4 RIR)'
                      : `${header.targetRir} RIR`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.dayNumber}>
                  <td>
                    <strong>Day {row.dayNumber}</strong> ({row.label})
                  </td>
                  {row.cells.map((cell) => (
                    <td
                      key={cell.workoutId}
                      data-testid={`matrix-cell-w${cell.weekNumber}-d${cell.dayNumber}`}
                    >
                      <span>
                        {cell.status === 'Completed'
                          ? '✓ Completed'
                          : cell.isNext
                            ? 'NEXT'
                            : cell.status}
                      </span>{' '}
                      <span>({cell.totalSets} sets)</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section
          aria-label="Weekly Direct Sets per Primary Muscle Group"
          data-testid="weekly-direct-sets-summary"
        >
          <div>
            <h2>
              Week {resolvedMatrixWeekNumber} Direct Sets per Primary Muscle
              Group
            </h2>
            <nav
              aria-label="Matrix Microcycle Week Selector"
              data-testid="matrix-week-selector"
            >
              {summary.headers.map((header) => (
                <button
                  key={header.weekNumber}
                  type="button"
                  data-testid={`matrix-select-week-${header.weekNumber}`}
                  aria-pressed={resolvedMatrixWeekNumber === header.weekNumber}
                  onClick={() => setSelectedMatrixWeekNumber(header.weekNumber)}
                >
                  W{header.weekNumber}
                  {header.isDeload ? ' (Deload)' : ''}
                </button>
              ))}
            </nav>
          </div>
          <ul>
            {MUSCLE_GROUPS.map((muscle) => {
              const weekSets = selectedWeekDirectSets[muscle] ?? 0;
              const baseSets = week1DirectSets[muscle] ?? 0;
              const delta = weekSets - baseSets;
              return (
                <li key={muscle} data-testid={`matrix-direct-sets-${muscle}`}>
                  <strong>{muscle}</strong> (
                  {activeMesocycle.musclePriorities[muscle]}):{' '}
                  <span>{weekSets} direct sets/wk</span>
                  {resolvedMatrixWeekNumber !== 1 && (
                    <span data-testid={`matrix-direct-sets-delta-${muscle}`}>
                      {' '}
                      ({delta > 0 ? `+${delta}` : delta} vs W1)
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </section>
    );
  }

  return (
    <section data-testid="mesocycles-screen">
      <header>
        <div>
          <h1>Meso Builder</h1>
          <p>
            Step {wizardStep} of 3 • {workoutsPerWeek} Workouts/Wk •{' '}
            {microcycleCount} Microcycles (Final Deload)
          </p>
        </div>
        {activeMesocycle && (
          <button type="button" onClick={() => setIsBuilderOpen(false)}>
            View Matrix
          </button>
        )}
      </header>

      {builderError && <p role="alert">{builderError}</p>}

      {wizardStep === 1 && (
        <section
          aria-label="Step 1: Start Method, Frequency & Duration"
          data-testid="meso-builder-step-1"
        >
          <h2>Step 1: Setup &amp; Schedule</h2>
          <div>
            <label>
              Mesocycle Name
              <input
                type="text"
                value={mesoName}
                onChange={(e) => setMesoName(e.target.value)}
              />
            </label>
          </div>

          <div>
            <span>Start Method</span>
            <div>
              <button
                type="button"
                aria-pressed={startMethod === 'PrebuiltTemplate'}
                onClick={() => setStartMethod('PrebuiltTemplate')}
              >
                Prebuilt Template
              </button>
              <button
                type="button"
                aria-pressed={startMethod === 'CustomPriorities'}
                onClick={() => {
                  setStartMethod('CustomPriorities');
                  setMusclePriorities(getDefaultMusclePriorities('Maintain'));
                }}
              >
                Custom Priorities
              </button>
              <button
                type="button"
                data-testid="start-method-clone-previous"
                aria-pressed={startMethod === 'ClonePreviousMesocycle'}
                onClick={() => {
                  setStartMethod('ClonePreviousMesocycle');
                  const source =
                    allMesocycles.find((m) => m.id === sourceMesocycleId) ??
                    activeMesocycle ??
                    allMesocycles[0] ??
                    null;
                  if (source) {
                    setSourceMesocycleId(source.id);
                    setWorkoutsPerWeek(source.workoutsPerWeek);
                    setMicrocycleCount(source.microcycleCount);
                    setLoadUnit(source.loadUnit);
                    setMusclePriorities({ ...source.musclePriorities });
                    setMesoName(`${source.name} (Rollover)`);
                  }
                }}
              >
                Clone Previous Mesocycle
              </button>
            </div>
          </div>

          {startMethod === 'ClonePreviousMesocycle' &&
            allMesocycles.length > 0 && (
              <div>
                <label>
                  Source Mesocycle to Clone
                  <select
                    aria-label="Source Mesocycle to Clone"
                    value={sourceMesocycleId ?? allMesocycles[0]?.id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSourceMesocycleId(nextId);
                      const chosen = allMesocycles.find((m) => m.id === nextId);
                      if (chosen) {
                        setWorkoutsPerWeek(chosen.workoutsPerWeek);
                        setMicrocycleCount(chosen.microcycleCount);
                        setLoadUnit(chosen.loadUnit);
                        setMusclePriorities({ ...chosen.musclePriorities });
                        setMesoName(`${chosen.name} (Rollover)`);
                      }
                    }}
                  >
                    {allMesocycles.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.status})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

          {startMethod === 'PrebuiltTemplate' && (
            <div>
              <span>Prebuilt Split Template</span>
              <div>
                {PREBUILT_SPLIT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    aria-pressed={templateId === tpl.id}
                    onClick={() => handleSelectTemplate(tpl.id)}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label>
              Workouts per Microcycle (2–6)
              <select
                aria-label="Workouts per Microcycle"
                value={workoutsPerWeek}
                onChange={(e) => setWorkoutsPerWeek(Number(e.target.value))}
              >
                {[2, 3, 4, 5, 6].map((freq) => (
                  <option key={freq} value={freq}>
                    {freq} Workouts / Week
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <label>
              Mesocycle Duration (4–8 Microcycles, final week Deload)
              <select
                aria-label="Mesocycle Duration"
                value={microcycleCount}
                onChange={(e) => setMicrocycleCount(Number(e.target.value))}
              >
                {[4, 5, 6, 7, 8].map((weeks) => (
                  <option key={weeks} value={weeks}>
                    {weeks} Microcycles (Week {weeks} Deload)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <span>Load Unit System</span>
            <div>
              {(['lbs', 'kg'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={loadUnit === unit}
                  onClick={() => setLoadUnit(unit)}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            data-testid="step-1-next"
            onClick={handleProceedToStep2}
          >
            Next: Muscle Priorities
          </button>
        </section>
      )}

      {wizardStep === 2 && (
        <section
          aria-label="Step 2: Muscle Priorities & Recovery Budget"
          data-testid="meso-builder-step-2"
        >
          <h2>Step 2: Muscle Priorities &amp; Recovery Budget</h2>

          <div data-testid="recovery-budget-meter">
            <strong>Systemic Recovery Budget:</strong>{' '}
            <span>
              {recoveryBudget.usedPoints} / {recoveryBudget.maxPoints} pts
            </span>{' '}
            <span>
              ({recoveryBudget.counts.Emphasize} Emphasize •{' '}
              {recoveryBudget.counts.Grow} Grow •{' '}
              {recoveryBudget.counts.Maintain} Maintain)
            </span>
            {!recoveryBudget.isWithinBudget && (
              <p role="alert">
                Recovery Budget exceeded! Reduce one or more Muscle Groups to
                proceed.
              </p>
            )}
          </div>

          <ul>
            {MUSCLE_GROUPS.map((muscle) => {
              const currentPriority = musclePriorities[muscle];
              const week1Sets = getWeek1TargetDirectSets(
                muscle,
                currentPriority
              );
              return (
                <li key={muscle}>
                  <div>
                    <strong>{muscle}</strong>{' '}
                    <span>(Week 1: {week1Sets} sets/wk)</span>
                  </div>
                  <div>
                    {MUSCLE_PRIORITIES.map((priority) => (
                      <button
                        key={priority}
                        type="button"
                        aria-label={`${muscle} ${priority}`}
                        aria-pressed={currentPriority === priority}
                        onClick={() =>
                          handleSetMusclePriority(muscle, priority)
                        }
                      >
                        {priority}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>

          <div>
            <button type="button" onClick={() => setWizardStep(1)}>
              Back
            </button>
            <button
              type="button"
              data-testid="step-2-next"
              disabled={!recoveryBudget.isWithinBudget}
              onClick={handleProceedToStep3}
            >
              Next: Exercise Slots
            </button>
          </div>
        </section>
      )}

      {wizardStep === 3 && (
        <section
          aria-label="Step 3: Daily Exercise Slots & Auto-Fill"
          data-testid="meso-builder-step-3"
        >
          <div>
            <h2>Step 3: Exercise Slots &amp; Equipment Auto-Fill</h2>
            <button
              type="button"
              data-testid="auto-fill-exercises-btn"
              onClick={handleAutoFillSlots}
            >
              ⚡ Auto-Fill Equipment
            </button>
          </div>

          {draftWorkouts.map((day) => (
            <div key={day.dayNumber} data-testid={`draft-day-${day.dayNumber}`}>
              <h3>
                Day {day.dayNumber}: {day.label}
              </h3>
              <ul>
                {day.slots.map((slot) => {
                  const compatibleExercises = filterExercises(exercises, {
                    primaryMuscleGroup: slot.muscleGroup,
                    equipmentProfile: equipmentProfile ?? undefined,
                  });
                  return (
                    <li key={slot.id}>
                      <span>
                        Slot {slot.orderIndex}:{' '}
                        <strong>{slot.muscleGroup}</strong> (
                        {slot.week1SetCount} sets)
                      </span>
                      <select
                        aria-label={`Day ${day.dayNumber} Slot ${slot.orderIndex} ${slot.muscleGroup} Exercise`}
                        value={slot.exerciseId ?? ''}
                        onChange={(e) =>
                          handleSelectSlotExercise(
                            day.dayNumber,
                            slot.id,
                            e.target.value
                          )
                        }
                      >
                        <option value="">-- Select Exercise --</option>
                        {compatibleExercises.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.name} ({ex.equipmentType})
                          </option>
                        ))}
                      </select>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

          <div>
            <button type="button" onClick={() => setWizardStep(2)}>
              Back
            </button>
            <button
              type="button"
              data-testid="confirm-create-mesocycle"
              onClick={() => void handleCreateMesocycle()}
            >
              Create {microcycleCount}-Week Mesocycle
            </button>
          </div>
        </section>
      )}
    </section>
  );
}

export interface TodayScreenProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
  readonly mesocycleRepository?: MesocycleRepository;
  readonly onOpenMesocycles?: () => void;
}

export function TodayScreen({
  exerciseRepository,
  equipmentProfileRepository,
  mesocycleRepository,
  onOpenMesocycles,
}: TodayScreenProps): React.ReactElement {
  const [activeMesocycle, setActiveMesocycle] = useState<Mesocycle | null>(
    null
  );
  const [priorMesocycles, setPriorMesocycles] = useState<Mesocycle[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [equipmentProfile, setEquipmentProfile] =
    useState<EquipmentProfile | null>(null);

  // Swap modal state
  const [swapSlotId, setSwapSlotId] = useState<string | null>(null);
  const [swapMuscleGroup, setSwapMuscleGroup] =
    useState<PrimaryMuscleGroup>('Chest');
  const [swapExerciseId, setSwapExerciseId] = useState<string>('');
  const [swapScope, setSwapScope] = useState<ExerciseSwapScope>('todayOnly');

  // Pre-Exercise Soreness sheet state
  const [activeSorenessMuscle, setActiveSorenessMuscle] =
    useState<PrimaryMuscleGroup | null>(null);

  // Post-Exercise Biofeedback bottom sheet state
  const [biofeedbackSlotId, setBiofeedbackSlotId] = useState<string | null>(
    null
  );
  const [jointPainRating, setJointPainRating] = useState<JointPainRating>(0);
  const [pumpRating, setPumpRating] = useState<PumpRating>(2);
  const [workloadRating, setWorkloadRating] = useState<WorkloadRating>(2);

  // Skipped-sets confirmation (JEF-46): shown when Finish is pressed while
  // some Set Rows would be logged as skipped.
  const [skippedSetsConfirmation, setSkippedSetsConfirmation] =
    useState<Extract<
      WorkoutFinishGate,
      { outcome: 'NeedsSkippedConfirmation' }
    > | null>(null);

  const loadTodayData = useCallback(async () => {
    const [catalog, profile, active, allMesos] = await Promise.all([
      exerciseRepository.listAll(),
      equipmentProfileRepository.getActiveProfile(),
      mesocycleRepository
        ? mesocycleRepository.findActive()
        : Promise.resolve(null),
      mesocycleRepository ? mesocycleRepository.findAll() : Promise.resolve([]),
    ]);
    setExercises(catalog);
    setEquipmentProfile(profile);
    setActiveMesocycle(active);
    setPriorMesocycles(allMesos.filter((m) => !active || m.id !== active.id));
  }, [equipmentProfileRepository, exerciseRepository, mesocycleRepository]);

  useEffect(() => {
    void loadTodayData();
  }, [loadTodayData]);

  if (!activeMesocycle) {
    return (
      <section data-testid="today-screen">
        <header>
          <h1>Today&apos;s Workout</h1>
          <p>No active Mesocycle scheduled.</p>
        </header>
        {onOpenMesocycles && (
          <button
            type="button"
            data-testid="today-open-meso-builder"
            onClick={onOpenMesocycles}
          >
            Build a Mesocycle
          </button>
        )}
      </section>
    );
  }

  const todayContext = getTodayWorkoutContext(
    activeMesocycle,
    exercises,
    priorMesocycles
  );

  if (!todayContext) {
    return (
      <section data-testid="today-screen">
        <header>
          <h1>{activeMesocycle.name}</h1>
          <p>All scheduled Workouts in this Mesocycle are Completed!</p>
        </header>
      </section>
    );
  }

  const { mesocycle, microcycle, workout, totalSets, estimatedMinutes, slots } =
    todayContext;

  const handleStartWorkout = async () => {
    const updated = mesocycleRepository
      ? await mesocycleRepository.startWorkout(mesocycle.id, workout.id)
      : startWorkout(mesocycle, workout.id);
    setActiveMesocycle(updated);
  };

  const openBiofeedbackSheet = (slot: ExerciseSlot) => {
    setBiofeedbackSlotId(slot.id);
    setJointPainRating(slot.biofeedback?.jointPain ?? 0);
    setPumpRating(slot.biofeedback?.pump ?? 2);
    setWorkloadRating(slot.biofeedback?.workload ?? 2);
  };

  // JEF-46: an Exercise Slot asks for its Post-Exercise Biofeedback as soon
  // as every Set Row is completed — again whenever an edit cleared it.
  const openBiofeedbackSheetIfPrompted = (
    updated: Mesocycle,
    slotId: string
  ) => {
    const updatedSlot = updated.microcycles
      .flatMap((m) => m.workouts)
      .find((w) => w.id === workout.id)
      ?.exerciseSlots.find((s) => s.id === slotId);
    if (updatedSlot && needsPostExerciseBiofeedbackPrompt(updatedSlot)) {
      openBiofeedbackSheet(updatedSlot);
    }
  };

  const handleUpdateSetRow = async (
    setRowId: string,
    patch: SetRowPatch,
    slotContext?: {
      readonly slotId: string;
      readonly primaryMuscle: PrimaryMuscleGroup;
    }
  ) => {
    if (
      slotContext &&
      workout.sorenessRatings?.[slotContext.primaryMuscle] === undefined
    ) {
      setActiveSorenessMuscle(slotContext.primaryMuscle);
    }

    const updated = mesocycleRepository
      ? await mesocycleRepository.saveSetRow(mesocycle.id, setRowId, patch)
      : updateSetRow(mesocycle, setRowId, patch);
    setActiveMesocycle(updated);

    if (patch.completed === true && slotContext) {
      openBiofeedbackSheetIfPrompted(updated, slotContext.slotId);
    }
  };

  const handleLogPreExerciseSoreness = async (
    muscleGroup: PrimaryMuscleGroup,
    soreness: SorenessRating
  ) => {
    const input = {
      workoutId: workout.id,
      muscleGroup,
      soreness,
    };
    const updated = mesocycleRepository
      ? await mesocycleRepository.savePreExerciseSoreness(mesocycle.id, input)
      : logPreExerciseSoreness(mesocycle, input);
    setActiveMesocycle(updated);
    setActiveSorenessMuscle(null);
  };

  const handleApplySorenessSetReduction = async (
    muscleGroup: PrimaryMuscleGroup
  ) => {
    const input = {
      workoutId: workout.id,
      muscleGroup,
      exercises,
    };
    const updated = mesocycleRepository
      ? await mesocycleRepository.applySorenessCoachingReduction(
          mesocycle.id,
          input
        )
      : applySorenessSetReduction(mesocycle, input);
    setActiveMesocycle(updated);
  };

  const handleOpenPostExerciseBiofeedbackSheet = (slotId: string) => {
    const slot = workout.exerciseSlots.find((s) => s.id === slotId);
    if (slot) {
      openBiofeedbackSheet(slot);
    }
  };

  const handleSavePostExerciseBiofeedback = async () => {
    if (!biofeedbackSlotId) {
      return;
    }

    const input = {
      workoutId: workout.id,
      exerciseSlotId: biofeedbackSlotId,
      biofeedback: {
        jointPain: jointPainRating,
        pump: pumpRating,
        workload: workloadRating,
      },
      exercises,
    };

    const updated = mesocycleRepository
      ? await mesocycleRepository.savePostExerciseBiofeedback(
          mesocycle.id,
          input
        )
      : submitPostExerciseBiofeedback(mesocycle, input);

    setActiveMesocycle(updated);
    setBiofeedbackSlotId(null);
  };

  const handleAddSetRow = async (exerciseSlotId: string) => {
    const updated = mesocycleRepository
      ? await mesocycleRepository.addSetRow(mesocycle.id, exerciseSlotId)
      : addSetRowToSlot(mesocycle, exerciseSlotId);
    setActiveMesocycle(updated);
  };

  const handleRemoveSetRow = async (
    exerciseSlotId: string,
    setRowId: string
  ) => {
    const updated = mesocycleRepository
      ? await mesocycleRepository.removeSetRow(
          mesocycle.id,
          exerciseSlotId,
          setRowId
        )
      : removeSetRowFromSlot(mesocycle, exerciseSlotId, setRowId);
    setActiveMesocycle(updated);
    // Removing a Set Row can leave every remaining one completed (JEF-46).
    openBiofeedbackSheetIfPrompted(updated, exerciseSlotId);
  };

  const handleOpenSwapModal = (
    slotId: string,
    muscleGroup: PrimaryMuscleGroup,
    currentExerciseId: string
  ) => {
    const candidates = filterExercises(exercises, {
      primaryMuscleGroup: muscleGroup,
      equipmentProfile: equipmentProfile ?? undefined,
    }).filter((ex) => ex.id !== currentExerciseId);

    setSwapSlotId(slotId);
    setSwapMuscleGroup(muscleGroup);
    setSwapExerciseId(candidates[0]?.id ?? '');
    setSwapScope('todayOnly');
  };

  const handleConfirmSwapExercise = async () => {
    if (!swapSlotId || !swapExerciseId) {
      return;
    }

    const seededMap = extractSeededPrescriptionsFromMesocycles([
      mesocycle,
      ...priorMesocycles,
    ]);
    const historicalSeed = seededMap[swapExerciseId];

    const swapInput = {
      workoutId: workout.id,
      exerciseSlotId: swapSlotId,
      newExerciseId: swapExerciseId,
      scope: swapScope,
      historicalSeed,
    };

    const updated = mesocycleRepository
      ? await mesocycleRepository.swapExerciseSlot(mesocycle.id, swapInput)
      : swapExerciseInSlot(mesocycle, swapInput);

    setActiveMesocycle(updated);
    setSwapSlotId(null);
  };

  const completeWorkout = async () => {
    const updated = mesocycleRepository
      ? await mesocycleRepository.completeWorkout(mesocycle.id, workout.id)
      : finishWorkout(mesocycle, workout.id);
    setActiveMesocycle(updated);
  };

  // JEF-46: Finish goes through the domain gate, the same one native Today
  // uses — Post-Exercise Biofeedback first, then a confirmation of the sets
  // that will be logged as skipped.
  const handleFinishWorkout = async (skippedSetsConfirmed = false) => {
    const gate = evaluateWorkoutFinishGate(workout, exercises);
    if (gate.outcome === 'Blocked') {
      openBiofeedbackSheet(gate.pendingBiofeedbackSlots[0]);
      return;
    }
    if (gate.outcome === 'NeedsSkippedConfirmation' && !skippedSetsConfirmed) {
      setSkippedSetsConfirmation(gate);
      return;
    }
    await completeWorkout();
  };

  // The logger stays usable behind the confirmation, so the gate is
  // re-checked rather than trusting what it said when Finish was pressed.
  const handleConfirmFinishWithSkippedSets = async () => {
    setSkippedSetsConfirmation(null);
    await handleFinishWorkout(true);
  };

  const uniqueMuscleGroups = Array.from(
    new Set(
      slots.map((s) => s.exercise?.primaryMuscleGroup ?? s.slot.muscleGroup)
    )
  );

  // Screen 1: Today Dashboard View (when today's scheduled Workout is Planned)
  if (workout.status === 'Planned') {
    return (
      <section data-testid="today-screen">
        <header>
          <div>
            <h1>Today&apos;s Workout</h1>
            <p>{mesocycle.name}</p>
          </div>
          <span data-testid="today-rir-badge">
            Week {microcycle.weekNumber} / {mesocycle.microcycleCount} •{' '}
            {microcycle.isDeload
              ? `Deload (${microcycle.targetRir} RIR)`
              : `${microcycle.targetRir} RIR`}
          </span>
        </header>

        {/* Active Mesocycle Context Banner */}
        <section
          aria-label="Active Mesocycle Context"
          data-testid="today-meso-banner"
        >
          <div>
            <span>
              DAY {workout.dayNumber} OF {mesocycle.workoutsPerWeek} •{' '}
              {workout.label.toUpperCase()}
            </span>
            <span>
              ~{estimatedMinutes} min • {totalSets} Sets
            </span>
          </div>
          <div>
            Target Effort: Leave {microcycle.targetRir} Rep
            {microcycle.targetRir === 1 ? '' : 's'} in Reserve (
            {microcycle.targetRir} RIR)
          </div>
          <div>
            {uniqueMuscleGroups.map((muscle) => (
              <span key={muscle}>
                {muscle} • {mesocycle.musclePriorities[muscle]}
              </span>
            ))}
          </div>
        </section>

        <h2>Prescribed Exercise Order ({slots.length})</h2>

        <ul aria-label="Prescribed Exercise Slots">
          {slots.map((item, idx) => {
            const exerciseName = item.exercise?.name ?? 'Assigned Exercise';
            const primaryMuscle =
              item.exercise?.primaryMuscleGroup ?? item.slot.muscleGroup;
            const equipmentType = item.exercise?.equipmentType ?? 'Barbell';

            return (
              <li
                key={item.slot.id}
                data-testid={`today-preview-slot-${idx + 1}`}
              >
                <div>
                  <div>
                    <span>{primaryMuscle}</span>
                    <span>{equipmentType}</span>
                  </div>
                  <h3>
                    {idx + 1}. {exerciseName}
                  </h3>
                  <span>{item.setCount} Sets</span>
                </div>
                <div data-testid={`today-preview-prescription-${idx + 1}`}>
                  {item.isUnseeded ? (
                    <span>
                      Target: {item.prescription.targetRir} RIR — Unseeded (log
                      Set 1 to establish working weight)
                    </span>
                  ) : (
                    <span>
                      Prescription:{' '}
                      <strong>
                        {item.prescription.targetLoad} {mesocycle.loadUnit} ×{' '}
                        {item.prescription.targetReps} reps
                      </strong>{' '}
                      @ {item.prescription.targetRir} RIR
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          data-testid="start-workout-btn"
          onClick={() => void handleStartWorkout()}
        >
          ▶ START WORKOUT
        </button>
      </section>
    );
  }

  // Screen 2: Active Workout Logger View (when Workout is InProgress)
  const swapTargetSlot = swapSlotId
    ? (workout.exerciseSlots.find((s) => s.id === swapSlotId) ?? null)
    : null;
  const swapCandidates = filterExercises(exercises, {
    primaryMuscleGroup: swapMuscleGroup,
    equipmentProfile: equipmentProfile ?? undefined,
  });
  const isConfirmSwapDisabled =
    !swapExerciseId ||
    !swapTargetSlot ||
    swapExerciseId === swapTargetSlot.exerciseId;

  const activeBiofeedbackSlotContext = biofeedbackSlotId
    ? (slots.find((s) => s.slot.id === biofeedbackSlotId) ?? null)
    : null;

  const liveAutoregulationForecast =
    activeBiofeedbackSlotContext && biofeedbackSlotId
      ? previewNextWeekAutoregulation(mesocycle, {
          workoutId: workout.id,
          exerciseSlotId: biofeedbackSlotId,
          biofeedback: {
            jointPain: jointPainRating,
            pump: pumpRating,
            workload: workloadRating,
          },
          exercises,
        })
      : null;

  const liveJointPainCoachingAlert = evaluateJointPainCoachingAlert({
    jointPain: jointPainRating,
    pump: pumpRating,
    workload: workloadRating,
  });

  // JEF-46: explains why Finish opens the Biofeedback sheet instead (native
  // Today shows the same guard).
  const finishGate = evaluateWorkoutFinishGate(workout, exercises);

  return (
    <section data-testid="active-workout-logger">
      <header>
        <div>
          <h1>
            Day {workout.dayNumber}: {workout.label}
          </h1>
          <p>
            {mesocycle.name} • Week {microcycle.weekNumber} /{' '}
            {mesocycle.microcycleCount} • Target: {microcycle.targetRir} RIR
          </p>
        </div>
        <button
          type="button"
          data-testid="finish-workout-btn"
          onClick={() => void handleFinishWorkout()}
        >
          Finish Workout
        </button>
      </header>

      {finishGate.outcome === 'Blocked' && (
        <div role="alert" data-testid="finish-guard">
          <p>{finishGate.message}</p>
        </div>
      )}

      {skippedSetsConfirmation && (
        <div
          role="dialog"
          aria-labelledby="skipped-sets-confirm-title"
          data-testid="skipped-sets-confirm"
        >
          <div>
            <h2 id="skipped-sets-confirm-title">Finish with skipped sets?</h2>
            <p>{skippedSetsConfirmation.message}</p>
          </div>
          <div>
            <button
              type="button"
              data-testid="confirm-finish-skipped-sets-btn"
              onClick={() => void handleConfirmFinishWithSkippedSets()}
            >
              Finish Workout
            </button>
            <button
              type="button"
              data-testid="cancel-finish-skipped-sets-btn"
              onClick={() => setSkippedSetsConfirmation(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {activeSorenessMuscle && (
        <section
          aria-label="Pre-Exercise Soreness Check"
          data-testid="pre-exercise-soreness-sheet"
        >
          <div>
            <h2>Pre-Exercise Soreness Check ({activeSorenessMuscle})</h2>
            <p>
              How did {activeSorenessMuscle} recover since its previous session?
            </p>
          </div>
          <div>
            {([1, 2, 3, 4] as const).map((rating) => (
              <button
                key={rating}
                type="button"
                data-testid={`sheet-soreness-option-${activeSorenessMuscle}-${rating}`}
                aria-pressed={
                  workout.sorenessRatings?.[activeSorenessMuscle] === rating
                }
                onClick={() =>
                  void handleLogPreExerciseSoreness(
                    activeSorenessMuscle,
                    rating
                  )
                }
              >
                {rating}: {SORENESS_RATING_LABELS[rating]}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setActiveSorenessMuscle(null)}>
            Dismiss
          </button>
        </section>
      )}

      {activeBiofeedbackSlotContext && (
        <section
          aria-label="Post-Exercise Biofeedback Sheet"
          data-testid="post-exercise-biofeedback-sheet"
        >
          <header>
            <div>
              <span>3B. Post-Exercise Biofeedback</span>
              <h2>
                {activeBiofeedbackSlotContext.exercise?.name ??
                  'Completed Exercise'}{' '}
                ({activeBiofeedbackSlotContext.primaryMuscleGroup})
              </h2>
            </div>
            <span>{activeBiofeedbackSlotContext.musclePriority}</span>
          </header>

          {/* 1. Joint Pain */}
          <div>
            <span>1. Joint Pain / Discomfort</span>
            <div>
              {([0, 1, 2] as const).map((rating) => (
                <button
                  key={rating}
                  type="button"
                  data-testid={`biofeedback-joint-pain-${rating}`}
                  aria-pressed={jointPainRating === rating}
                  onClick={() => setJointPainRating(rating)}
                >
                  {rating}: {JOINT_PAIN_RATING_LABELS[rating]}
                </button>
              ))}
            </div>
          </div>

          {liveJointPainCoachingAlert && (
            <div role="status" data-testid="joint-pain-coaching-alert">
              <p>{liveJointPainCoachingAlert.message}</p>
              <div>
                <button
                  type="button"
                  data-testid="joint-pain-swap-exercise-btn"
                  onClick={() => {
                    const targetSlot = activeBiofeedbackSlotContext.slot;
                    setBiofeedbackSlotId(null);
                    handleOpenSwapModal(
                      targetSlot.id,
                      activeBiofeedbackSlotContext.primaryMuscleGroup,
                      targetSlot.exerciseId
                    );
                    setSwapScope('remainingMicrocycles');
                  }}
                >
                  Swap Exercise
                </button>
                <button
                  type="button"
                  data-testid="joint-pain-reduce-next-week-btn"
                  onClick={() => void handleSavePostExerciseBiofeedback()}
                >
                  Reduce Next Week Load &amp; Sets
                </button>
              </div>
            </div>
          )}

          {/* 2. Muscle Pump */}
          <div>
            <span>
              2. {activeBiofeedbackSlotContext.primaryMuscleGroup} Pump (Cell
              Swelling)
            </span>
            <div>
              {([1, 2, 3] as const).map((rating) => (
                <button
                  key={rating}
                  type="button"
                  data-testid={`biofeedback-pump-${rating}`}
                  aria-pressed={pumpRating === rating}
                  onClick={() => setPumpRating(rating)}
                >
                  {rating}: {PUMP_RATING_LABELS[rating]}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Workload / Disruption */}
          <div>
            <span>3. Workload / Disruption</span>
            <div>
              {([1, 2, 3, 4] as const).map((rating) => (
                <button
                  key={rating}
                  type="button"
                  data-testid={`biofeedback-workload-${rating}`}
                  aria-pressed={workloadRating === rating}
                  onClick={() => setWorkloadRating(rating)}
                >
                  {rating}: {WORKLOAD_RATING_LABELS[rating]}
                </button>
              ))}
            </div>
          </div>

          {/* Live Engine Forecast Preview */}
          {liveAutoregulationForecast && (
            <div data-testid="biofeedback-engine-forecast">
              <span>
                Engine Forecast (Week{' '}
                {liveAutoregulationForecast.nextWeekNumber}
                {liveAutoregulationForecast.isNextWeekDeload ? ' Deload' : ''}
                ):
              </span>{' '}
              <strong>
                {liveAutoregulationForecast.setDelta > 0
                  ? `+${liveAutoregulationForecast.setDelta}`
                  : liveAutoregulationForecast.setDelta}{' '}
                Set
                {Math.abs(liveAutoregulationForecast.setDelta) === 1
                  ? ''
                  : 's'}{' '}
                ({liveAutoregulationForecast.nextSetCount} Sets) •{' '}
                {liveAutoregulationForecast.nextPrescription.targetLoad !== null
                  ? `${liveAutoregulationForecast.nextPrescription.targetLoad} ${mesocycle.loadUnit} × ${liveAutoregulationForecast.nextPrescription.targetReps}`
                  : 'Unseeded'}{' '}
                @ {liveAutoregulationForecast.nextPrescription.targetRir} RIR
              </strong>
            </div>
          )}

          <div>
            <button
              type="button"
              data-testid="save-post-exercise-biofeedback-btn"
              onClick={() => void handleSavePostExerciseBiofeedback()}
            >
              Save Biofeedback
            </button>
            <button type="button" onClick={() => setBiofeedbackSlotId(null)}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {swapSlotId && (
        <section
          aria-label="Swap Exercise Modal"
          data-testid="swap-exercise-modal"
        >
          <h2>Swap Exercise ({swapMuscleGroup})</h2>
          <div>
            <label>
              Replacement Exercise
              <select
                aria-label="Replacement Exercise"
                value={swapExerciseId}
                onChange={(e) => setSwapExerciseId(e.target.value)}
              >
                {swapCandidates.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.equipmentType})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <span>Swap Scope</span>
            <div>
              <button
                type="button"
                data-testid="swap-scope-today"
                aria-pressed={swapScope === 'todayOnly'}
                onClick={() => setSwapScope('todayOnly')}
              >
                Today&apos;s Workout Only
              </button>
              <button
                type="button"
                data-testid="swap-scope-remaining"
                aria-pressed={swapScope === 'remainingMicrocycles'}
                onClick={() => setSwapScope('remainingMicrocycles')}
              >
                All Remaining Weeks
              </button>
            </div>
          </div>
          <div>
            <button
              type="button"
              data-testid="confirm-swap-exercise-btn"
              disabled={isConfirmSwapDisabled}
              onClick={() => void handleConfirmSwapExercise()}
            >
              Confirm Swap
            </button>
            <button type="button" onClick={() => setSwapSlotId(null)}>
              Cancel
            </button>
          </div>
        </section>
      )}

      {slots.map((item, slotIdx) => {
        const exerciseName = item.exercise?.name ?? 'Assigned Exercise';
        const primaryMuscle =
          item.exercise?.primaryMuscleGroup ?? item.slot.muscleGroup;
        const equipmentType = item.exercise?.equipmentType ?? 'Barbell';
        const minIncrement = item.exercise?.minLoadIncrement ?? 5;

        return (
          <article
            key={item.slot.id}
            data-testid={`active-slot-card-${slotIdx + 1}`}
          >
            <header>
              <div>
                <span>
                  {primaryMuscle} • {item.musclePriority}
                </span>
                <span>Target: {item.prescription.targetRir} RIR</span>
              </div>
              <h2>{exerciseName}</h2>
              <p>
                {equipmentType} • Min step: {minIncrement} {mesocycle.loadUnit}
              </p>
              {item.previousPerformance && (
                <p data-testid={`slot-${slotIdx + 1}-previous-summary`}>
                  Last week (W{item.previousPerformance.weekNumber}):{' '}
                  {item.previousPerformance.sets
                    .map((s) => `${s.loggedLoad} × ${s.loggedReps}`)
                    .join(', ')}
                </p>
              )}
            </header>

            {/* Pre-Exercise Soreness Check Strip & Prompt (Screen 3A) */}
            <div data-testid={`slot-${slotIdx + 1}-soreness-strip`}>
              <div>
                <span>Pre-Exercise Soreness ({primaryMuscle}):</span>{' '}
                {item.sorenessRating !== null ? (
                  <strong>
                    ✓ {item.sorenessRating}:{' '}
                    {SORENESS_RATING_LABELS[item.sorenessRating]}
                  </strong>
                ) : (
                  <span>Not rated yet</span>
                )}
              </div>
              {(item.needsSorenessPrompt || item.sorenessRating === null) && (
                <div>
                  {([1, 2, 3, 4] as const).map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      data-testid={`soreness-option-${primaryMuscle}-${rating}`}
                      aria-pressed={item.sorenessRating === rating}
                      onClick={() =>
                        void handleLogPreExerciseSoreness(primaryMuscle, rating)
                      }
                    >
                      {rating}: {SORENESS_RATING_LABELS[rating]}
                    </button>
                  ))}
                </div>
              )}
              {item.sorenessCoachingAlert && (
                <div
                  role="status"
                  data-testid={`soreness-coaching-alert-${primaryMuscle}`}
                >
                  <p>{item.sorenessCoachingAlert.message}</p>
                  <button
                    type="button"
                    data-testid={`apply-soreness-reduction-${primaryMuscle}`}
                    onClick={() =>
                      void handleApplySorenessSetReduction(primaryMuscle)
                    }
                  >
                    Reduce Today&apos;s Sets (-1)
                  </button>
                </div>
              )}
            </div>

            {item.slot.biofeedback && (
              <div data-testid={`slot-${slotIdx + 1}-biofeedback-summary`}>
                <span>
                  Biofeedback Logged: Joint Pain{' '}
                  {JOINT_PAIN_RATING_LABELS[item.slot.biofeedback.jointPain]} •
                  Pump {PUMP_RATING_LABELS[item.slot.biofeedback.pump]} •
                  Workload{' '}
                  {WORKLOAD_RATING_LABELS[item.slot.biofeedback.workload]}
                </span>
                <button
                  type="button"
                  data-testid={`edit-biofeedback-slot-${slotIdx + 1}`}
                  onClick={() =>
                    handleOpenPostExerciseBiofeedbackSheet(item.slot.id)
                  }
                >
                  Edit Biofeedback
                </button>
              </div>
            )}

            <table>
              <thead>
                <tr>
                  <th>SET</th>
                  <th>PREVIOUS</th>
                  <th>{mesocycle.loadUnit.toUpperCase()}</th>
                  <th>REPS</th>
                  <th>RIR</th>
                  <th>DONE</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {item.setRows.map((setRow, rowIdx) => {
                  const prevSet = item.previousPerformance?.sets[rowIdx];
                  const prevDisplay = prevSet
                    ? `${prevSet.loggedLoad} × ${prevSet.loggedReps}`
                    : item.prescription.targetLoad !== null &&
                        item.prescription.targetReps !== null
                      ? `${item.prescription.targetLoad} × ${item.prescription.targetReps}`
                      : '—';

                  const loadDisplayValue =
                    setRow.loggedLoad !== null
                      ? String(setRow.loggedLoad)
                      : setRow.prescription.targetLoad !== null
                        ? String(setRow.prescription.targetLoad)
                        : '';

                  const repsDisplayValue =
                    setRow.loggedReps !== null
                      ? String(setRow.loggedReps)
                      : setRow.prescription.targetReps !== null
                        ? String(setRow.prescription.targetReps)
                        : '';

                  return (
                    <tr
                      key={setRow.id}
                      data-testid={`slot-${slotIdx + 1}-set-${setRow.setNumber}`}
                    >
                      <td>{setRow.setNumber}</td>
                      <td>{prevDisplay}</td>
                      <td>
                        <input
                          type="number"
                          aria-label={`Slot ${slotIdx + 1} Set ${setRow.setNumber} Load`}
                          placeholder="—"
                          value={loadDisplayValue}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            const parsed = raw === '' ? null : Number(raw);
                            void handleUpdateSetRow(
                              setRow.id,
                              {
                                loggedLoad:
                                  parsed !== null && !Number.isNaN(parsed)
                                    ? parsed
                                    : null,
                              },
                              {
                                slotId: item.slot.id,
                                primaryMuscle,
                              }
                            );
                          }}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          aria-label={`Slot ${slotIdx + 1} Set ${setRow.setNumber} Reps`}
                          placeholder="—"
                          value={repsDisplayValue}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            const parsed = raw === '' ? null : Number(raw);
                            void handleUpdateSetRow(
                              setRow.id,
                              {
                                loggedReps:
                                  parsed !== null && !Number.isNaN(parsed)
                                    ? parsed
                                    : null,
                              },
                              {
                                slotId: item.slot.id,
                                primaryMuscle,
                              }
                            );
                          }}
                        />
                      </td>
                      <td>{setRow.prescription.targetRir}</td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Slot ${slotIdx + 1} Set ${setRow.setNumber} Done`}
                          checked={setRow.completed}
                          onChange={(e) =>
                            void handleUpdateSetRow(
                              setRow.id,
                              {
                                completed: e.target.checked,
                              },
                              {
                                slotId: item.slot.id,
                                primaryMuscle,
                              }
                            )
                          }
                        />
                      </td>
                      <td>
                        {!setRow.completed && item.setRows.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove Slot ${slotIdx + 1} Set ${setRow.setNumber}`}
                            onClick={() =>
                              void handleRemoveSetRow(item.slot.id, setRow.id)
                            }
                          >
                            Skip
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div>
              <button
                type="button"
                data-testid={`add-set-slot-${slotIdx + 1}`}
                onClick={() => void handleAddSetRow(item.slot.id)}
              >
                + Add Set
              </button>
              <button
                type="button"
                data-testid={`swap-exercise-slot-${slotIdx + 1}`}
                onClick={() =>
                  handleOpenSwapModal(
                    item.slot.id,
                    primaryMuscle,
                    item.slot.exerciseId
                  )
                }
              >
                ⇄ Swap Exercise
              </button>
              {item.needsPostExerciseBiofeedback && (
                <button
                  type="button"
                  data-testid={`open-biofeedback-slot-${slotIdx + 1}`}
                  onClick={() =>
                    handleOpenPostExerciseBiofeedbackSheet(item.slot.id)
                  }
                >
                  Log Biofeedback
                </button>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}

export interface ProgressScreenProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly mesocycleRepository?: MesocycleRepository;
  readonly onOpenMesocycles?: () => void;
}

export function ProgressScreen({
  exerciseRepository,
  mesocycleRepository,
  onOpenMesocycles,
}: ProgressScreenProps): React.ReactElement {
  const [activeMesocycle, setActiveMesocycle] = useState<Mesocycle | null>(
    null
  );
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [selectedWeekNumber, setSelectedWeekNumber] = useState<number | null>(
    null
  );
  const [rolloverBanner, setRolloverBanner] = useState<string | null>(null);

  const loadProgressData = useCallback(async () => {
    const [catalog, active, allMesos] = await Promise.all([
      exerciseRepository.listAll(),
      mesocycleRepository
        ? mesocycleRepository.findActive()
        : Promise.resolve(null),
      mesocycleRepository ? mesocycleRepository.findAll() : Promise.resolve([]),
    ]);
    setExercises(catalog);
    const current = active ?? allMesos[0] ?? null;
    setActiveMesocycle(current);
  }, [exerciseRepository, mesocycleRepository]);

  useEffect(() => {
    void loadProgressData();
  }, [loadProgressData]);

  if (!activeMesocycle) {
    return (
      <section data-testid="progress-screen">
        <header>
          <div>
            <h1>Volume &amp; Progression</h1>
            <p>Weekly direct sets vs. MV / MEV / MAV / MRV reference zones.</p>
          </div>
        </header>
        <p>No Mesocycle data available yet.</p>
        {onOpenMesocycles && (
          <button type="button" onClick={onOpenMesocycles}>
            Build a Mesocycle
          </button>
        )}
      </section>
    );
  }

  const volumeReport = calculateVolumeLandmarkAnalytics(
    activeMesocycle,
    selectedWeekNumber ?? undefined,
    exercises
  );
  const exerciseProgressions = calculateExerciseProgressionAnalytics(
    activeMesocycle,
    exercises
  );
  const biofeedbackTrends = calculateBiofeedbackTrends(
    activeMesocycle,
    exercises
  );

  const orderedMicrocycles = [...activeMesocycle.microcycles]
    .filter((m) => m.deletedAt === null)
    .sort((a, b) => a.weekNumber - b.weekNumber);

  const handleRolloverIntoNextMesocycle = async () => {
    if (mesocycleRepository) {
      const nextMesocycle = await mesocycleRepository.rolloverMesocycle(
        activeMesocycle.id
      );
      setActiveMesocycle(nextMesocycle);
      setSelectedWeekNumber(1);
      setRolloverBanner(
        `Rolled over into ${nextMesocycle.name} with Week 1 Prescriptions seeded from your latest non-deload working weights.`
      );
    } else {
      const result = rolloverMesocycle(activeMesocycle, { exercises });
      setActiveMesocycle(result.nextMesocycle);
      setSelectedWeekNumber(1);
      setRolloverBanner(
        `Rolled over into ${result.nextMesocycle.name} with Week 1 Prescriptions seeded from your latest non-deload working weights.`
      );
    }
  };

  return (
    <section data-testid="progress-screen">
      <header>
        <div>
          <h1>Volume &amp; Progression</h1>
          <p>{activeMesocycle.name} • Weekly Sets vs. MV / MEV / MAV / MRV</p>
        </div>
        <span data-testid="progress-week-badge">
          Week {volumeReport.weekNumber}
          {volumeReport.isDeload
            ? ` • Deload (${volumeReport.targetRir} RIR)`
            : ` • ${volumeReport.targetRir} RIR`}
        </span>
      </header>

      {rolloverBanner && (
        <div role="status" data-testid="rollover-success-banner">
          {rolloverBanner}
        </div>
      )}

      {/* Microcycle Week Selector */}
      <nav
        aria-label="Microcycle Week Selector"
        data-testid="progress-week-selector"
      >
        {orderedMicrocycles.map((micro) => (
          <button
            key={micro.id}
            type="button"
            data-testid={`progress-select-week-${micro.weekNumber}`}
            aria-pressed={volumeReport.weekNumber === micro.weekNumber}
            onClick={() => setSelectedWeekNumber(micro.weekNumber)}
          >
            W{micro.weekNumber} (
            {micro.isDeload ? 'Deload' : `${micro.targetRir} RIR`})
          </button>
        ))}
      </nav>

      {/* Weekly Direct Sets vs. Volume Landmarks Card */}
      <section
        aria-label="Weekly Direct Sets vs. Volume Landmarks"
        data-testid="volume-landmarks-card"
      >
        <div>
          <h2>Weekly Direct Sets vs. Landmarks</h2>
          <span>Sets / Wk (1:1 Primary Muscle Group Direct Sets Only)</span>
        </div>

        <ul>
          {volumeReport.items.map((item) => (
            <li
              key={item.muscleGroup}
              data-testid={`landmark-row-${item.muscleGroup}`}
            >
              <div>
                <span>
                  <strong>{item.muscleGroup}</strong> ({item.musclePriority})
                </span>
                <span>
                  {item.completedDirectSets} completed /{' '}
                  {item.scheduledDirectSets} scheduled • MRV:{' '}
                  {item.landmarks.mrv} ({item.scheduledVolumeZone})
                </span>
              </div>
              <div>
                <span>MV:{item.landmarks.mv}</span> •{' '}
                <span>MEV:{item.landmarks.mev}</span> •{' '}
                <span>MAV:{item.landmarks.mav}</span> •{' '}
                <span>MRV:{item.landmarks.mrv}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Exercise Strength & Rep Progression Card */}
      <section
        aria-label="Exercise Strength & Rep Progression"
        data-testid="exercise-progression-card"
      >
        <h2>Exercise Strength &amp; Rep Progression</h2>
        <ul>
          {exerciseProgressions.map((item) => (
            <li
              key={item.exerciseId}
              data-testid={`progression-card-${item.exerciseId}`}
            >
              <div>
                <div>
                  <h3>{item.exerciseName}</h3>
                  <p>
                    {item.primaryMuscleGroup} • Estimated 1RM &amp; Working Set
                    Progression
                  </p>
                </div>
                <span data-testid={`e1rm-delta-${item.exerciseId}`}>
                  {item.e1RMDelta !== null
                    ? `${item.e1RMDelta >= 0 ? '+' : ''}${item.e1RMDelta} ${activeMesocycle.loadUnit} e1RM`
                    : 'No completed sets yet'}
                </span>
              </div>

              <div>
                {item.weeks.map((week) => (
                  <div
                    key={week.weekNumber}
                    data-testid={`progression-${item.exerciseId}-week-${week.weekNumber}`}
                  >
                    <div>WEEK {week.weekNumber}</div>
                    <div>
                      {week.workingLoad !== null && week.workingReps !== null
                        ? `${week.workingLoad}×${week.workingReps}`
                        : week.prescribedLoad !== null &&
                            week.prescribedReps !== null
                          ? `${week.prescribedLoad}×${week.prescribedReps} (Target)`
                          : '—'}
                    </div>
                    <div>
                      {week.isDeload
                        ? `Deload (${week.targetRir} RIR)`
                        : `${week.targetRir} RIR`}
                    </div>
                    {week.estimated1RM !== null && (
                      <div>
                        e1RM: {week.estimated1RM} {activeMesocycle.loadUnit}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Biofeedback Summary Card */}
      <section
        aria-label="Biofeedback Summary"
        data-testid="biofeedback-summary-card"
      >
        <h2>Biofeedback Summary</h2>
        <p>
          Average Soreness (1–4), Pump (1–3), Workload (1–4), and Joint Pain
          (0–2) per Muscle Group across the Mesocycle.
        </p>
        <ul>
          {biofeedbackTrends.items.map((item) => (
            <li
              key={item.muscleGroup}
              data-testid={`biofeedback-trend-${item.muscleGroup}`}
            >
              <strong>{item.muscleGroup}</strong> ({item.musclePriority}):{' '}
              <span>
                Soreness: {item.averageSoreness ?? '—'} • Pump:{' '}
                {item.averagePump ?? '—'} • Workload:{' '}
                {item.averageWorkload ?? '—'} • Joint Pain:{' '}
                {item.averageJointPain ?? '—'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Mesocycle Rollover Action Card */}
      <section
        aria-label="Mesocycle Rollover Carryover"
        data-testid="mesocycle-rollover-card"
      >
        <h2>Mesocycle Rollover Carryover Ready</h2>
        <p>
          Starting the next Mesocycle will automatically carry forward your most
          recent non-deload working weights and reps into Week 1 Prescriptions
          adjusted back to 3 RIR.
        </p>
        <button
          type="button"
          data-testid="rollover-mesocycle-btn"
          onClick={() => void handleRolloverIntoNextMesocycle()}
        >
          Roll Over into Next Mesocycle
        </button>
      </section>
    </section>
  );
}

export interface WorkoutAppShellProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
  readonly mesocycleRepository?: MesocycleRepository;
  readonly initialTab?: WorkoutTabName;
}

export function WorkoutAppShell({
  exerciseRepository,
  equipmentProfileRepository,
  mesocycleRepository,
  initialTab = 'Exercises',
}: WorkoutAppShellProps): React.ReactElement {
  const [activeTab, setActiveTab] = useState<WorkoutTabName>(initialTab);

  return (
    <div data-testid="workout-app-shell">
      <main>
        {activeTab === 'Today' && (
          <TodayScreen
            exerciseRepository={exerciseRepository}
            equipmentProfileRepository={equipmentProfileRepository}
            mesocycleRepository={mesocycleRepository}
            onOpenMesocycles={() => setActiveTab('Mesocycles')}
          />
        )}
        {activeTab === 'Mesocycles' && (
          <MesocyclesScreen
            exerciseRepository={exerciseRepository}
            equipmentProfileRepository={equipmentProfileRepository}
            mesocycleRepository={mesocycleRepository}
          />
        )}
        {activeTab === 'Exercises' && (
          <ExercisesScreen
            exerciseRepository={exerciseRepository}
            equipmentProfileRepository={equipmentProfileRepository}
            mesocycleRepository={mesocycleRepository}
          />
        )}
        {activeTab === 'Progress' && (
          <ProgressScreen
            exerciseRepository={exerciseRepository}
            mesocycleRepository={mesocycleRepository}
            onOpenMesocycles={() => setActiveTab('Mesocycles')}
          />
        )}
      </main>

      <nav aria-label="Primary Bottom Tabs">
        {WORKOUT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
