import { Exercise } from './catalog';
import {
  EQUIPMENT_TYPES,
  EquipmentType,
  MUSCLE_GROUPS,
  PrimaryMuscleGroup,
  SecondaryMuscleGroup,
} from './types';

export interface EquipmentProfile {
  readonly id: string;
  readonly availableEquipmentTypes: readonly EquipmentType[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export const DEFAULT_EQUIPMENT_PROFILE_ID =
  '00000000-0000-4000-8000-000000000000';

export function generateUuidV4(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createDefaultEquipmentProfile(options?: {
  readonly id?: string;
  readonly availableEquipmentTypes?: readonly EquipmentType[];
  readonly now?: string;
}): EquipmentProfile {
  const timestamp = options?.now ?? new Date().toISOString();
  const available = options?.availableEquipmentTypes ?? [...EQUIPMENT_TYPES];
  const ordered = EQUIPMENT_TYPES.filter((eq) => available.includes(eq));
  return {
    id: options?.id ?? DEFAULT_EQUIPMENT_PROFILE_ID,
    availableEquipmentTypes: ordered,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
}

export function toggleEquipmentTypeInProfile(
  profile: EquipmentProfile,
  equipmentType: EquipmentType,
  now?: string
): EquipmentProfile {
  const timestamp = now ?? new Date().toISOString();
  const isPresent = profile.availableEquipmentTypes.includes(equipmentType);
  const nextTypes = isPresent
    ? profile.availableEquipmentTypes.filter((eq) => eq !== equipmentType)
    : EQUIPMENT_TYPES.filter(
        (eq) =>
          profile.availableEquipmentTypes.includes(eq) || eq === equipmentType
      );
  return {
    ...profile,
    availableEquipmentTypes: nextTypes,
    updatedAt: timestamp,
  };
}

export interface ExerciseFilterCriteria {
  readonly searchQuery?: string;
  readonly primaryMuscleGroup?: PrimaryMuscleGroup | 'All';
  readonly equipmentType?: EquipmentType | 'All';
  readonly equipmentProfile?: EquipmentProfile;
  readonly includeDeleted?: boolean;
}

export function filterExercises(
  exercises: readonly Exercise[],
  criteria: ExerciseFilterCriteria = {}
): Exercise[] {
  const normalizedQuery = criteria.searchQuery?.trim().toLowerCase() ?? '';
  const allowedEquipmentSet = criteria.equipmentProfile
    ? new Set(criteria.equipmentProfile.availableEquipmentTypes)
    : null;

  return exercises.filter((exercise) => {
    if (!criteria.includeDeleted && exercise.deletedAt !== null) {
      return false;
    }

    if (
      criteria.primaryMuscleGroup &&
      criteria.primaryMuscleGroup !== 'All' &&
      exercise.primaryMuscleGroup !== criteria.primaryMuscleGroup
    ) {
      return false;
    }

    if (
      criteria.equipmentType &&
      criteria.equipmentType !== 'All' &&
      exercise.equipmentType !== criteria.equipmentType
    ) {
      return false;
    }

    if (
      allowedEquipmentSet &&
      !allowedEquipmentSet.has(exercise.equipmentType)
    ) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const matchesName = exercise.name.toLowerCase().includes(normalizedQuery);
      const matchesPrimary = exercise.primaryMuscleGroup
        .toLowerCase()
        .includes(normalizedQuery);
      const matchesEquipment = exercise.equipmentType
        .toLowerCase()
        .includes(normalizedQuery);
      if (!matchesName && !matchesPrimary && !matchesEquipment) {
        return false;
      }
    }

    return true;
  });
}

export interface CreateCustomExerciseInput {
  readonly id?: string;
  readonly name: string;
  readonly primaryMuscleGroup: PrimaryMuscleGroup;
  readonly secondaryMuscleGroups?: readonly SecondaryMuscleGroup[];
  readonly equipmentType: EquipmentType;
  readonly minLoadIncrement: number;
  readonly now?: string;
}

export function createCustomExercise(
  input: CreateCustomExerciseInput
): Exercise {
  const trimmedName = input.name.trim();
  if (trimmedName.length === 0) {
    throw new Error('Exercise name is required');
  }

  if (!MUSCLE_GROUPS.includes(input.primaryMuscleGroup)) {
    throw new Error(
      `Invalid Primary Muscle Group: ${input.primaryMuscleGroup}`
    );
  }

  if (!EQUIPMENT_TYPES.includes(input.equipmentType)) {
    throw new Error(`Invalid Equipment Type: ${input.equipmentType}`);
  }

  if (
    typeof input.minLoadIncrement !== 'number' ||
    Number.isNaN(input.minLoadIncrement) ||
    input.minLoadIncrement <= 0
  ) {
    throw new Error('minLoadIncrement must be greater than 0');
  }

  const dedupedSecondary: SecondaryMuscleGroup[] = [];
  for (const muscle of input.secondaryMuscleGroups ?? []) {
    if (!MUSCLE_GROUPS.includes(muscle)) {
      throw new Error(`Invalid Secondary Muscle Group: ${muscle}`);
    }
    if (
      muscle !== input.primaryMuscleGroup &&
      !dedupedSecondary.includes(muscle)
    ) {
      dedupedSecondary.push(muscle);
    }
  }

  const timestamp = input.now ?? new Date().toISOString();

  return {
    id: input.id ?? generateUuidV4(),
    name: trimmedName,
    primaryMuscleGroup: input.primaryMuscleGroup,
    secondaryMuscleGroups: dedupedSecondary,
    equipmentType: input.equipmentType,
    minLoadIncrement: input.minLoadIncrement,
    isCustom: true,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
  };
}
