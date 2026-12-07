import type { Mesocycle } from '@monorepo/workout-domain';

/**
 * The Today screen's stand-in decision (JEF-33): what Today shows when
 * there is no Workout to train. `null` means a Workout is ready and the
 * active workout logger renders.
 *
 * The screen owns Workout selection (getTodayWorkoutContext over
 * mesocycleRepository.findActive); this module owns only the empty-state
 * choice, so the kinds stay independent of how Workouts are picked.
 */
export type TodayEmptyState =
  /** Fresh install: no Mesocycle exists on-device yet. */
  | { readonly kind: 'noMesocycles' }
  /** Mesocycles exist but none is Active. */
  | { readonly kind: 'noActiveMesocycle' }
  /** The Active Mesocycle has no Workout left to train. */
  | { readonly kind: 'allWorkoutsCompleted'; readonly mesocycle: Mesocycle };

export interface TodayEmptyStateInput {
  /** mesocycleRepository.findActive() — the Active Mesocycle, if any. */
  readonly activeMesocycle: Mesocycle | null;
  /** How many Mesocycles exist on-device at all (findAll().length). */
  readonly totalMesocycles: number;
  /** Whether getTodayWorkoutContext found a Workout to train. */
  readonly hasTodayWorkout: boolean;
}

export function getTodayEmptyState(
  input: TodayEmptyStateInput
): TodayEmptyState | null {
  if (input.activeMesocycle !== null) {
    return input.hasTodayWorkout
      ? null
      : { kind: 'allWorkoutsCompleted', mesocycle: input.activeMesocycle };
  }

  return input.totalMesocycles === 0
    ? { kind: 'noMesocycles' }
    : { kind: 'noActiveMesocycle' };
}
