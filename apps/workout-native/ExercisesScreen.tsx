import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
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
  DEFAULT_VOLUME_LANDMARKS,
  EQUIPMENT_TYPES,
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

export interface ExercisesScreenProps {
  readonly exerciseRepository: ExerciseRepository;
  readonly equipmentProfileRepository: EquipmentProfileRepository;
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
} as const;

export function ExercisesScreen({
  exerciseRepository,
  equipmentProfileRepository,
}: ExercisesScreenProps): React.ReactElement {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [equipmentProfileAvailable, setEquipmentProfileAvailable] = useState<
    readonly EquipmentType[]
  >([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMuscleGroup, setSelectedMuscleGroup] = useState<
    PrimaryMuscleGroup | 'All'
  >('All');
  const [selectedEquipmentFilter, setSelectedEquipmentFilter] = useState<
    EquipmentType | 'All'
  >('All');
  const [filterByProfileOnly, setFilterByProfileOnly] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(
    null
  );
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  // Custom Exercise form state
  const [customName, setCustomName] = useState('');
  const [customPrimaryMuscle, setCustomPrimaryMuscle] =
    useState<PrimaryMuscleGroup>('Chest');
  const [customSecondaryMuscles, setCustomSecondaryMuscles] = useState<
    SecondaryMuscleGroup[]
  >([]);
  const [customEquipmentType, setCustomEquipmentType] =
    useState<EquipmentType>('Dumbbell');
  const [customMinLoadIncrement, setCustomMinLoadIncrement] = useState('5');
  const [customFormError, setCustomFormError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    const profile = await equipmentProfileRepository.getActiveProfile();
    setEquipmentProfileAvailable(profile.availableEquipmentTypes);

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

  const handleToggleProfileEquipment = async (
    equipmentType: EquipmentType
  ): Promise<void> => {
    const updated =
      await equipmentProfileRepository.toggleEquipmentType(equipmentType);
    setEquipmentProfileAvailable(updated.availableEquipmentTypes);
  };

  const handleToggleSecondaryMuscle = (muscle: SecondaryMuscleGroup): void => {
    setCustomSecondaryMuscles((prev) =>
      prev.includes(muscle)
        ? prev.filter((m) => m !== muscle)
        : [...prev, muscle]
    );
  };

  const handleCreateCustomExercise = async (): Promise<void> => {
    try {
      setCustomFormError(null);
      const input: CreateCustomExerciseInput = {
        name: customName,
        primaryMuscleGroup: customPrimaryMuscle,
        secondaryMuscleGroups: customSecondaryMuscles,
        equipmentType: customEquipmentType,
        minLoadIncrement: Number(customMinLoadIncrement),
      };
      const created = await exerciseRepository.createCustom(input);
      setCustomName('');
      setCustomSecondaryMuscles([]);
      setIsCustomModalOpen(false);
      await loadCatalog();
      setSelectedExercise(created);
    } catch (err) {
      setCustomFormError(
        err instanceof Error ? err.message : 'Failed to create Exercise'
      );
    }
  };

  const renderExerciseBox = ({ item }: { item: Exercise }) => (
    <Pressable
      style={styles.exerciseBox}
      onPress={() => setSelectedExercise(item)}
    >
      <View style={styles.exerciseBoxHead}>
        <Text style={styles.exerciseName}>{item.name}</Text>
        {item.isCustom && <Text style={styles.customTag}>Custom</Text>}
      </View>
      <Text style={styles.exerciseMeta}>
        {item.primaryMuscleGroup} (Primary)
        {item.secondaryMuscleGroups.length > 0
          ? ` • ${item.secondaryMuscleGroups.join(', ')}`
          : ''}
      </Text>
      <Text style={styles.exerciseMetaDim}>
        Equip: {item.equipmentType} • Step: {item.minLoadIncrement} lbs
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.headerBand}
        contentContainerStyle={styles.headerBandContent}
      >
        <Text style={styles.headerTitle}>Exercises</Text>
        <Text style={styles.headerSub}>{exercises.length} Exercises</Text>
      </ScrollView>

      <View style={styles.controls}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search exercises (e.g., Squat, Flye, Curl)..."
          placeholderTextColor={PALETTE.dim}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          <Pressable
            style={[
              styles.pill,
              selectedMuscleGroup === 'All' && styles.pillActive,
            ]}
            onPress={() => setSelectedMuscleGroup('All')}
          >
            <Text
              style={[
                styles.pillText,
                selectedMuscleGroup === 'All' && styles.pillTextActive,
              ]}
            >
              All Muscles ({MUSCLE_GROUPS.length})
            </Text>
          </Pressable>
          {MUSCLE_GROUPS.map((muscle) => (
            <Pressable
              key={muscle}
              style={[
                styles.pill,
                selectedMuscleGroup === muscle && styles.pillActive,
              ]}
              onPress={() => setSelectedMuscleGroup(muscle)}
            >
              <Text
                style={[
                  styles.pillText,
                  selectedMuscleGroup === muscle && styles.pillTextActive,
                ]}
              >
                {muscle}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          <Pressable
            style={[
              styles.pill,
              selectedEquipmentFilter === 'All' && styles.pillActive,
            ]}
            onPress={() => setSelectedEquipmentFilter('All')}
          >
            <Text
              style={[
                styles.pillText,
                selectedEquipmentFilter === 'All' && styles.pillTextActive,
              ]}
            >
              All Equipment
            </Text>
          </Pressable>
          {EQUIPMENT_TYPES.map((equipment) => (
            <Pressable
              key={equipment}
              style={[
                styles.pill,
                selectedEquipmentFilter === equipment && styles.pillActive,
              ]}
              onPress={() => setSelectedEquipmentFilter(equipment)}
            >
              <Text
                style={[
                  styles.pillText,
                  selectedEquipmentFilter === equipment &&
                    styles.pillTextActive,
                ]}
              >
                {equipment}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={styles.profileCard}>
        <View style={styles.profileCardHead}>
          <Text style={styles.profileCardTitle}>My Gym Equipment Profile</Text>
          <Text style={styles.headerSub}>
            {equipmentProfileAvailable.length} / {EQUIPMENT_TYPES.length} Active
          </Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          {EQUIPMENT_TYPES.map((equipment) => {
            const isAvailable = equipmentProfileAvailable.includes(equipment);
            return (
              <Pressable
                key={equipment}
                style={[styles.pill, isAvailable && styles.pillAvailable]}
                onPress={() => void handleToggleProfileEquipment(equipment)}
              >
                <Text
                  style={[
                    styles.pillText,
                    isAvailable && styles.pillTextActive,
                  ]}
                >
                  {isAvailable ? `✓ ${equipment}` : equipment}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          style={styles.checkboxRow}
          onPress={() => setFilterByProfileOnly((prev) => !prev)}
        >
          <Text style={styles.checkboxBox}>
            {filterByProfileOnly ? '☑' : '☐'}
          </Text>
          <Text style={styles.checkboxLabel}>
            Filter catalog by active Equipment Profile
          </Text>
        </Pressable>
      </View>

      <FlatList
        style={styles.catalogList}
        contentContainerStyle={styles.catalogListContent}
        data={exercises}
        keyExtractor={(exercise) => exercise.id}
        renderItem={renderExerciseBox}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No Exercises match the filters.</Text>
        }
      />

      <Pressable
        style={styles.customButton}
        onPress={() => setIsCustomModalOpen(true)}
      >
        <Text style={styles.customButtonText}>+ Custom Exercise</Text>
      </Pressable>

      <Modal
        visible={selectedExercise !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedExercise(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView contentContainerStyle={styles.modalCardContent}>
              <View style={styles.modalHead}>
                <Text style={styles.modalTitle}>{selectedExercise?.name}</Text>
                <Pressable onPress={() => setSelectedExercise(null)}>
                  <Text style={styles.modalClose}>Close</Text>
                </Pressable>
              </View>

              <Text style={styles.detailLabel}>Primary Muscle Group</Text>
              <Text style={styles.detailValue}>
                {selectedExercise?.primaryMuscleGroup}
              </Text>

              <Text style={styles.detailLabel}>Secondary Muscle Groups</Text>
              <Text style={styles.detailValue}>
                {selectedExercise &&
                selectedExercise.secondaryMuscleGroups.length > 0
                  ? selectedExercise.secondaryMuscleGroups.join(', ')
                  : 'None (Isolation)'}
              </Text>

              <Text style={styles.detailLabel}>Equipment Type</Text>
              <Text style={styles.detailValue}>
                {selectedExercise?.equipmentType}
              </Text>

              <Text style={styles.detailLabel}>Minimum Load Increment</Text>
              <Text style={styles.detailValue}>
                {selectedExercise?.minLoadIncrement} lbs
              </Text>

              <Text style={styles.detailLabel}>Volume Landmarks</Text>
              <Text style={styles.detailValue}>
                {selectedExercise &&
                  (() => {
                    const landmarks =
                      DEFAULT_VOLUME_LANDMARKS[
                        selectedExercise.primaryMuscleGroup
                      ];
                    return `MV: ${landmarks.mv} • MEV: ${landmarks.mev} • MAV: ${landmarks.mav} • MRV: ${landmarks.mrv}`;
                  })()}
              </Text>

              <Text style={styles.detailLabel}>Historical Performance</Text>
              <Text style={styles.detailValue}>
                No prior logged working sets yet.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isCustomModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsCustomModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView contentContainerStyle={styles.modalCardContent}>
              <Text style={styles.modalTitle}>Create Custom Exercise</Text>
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
              />

              <Text style={styles.detailLabel}>Primary Muscle Group</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillRow}
              >
                {MUSCLE_GROUPS.map((muscle) => (
                  <Pressable
                    key={muscle}
                    style={[
                      styles.pill,
                      customPrimaryMuscle === muscle && styles.pillActive,
                    ]}
                    onPress={() => setCustomPrimaryMuscle(muscle)}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        customPrimaryMuscle === muscle && styles.pillTextActive,
                      ]}
                    >
                      {muscle}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.detailLabel}>
                Secondary Muscle Groups (Optional)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillRow}
              >
                {MUSCLE_GROUPS.filter((m) => m !== customPrimaryMuscle).map(
                  (muscle) => (
                    <Pressable
                      key={muscle}
                      style={[
                        styles.pill,
                        customSecondaryMuscles.includes(muscle) &&
                          styles.pillActive,
                      ]}
                      onPress={() => handleToggleSecondaryMuscle(muscle)}
                    >
                      <Text
                        style={[
                          styles.pillText,
                          customSecondaryMuscles.includes(muscle) &&
                            styles.pillTextActive,
                        ]}
                      >
                        {muscle}
                      </Text>
                    </Pressable>
                  )
                )}
              </ScrollView>

              <Text style={styles.detailLabel}>Equipment Type</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillRow}
              >
                {EQUIPMENT_TYPES.map((equipment) => (
                  <Pressable
                    key={equipment}
                    style={[
                      styles.pill,
                      customEquipmentType === equipment && styles.pillActive,
                    ]}
                    onPress={() => setCustomEquipmentType(equipment)}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        customEquipmentType === equipment &&
                          styles.pillTextActive,
                      ]}
                    >
                      {equipment}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Text style={styles.detailLabel}>Minimum Load Increment</Text>
              <TextInput
                style={styles.formInput}
                keyboardType="numeric"
                value={customMinLoadIncrement}
                onChangeText={setCustomMinLoadIncrement}
              />

              <View style={styles.modalActions}>
                <Pressable
                  style={styles.saveButton}
                  onPress={() => void handleCreateCustomExercise()}
                >
                  <Text style={styles.saveButtonText}>
                    Save Custom Exercise
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.cancelButton}
                  onPress={() => setIsCustomModalOpen(false)}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  headerBand: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#202620',
  },
  headerBandContent: {
    alignItems: 'baseline',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  headerTitle: {
    color: PALETTE.text,
    fontSize: 22,
    fontWeight: '700',
  },
  headerSub: {
    color: PALETTE.muted,
    fontSize: 13,
  },
  controls: {
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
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
  pillRow: {
    alignItems: 'center',
    paddingVertical: 2,
    gap: 6,
  },
  pill: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillActive: {
    backgroundColor: PALETTE.lime,
    borderColor: PALETTE.lime,
  },
  pillAvailable: {
    backgroundColor: PALETTE.btnFill,
    borderColor: PALETTE.btnFill,
  },
  pillText: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  pillTextActive: {
    color: PALETTE.limeInk,
  },
  profileCard: {
    flexGrow: 0,
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 10,
    padding: 12,
    gap: 10,
  },
  profileCardHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  profileCardTitle: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkboxBox: {
    color: PALETTE.lime,
    fontSize: 16,
  },
  checkboxLabel: {
    color: PALETTE.muted,
    fontSize: 13,
  },
  catalogList: {
    flex: 1,
  },
  catalogListContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    paddingBottom: 88,
  },
  exerciseBox: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  exerciseBoxHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exerciseName: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  customTag: {
    color: PALETTE.limeInk,
    backgroundColor: PALETTE.lime,
    borderRadius: 6,
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  exerciseMeta: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  exerciseMetaDim: {
    color: PALETTE.dim,
    fontSize: 12,
  },
  emptyText: {
    color: PALETTE.dim,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
  customButton: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: PALETTE.btnFill,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    elevation: 4,
  },
  customButtonText: {
    color: PALETTE.btnInk,
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 5, 4, 0.79)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: PALETTE.modalBg,
    borderColor: PALETTE.modalLine,
    borderWidth: 1,
    borderRadius: 14,
    maxHeight: '80%',
  },
  modalCardContent: {
    padding: 16,
    gap: 8,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalTitle: {
    color: PALETTE.text,
    fontSize: 18,
    fontWeight: '700',
    flexShrink: 1,
  },
  modalClose: {
    color: PALETTE.lime,
    fontSize: 13,
    fontWeight: '600',
  },
  detailLabel: {
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 6,
  },
  detailValue: {
    color: PALETTE.text,
    fontSize: 14,
  },
  formError: {
    color: '#c59b80',
    fontSize: 13,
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
  modalActions: {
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
