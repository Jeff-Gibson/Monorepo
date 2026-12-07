import { describe, expect, it } from 'vitest';
import {
  createMaterializedMesocycle,
  getDefaultMusclePriorities,
  SEEDED_EXERCISES,
  type Mesocycle,
} from '@monorepo/workout-domain';
import { getTodayEmptyState } from './today-empty-state';

const activeMesocycle: Mesocycle = createMaterializedMesocycle({
  name: 'On-Device Upper / Lower Block #1',
  workoutsPerWeek: 4,
  microcycleCount: 5,
  loadUnit: 'lbs',
  startMethod: 'PrebuiltTemplate',
  templateId: 'UpperLower',
  musclePriorities: getDefaultMusclePriorities('Maintain', {
    Chest: 'Emphasize',
    Quads: 'Emphasize',
    'Side Delts': 'Emphasize',
    Back: 'Grow',
    Hamstrings: 'Grow',
  }),
  exercises: SEEDED_EXERCISES,
  now: '2026-12-07T00:00:00.000Z',
});

describe('getTodayEmptyState (the Today screen stand-in decision)', () => {
  it('returns null when the active Mesocycle still has a Workout to train — the active logger renders', () => {
    expect(
      getTodayEmptyState({
        activeMesocycle,
        totalMesocycles: 1,
        hasTodayWorkout: true,
      })
    ).toBeNull();
  });

  it('reports allWorkoutsCompleted when the active Mesocycle has nothing left to train', () => {
    expect(
      getTodayEmptyState({
        activeMesocycle,
        totalMesocycles: 1,
        hasTodayWorkout: false,
      })
    ).toEqual({ kind: 'allWorkoutsCompleted', mesocycle: activeMesocycle });
  });

  it('reports noMesocycles on a fresh install — nothing is built yet, so Today points at building one', () => {
    expect(
      getTodayEmptyState({
        activeMesocycle: null,
        totalMesocycles: 0,
        hasTodayWorkout: false,
      })
    ).toEqual({ kind: 'noMesocycles' });
  });

  it('reports noActiveMesocycle when Mesocycles exist but none is Active', () => {
    expect(
      getTodayEmptyState({
        activeMesocycle: null,
        totalMesocycles: 2,
        hasTodayWorkout: false,
      })
    ).toEqual({ kind: 'noActiveMesocycle' });
  });
});
