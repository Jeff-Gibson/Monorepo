import {
  ApplySorenessSetReductionInput,
  CreateCustomExerciseInput,
  EquipmentProfile,
  EquipmentType,
  Exercise,
  ExerciseFilterCriteria,
  LogPreExerciseSorenessInput,
  Mesocycle,
  RolloverMesocycleOptions,
  SetRowPatch,
  SubmitPostExerciseBiofeedbackInput,
  SwapExerciseInSlotInput,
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

export interface MesocycleRepository {
  save(mesocycle: Mesocycle): Promise<Mesocycle>;
  create(mesocycle: Mesocycle): Promise<Mesocycle>;
  findById(
    id: string,
    options?: { readonly includeDeleted?: boolean }
  ): Promise<Mesocycle | null>;
  findAll(options?: {
    readonly includeDeleted?: boolean;
  }): Promise<Mesocycle[]>;
  findActive(): Promise<Mesocycle | null>;
  softDelete(id: string, deletedAt?: string): Promise<Mesocycle | null>;
  startWorkout(
    mesocycleId: string,
    workoutId: string,
    now?: string
  ): Promise<Mesocycle>;
  saveSetRow(
    mesocycleId: string,
    setRowId: string,
    patch: SetRowPatch,
    now?: string
  ): Promise<Mesocycle>;
  addSetRow(
    mesocycleId: string,
    exerciseSlotId: string,
    now?: string
  ): Promise<Mesocycle>;
  removeSetRow(
    mesocycleId: string,
    exerciseSlotId: string,
    setRowId: string,
    now?: string
  ): Promise<Mesocycle>;
  swapExerciseSlot(
    mesocycleId: string,
    input: SwapExerciseInSlotInput
  ): Promise<Mesocycle>;
  savePreExerciseSoreness(
    mesocycleId: string,
    input: LogPreExerciseSorenessInput
  ): Promise<Mesocycle>;
  applySorenessCoachingReduction(
    mesocycleId: string,
    input: ApplySorenessSetReductionInput
  ): Promise<Mesocycle>;
  savePostExerciseBiofeedback(
    mesocycleId: string,
    input: SubmitPostExerciseBiofeedbackInput
  ): Promise<Mesocycle>;
  completeWorkout(
    mesocycleId: string,
    workoutId: string,
    now?: string
  ): Promise<Mesocycle>;
  rolloverMesocycle(
    sourceMesocycleId: string,
    options?: RolloverMesocycleOptions
  ): Promise<Mesocycle>;
  cloneMesocycle(
    sourceMesocycleId: string,
    options?: RolloverMesocycleOptions
  ): Promise<Mesocycle>;
}
