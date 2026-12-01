import React, { useEffect, useState, useCallback } from 'react';
import {
  addSetRowToSlot,
  autoFillExerciseSlots,
  CreateCustomExerciseInput,
  createMaterializedMesocycle,
  DEFAULT_VOLUME_LANDMARKS,
  DraftWorkoutDay,
  EQUIPMENT_TYPES,
  EquipmentProfile,
  EquipmentType,
  Exercise,
  ExerciseSwapScope,
  extractSeededPrescriptionsFromMesocycles,
  filterExercises,
  finishWorkout,
  generateDraftWorkoutSchedule,
  getDefaultMusclePriorities,
  getMesocycleMatrixSummary,
  getPrebuiltSplitTemplate,
  getTodayWorkoutContext,
  getWeek1TargetDirectSets,
  LoadUnit,
  Mesocycle,
  MesocycleStartMethod,
  MUSCLE_GROUPS,
  MUSCLE_PRIORITIES,
  MuscleGroup,
  MusclePriority,
  PREBUILT_SPLIT_TEMPLATES,
  PrebuiltTemplateId,
  PrimaryMuscleGroup,
  removeSetRowFromSlot,
  SecondaryMuscleGroup,
  SetRowPatch,
  startWorkout,
  swapExerciseInSlot,
  updateSetRow,
  validateRecoveryBudget,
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
}

