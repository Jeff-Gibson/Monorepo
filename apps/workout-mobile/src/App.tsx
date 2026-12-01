import React, { useEffect, useState, useCallback } from 'react';
import {
  CreateCustomExerciseInput,
  DEFAULT_VOLUME_LANDMARKS,
  EQUIPMENT_TYPES,
  EquipmentProfile,
  EquipmentType,
  Exercise,
  MUSCLE_GROUPS,
  PrimaryMuscleGroup,
  SecondaryMuscleGroup,
} from '@monorepo/workout-domain';
import {
  EquipmentProfileRepository,
  ExerciseRepository,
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

export interface WorkoutAppShellProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
  readonly initialTab?: WorkoutTabName;
}

export function WorkoutAppShell({
  exerciseRepository,
  equipmentProfileRepository,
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
          <section data-testid="mesocycles-screen">
            <h1>Mesocycles</h1>
            <p>Multi-week hypertrophy Mesocycle builder and Microcycle matrix.</p>
          </section>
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
