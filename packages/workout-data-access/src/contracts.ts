import {
  CreateCustomExerciseInput,
  EquipmentProfile,
  EquipmentType,
  Exercise,
  ExerciseFilterCriteria,
} from '@monorepo/workout-domain';

export interface ExerciseRepository {
  listAll(options?: { readonly includeDeleted?: boolean }): Promise<Exercise[]>;
  query(criteria?: ExerciseFilterCriteria): Promise<Exercise[]>;
  getById(id: string): Promise<Exercise | null>;
  createCustom(input: CreateCustomExerciseInput): Promise<Exercise>;
  softDelete(id: string, deletedAt?: string): Promise<Exercise | null>;
}

export interface EquipmentProfileRepository {
  getActiveProfile(): Promise<EquipmentProfile>;
  saveProfile(profile: EquipmentProfile): Promise<EquipmentProfile>;
  toggleEquipmentType(
    equipmentType: EquipmentType,
    now?: string
  ): Promise<EquipmentProfile>;
}

// Placeholder interface seam for Slice 2 (MesocycleRepository per ADR-0001)
export interface MesocycleRepository {
  readonly _slice2Seam?: true;
}
