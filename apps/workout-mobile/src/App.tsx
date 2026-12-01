import React, { useEffect, useState, useCallback } from 'react';
import {
  autoFillExerciseSlots,
  CreateCustomExerciseInput,
  createMaterializedMesocycle,
  DEFAULT_VOLUME_LANDMARKS,
  DraftWorkoutDay,
  EQUIPMENT_TYPES,
  EquipmentProfile,
  EquipmentType,
  Exercise,
  filterExercises,
  generateDraftWorkoutSchedule,
  getDefaultMusclePriorities,
  getMesocycleMatrixSummary,
  getPrebuiltSplitTemplate,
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
  SecondaryMuscleGroup,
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
          <section data-testid="today-screen">
            <h1>Today&apos;s Session</h1>
            <p>Offline-first active Workout logger ready for Mesocycle schedule.</p>
          </section>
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
