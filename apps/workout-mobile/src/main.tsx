import React from 'react';
import { createRoot } from 'react-dom/client';
import { WorkoutAppShell } from './App';
import {
  EquipmentProfileRepository,
  ExerciseRepository,
  MesocycleRepository,
} from '@monorepo/workout-data-access';

async function rpc<T>(
  repository: string,
  method: string,
  args: unknown[] = []
): Promise<T> {
  const response = await fetch('/api/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repository, method, args }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(
      (errorBody as { error?: string }).error ?? `RPC error: ${response.status}`
    );
  }

  const payload = (await response.json()) as { result: T };
  return payload.result;
}

const exerciseRepository: ExerciseRepository = {
  listAll: (options) => rpc('exercise', 'listAll', [options]),
  query: (criteria) => rpc('exercise', 'query', [criteria]),
  getById: (id) => rpc('exercise', 'getById', [id]),
  createCustom: (input) => rpc('exercise', 'createCustom', [input]),
  softDelete: (id, deletedAt) => rpc('exercise', 'softDelete', [id, deletedAt]),
};

const equipmentProfileRepository: EquipmentProfileRepository = {
  getActiveProfile: () => rpc('equipmentProfile', 'getActiveProfile', []),
  saveProfile: (profile) => rpc('equipmentProfile', 'saveProfile', [profile]),
  toggleEquipmentType: (equipmentType, now) =>
    rpc('equipmentProfile', 'toggleEquipmentType', [equipmentType, now]),
};

const mesocycleRepository: MesocycleRepository = {
  save: (mesocycle) => rpc('mesocycle', 'save', [mesocycle]),
  create: (mesocycle) => rpc('mesocycle', 'create', [mesocycle]),
  findById: (id, options) => rpc('mesocycle', 'findById', [id, options]),
  findAll: (options) => rpc('mesocycle', 'findAll', [options]),
  findActive: () => rpc('mesocycle', 'findActive', []),
  softDelete: (id, deletedAt) =>
    rpc('mesocycle', 'softDelete', [id, deletedAt]),
  startWorkout: (mesocycleId, workoutId, now) =>
    rpc('mesocycle', 'startWorkout', [mesocycleId, workoutId, now]),
  saveSetRow: (mesocycleId, setRowId, patch, now) =>
    rpc('mesocycle', 'saveSetRow', [mesocycleId, setRowId, patch, now]),
  addSetRow: (mesocycleId, exerciseSlotId, now) =>
    rpc('mesocycle', 'addSetRow', [mesocycleId, exerciseSlotId, now]),
  removeSetRow: (mesocycleId, exerciseSlotId, setRowId, now) =>
    rpc('mesocycle', 'removeSetRow', [
      mesocycleId,
      exerciseSlotId,
      setRowId,
      now,
    ]),
  swapExerciseSlot: (mesocycleId, input) =>
    rpc('mesocycle', 'swapExerciseSlot', [mesocycleId, input]),
  savePreExerciseSoreness: (mesocycleId, input) =>
    rpc('mesocycle', 'savePreExerciseSoreness', [mesocycleId, input]),
  applySorenessCoachingReduction: (mesocycleId, input) =>
    rpc('mesocycle', 'applySorenessCoachingReduction', [mesocycleId, input]),
  savePostExerciseBiofeedback: (mesocycleId, input) =>
    rpc('mesocycle', 'savePostExerciseBiofeedback', [mesocycleId, input]),
  completeWorkout: (mesocycleId, workoutId, now) =>
    rpc('mesocycle', 'completeWorkout', [mesocycleId, workoutId, now]),
  rolloverMesocycle: (sourceMesocycleId, options) =>
    rpc('mesocycle', 'rolloverMesocycle', [sourceMesocycleId, options]),
  cloneMesocycle: (sourceMesocycleId, options) =>
    rpc('mesocycle', 'cloneMesocycle', [sourceMesocycleId, options]),
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <div className="device-stage">
        <div className="device-frame">
          <WorkoutAppShell
            exerciseRepository={exerciseRepository}
            equipmentProfileRepository={equipmentProfileRepository}
            mesocycleRepository={mesocycleRepository}
            initialTab="Today"
          />
        </div>
      </div>
    </React.StrictMode>
  );
}