export function ExercisesScreen({
  exerciseRepository,
  equipmentProfileRepository,
}: ExercisesScreenProps): React.ReactElement {
  const [exercises, setExercises] = useState<Exercise[]>([]);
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
    const profile = await equipmentProfileRepository.getActiveProfile();
    setEquipmentProfile(profile);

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
      {selectedExercise && (
        <aside aria-label="Exercise Details" data-testid="exercise-detail-view">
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
            <dt>Volume Landmarks ({selectedExercise.primaryMuscleGroup})</dt>
            <dd>
              MV:{' '}
              {
                DEFAULT_VOLUME_LANDMARKS[selectedExercise.primaryMuscleGroup]
                  .mv
              }{' '}
              • MEV:{' '}
              {
                DEFAULT_VOLUME_LANDMARKS[selectedExercise.primaryMuscleGroup]
                  .mev
              }{' '}
              • MAV:{' '}
              {
                DEFAULT_VOLUME_LANDMARKS[selectedExercise.primaryMuscleGroup]
                  .mav
              }{' '}
              • MRV:{' '}
              {
                DEFAULT_VOLUME_LANDMARKS[selectedExercise.primaryMuscleGroup]
                  .mrv
              }
            </dd>
            <dt>Historical Performance</dt>
            <dd>No prior logged working sets yet.</dd>
          </dl>
        </aside>
      )}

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
                  setCustomPrimaryMuscle(
                    e.target.value as PrimaryMuscleGroup
                  )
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
            <button
              type="button"
              onClick={() => setIsCustomModalOpen(false)}
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {/* Exercise Catalog List */}
      <ul aria-label="Exercise Catalog List">
        {exercises.map((exercise) => (
          <li key={exercise.id}>
            <button
              type="button"
              onClick={() => setSelectedExercise(exercise)}
            >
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
  const [isBuilderOpen, setIsBuilderOpen] = useState<boolean>(true);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);

  // Catalog & profile state
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [equipmentProfile, setEquipmentProfile] =
    useState<EquipmentProfile | null>(null);

  // Step 1 state
  const [mesoName, setMesoName] = useState<string>('Upper / Lower Block #1');
  const [startMethod, setStartMethod] =
    useState<MesocycleStartMethod>('PrebuiltTemplate');
  const [templateId, setTemplateId] =
    useState<PrebuiltTemplateId>('UpperLower');
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState<number>(4);
  const [microcycleCount, setMicrocycleCount] = useState<number>(5);
  const [loadUnit, setLoadUnit] = useState<LoadUnit>('lbs');

  // Step 2 state
  const [musclePriorities, setMusclePriorities] = useState<
    Record<MuscleGroup, MusclePriority>
  >(() => getPrebuiltSplitTemplate('UpperLower').defaultMusclePriorities);

  // Step 3 state
  const [draftWorkouts, setDraftWorkouts] = useState<DraftWorkoutDay[]>([]);
  const [builderError, setBuilderError] = useState<string | null>(null);

  const loadInitialData = useCallback(async () => {
    const [catalog, profile, existingActive] = await Promise.all([
      exerciseRepository.listAll(),
      equipmentProfileRepository.getActiveProfile(),
      mesocycleRepository
        ? mesocycleRepository.findActive()
        : Promise.resolve(null),
    ]);
    setExercises(catalog);
    setEquipmentProfile(profile);
    if (existingActive) {
      setActiveMesocycle(existingActive);
      setIsBuilderOpen(false);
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
    setMesoName(`${tpl.name} Hypertrophy Block`);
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
    const generated = generateDraftWorkoutSchedule({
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

      const materialized = createMaterializedMesocycle({
        name: mesoName,
        workoutsPerWeek,
        microcycleCount,
        loadUnit,
        startMethod,
        templateId: startMethod === 'PrebuiltTemplate' ? templateId : null,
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
                <th>Workout Day</th>
                {summary.headers.map((header) => (
                  <th key={header.weekNumber}>
                    W{header.weekNumber} •{' '}
                    {header.isDeload ? 'Deload (4 RIR)' : `${header.targetRir} RIR`}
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
          <h2>Week 1 Direct Sets per Primary Muscle Group</h2>
          <ul>
            {MUSCLE_GROUPS.map((muscle) => (
              <li key={muscle}>
                <strong>{muscle}</strong> (
                {activeMesocycle.musclePriorities[muscle]}):{' '}
                <span>{week1DirectSets[muscle] ?? 0} direct sets/wk</span>
              </li>
            ))}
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
            </div>
          </div>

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
                        Slot {slot.orderIndex}: <strong>{slot.muscleGroup}</strong>{' '}
                        ({slot.week1SetCount} sets)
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
  const [swapScope, setSwapScope] =
    useState<ExerciseSwapScope>('todayOnly');

  const loadTodayData = useCallback(async () => {
    const [catalog, profile, active, allMesos] = await Promise.all([
      exerciseRepository.listAll(),
      equipmentProfileRepository.getActiveProfile(),
      mesocycleRepository
        ? mesocycleRepository.findActive()
        : Promise.resolve(null),
      mesocycleRepository
        ? mesocycleRepository.findAll()
        : Promise.resolve([]),
    ]);
    setExercises(catalog);
    setEquipmentProfile(profile);
    setActiveMesocycle(active);
    setPriorMesocycles(
      allMesos.filter((m) => !active || m.id !== active.id)
    );
  }, [equipmentProfileRepository, exerciseRepository, mesocycleRepository]);

  useEffect(() => {
    void loadTodayData();
  }, [loadTodayData]);

  if (!activeMesocycle) {
    return (
      <section data-testid="today-screen">
        <header>
          <h1>Today&apos;s Session</h1>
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

  const handleUpdateSetRow = async (setRowId: string, patch: SetRowPatch) => {
    const updated = mesocycleRepository
      ? await mesocycleRepository.saveSetRow(mesocycle.id, setRowId, patch)
      : updateSetRow(mesocycle, setRowId, patch);
    setActiveMesocycle(updated);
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
    setSwapExerciseId(candidates[0]?.id ?? currentExerciseId);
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

  const handleFinishWorkout = async () => {
    const updated = mesocycleRepository
      ? await mesocycleRepository.completeWorkout(mesocycle.id, workout.id)
      : finishWorkout(mesocycle, workout.id);
    setActiveMesocycle(updated);
  };

  const uniqueMuscleGroups = Array.from(
    new Set(
      slots.map(
        (s) => s.exercise?.primaryMuscleGroup ?? s.slot.muscleGroup
      )
    )
  );

  // Screen 1: Today Dashboard View (when today's scheduled Workout is Planned)
  if (workout.status === 'Planned') {
    return (
      <section data-testid="today-screen">
        <header>
          <div>
            <h1>Today&apos;s Session</h1>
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
          ▶ START WORKOUT SESSION
        </button>
      </section>
    );
  }

  // Screen 2: Active Workout Logger View (when Workout is InProgress)
  const swapCandidates = filterExercises(exercises, {
    primaryMuscleGroup: swapMuscleGroup,
    equipmentProfile: equipmentProfile ?? undefined,
  });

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
              onClick={() => void handleConfirmSwapExercise()}
            >
              Confirm Swap
            </button>
            <button
              type="button"
              onClick={() => setSwapSlotId(null)}
            >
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
                            void handleUpdateSetRow(setRow.id, {
                              loggedLoad:
                                parsed !== null && !Number.isNaN(parsed)
                                  ? parsed
                                  : null,
                            });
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
                            void handleUpdateSetRow(setRow.id, {
                              loggedReps:
                                parsed !== null && !Number.isNaN(parsed)
                                  ? parsed
                                  : null,
                            });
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
                            void handleUpdateSetRow(setRow.id, {
                              completed: e.target.checked,
                            })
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
            </div>
          </article>
        );
      })}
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
          />
        )}
        {activeTab === 'Progress' && (
          <section data-testid="progress-screen">
            <h1>Volume Landmarks &amp; Analytics</h1>
            <p>Weekly direct sets vs. MV / MEV / MAV / MRV reference zones.</p>
          </section>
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
