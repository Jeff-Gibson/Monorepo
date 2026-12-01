import {
  addSetRowToSlot,
  applySorenessSetReduction,
  ApplySorenessSetReductionInput,
  EquipmentType,
  Exercise,
  ExerciseBiofeedback,
  ExerciseSlot,
  finishWorkout,
  LoadUnit,
  logPreExerciseSoreness,
  LogPreExerciseSorenessInput,
  Mesocycle,
  MesocycleStartMethod,
  MesocycleStatus,
  Microcycle,
  MuscleGroup,
  MusclePriority,
  PrebuiltTemplateId,
  PrimaryMuscleGroup,
  removeSetRowFromSlot,
  rolloverMesocycle,
  RolloverMesocycleOptions,
  SecondaryMuscleGroup,
  SetRow,
  SetRowPatch,
  SorenessRating,
  startWorkout,
  submitPostExerciseBiofeedback,
  SubmitPostExerciseBiofeedbackInput,
  swapExerciseInSlot,
  SwapExerciseInSlotInput,
  updateSetRow,
  Workout,
  WorkoutStatus,
} from '@monorepo/workout-domain';
import { MesocycleRepository } from './contracts';
import { WorkoutDatabase } from './sqlite-database';

interface MesocycleRow {
  id: string;
  name: string;
  workouts_per_week: number;
  microcycle_count: number;
  load_unit: string;
  start_method: string;
  template_id: string | null;
  source_mesocycle_id: string | null;
  muscle_priorities_json: string;
  status: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface MicrocycleRow {
  id: string;
  mesocycle_id: string;
  week_number: number;
  target_rir: number;
  is_deload: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface WorkoutRow {
  id: string;
  microcycle_id: string;
  day_number: number;
  label: string;
  status: string;
  soreness_ratings_json: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ExerciseSlotRow {
  id: string;
  workout_id: string;
  order_index: number;
  muscle_group: string;
  exercise_id: string;
  biofeedback_json: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface SetRowRecord {
  id: string;
  exercise_slot_id: string;
  set_number: number;
  target_rir: number;
  target_load: number | null;
  target_reps: number | null;
  logged_load: number | null;
  logged_reps: number | null;
  completed: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export class SqliteMesocycleRepository implements MesocycleRepository {
  constructor(private readonly db: WorkoutDatabase) {}

  async create(mesocycle: Mesocycle): Promise<Mesocycle> {
    return this.save(mesocycle);
  }

  async save(mesocycle: Mesocycle): Promise<Mesocycle> {
    const sqlite = this.db.sqlite;

    const upsertMesoStmt = sqlite.prepare(`
      INSERT INTO mesocycles (
        id,
        name,
        workouts_per_week,
        microcycle_count,
        load_unit,
        start_method,
        template_id,
        source_mesocycle_id,
        muscle_priorities_json,
        status,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        workouts_per_week = excluded.workouts_per_week,
        microcycle_count = excluded.microcycle_count,
        load_unit = excluded.load_unit,
        start_method = excluded.start_method,
        template_id = excluded.template_id,
        source_mesocycle_id = excluded.source_mesocycle_id,
        muscle_priorities_json = excluded.muscle_priorities_json,
        status = excluded.status,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);

    const upsertMicroStmt = sqlite.prepare(`
      INSERT INTO microcycles (
        id,
        mesocycle_id,
        week_number,
        target_rir,
        is_deload,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        mesocycle_id = excluded.mesocycle_id,
        week_number = excluded.week_number,
        target_rir = excluded.target_rir,
        is_deload = excluded.is_deload,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);

    const upsertWorkoutStmt = sqlite.prepare(`
      INSERT INTO workouts (
        id,
        microcycle_id,
        day_number,
        label,
        status,
        soreness_ratings_json,
        completed_at,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        microcycle_id = excluded.microcycle_id,
        day_number = excluded.day_number,
        label = excluded.label,
        status = excluded.status,
        soreness_ratings_json = excluded.soreness_ratings_json,
        completed_at = excluded.completed_at,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);

    const upsertSlotStmt = sqlite.prepare(`
      INSERT INTO exercise_slots (
        id,
        workout_id,
        order_index,
        muscle_group,
        exercise_id,
        biofeedback_json,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        workout_id = excluded.workout_id,
        order_index = excluded.order_index,
        muscle_group = excluded.muscle_group,
        exercise_id = excluded.exercise_id,
        biofeedback_json = excluded.biofeedback_json,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);

    const upsertSetRowStmt = sqlite.prepare(`
      INSERT INTO set_rows (
        id,
        exercise_slot_id,
        set_number,
        target_rir,
        target_load,
        target_reps,
        logged_load,
        logged_reps,
        completed,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        exercise_slot_id = excluded.exercise_slot_id,
        set_number = excluded.set_number,
        target_rir = excluded.target_rir,
        target_load = excluded.target_load,
        target_reps = excluded.target_reps,
        logged_load = excluded.logged_load,
        logged_reps = excluded.logged_reps,
        completed = excluded.completed,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);

    sqlite.exec('BEGIN TRANSACTION');
    try {
      upsertMesoStmt.run(
        mesocycle.id,
        mesocycle.name,
        mesocycle.workoutsPerWeek,
        mesocycle.microcycleCount,
        mesocycle.loadUnit,
        mesocycle.startMethod,
        mesocycle.templateId ?? null,
        mesocycle.sourceMesocycleId ?? null,
        JSON.stringify(mesocycle.musclePriorities),
        mesocycle.status,
        mesocycle.createdAt,
        mesocycle.updatedAt,
        mesocycle.deletedAt
      );

      for (const microcycle of mesocycle.microcycles) {
        upsertMicroStmt.run(
          microcycle.id,
          mesocycle.id,
          microcycle.weekNumber,
          microcycle.targetRir,
          microcycle.isDeload ? 1 : 0,
          microcycle.createdAt,
          microcycle.updatedAt,
          microcycle.deletedAt
        );

        for (const workout of microcycle.workouts) {
          upsertWorkoutStmt.run(
            workout.id,
            microcycle.id,
            workout.dayNumber,
            workout.label,
            workout.status,
            JSON.stringify(workout.sorenessRatings ?? {}),
            workout.completedAt,
            workout.createdAt,
            workout.updatedAt,
            workout.deletedAt
          );

          for (const slot of workout.exerciseSlots) {
            upsertSlotStmt.run(
              slot.id,
              workout.id,
              slot.orderIndex,
              slot.muscleGroup,
              slot.exerciseId,
              slot.biofeedback ? JSON.stringify(slot.biofeedback) : null,
              slot.createdAt,
              slot.updatedAt,
              slot.deletedAt
            );

            for (const setRow of slot.setRows) {
              upsertSetRowStmt.run(
                setRow.id,
                slot.id,
                setRow.setNumber,
                setRow.prescription.targetRir,
                setRow.prescription.targetLoad,
                setRow.prescription.targetReps,
                setRow.loggedLoad,
                setRow.loggedReps,
                setRow.completed ? 1 : 0,
                setRow.createdAt,
                setRow.updatedAt,
                setRow.deletedAt
              );
            }
          }
        }
      }

      sqlite.exec('COMMIT');
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }

    const hydrated = await this.findById(mesocycle.id, {
      includeDeleted: false,
    });
    return hydrated ?? mesocycle;
  }

  async findById(
    id: string,
    options?: { readonly includeDeleted?: boolean }
  ): Promise<Mesocycle | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM mesocycles WHERE id = ?')
      .get(id) as MesocycleRow | undefined;

    if (!row) {
      return null;
    }

    if (!options?.includeDeleted && row.deleted_at !== null) {
      return null;
    }

    return this.hydrateMesocycle(row, options?.includeDeleted ?? false);
  }

  async findAll(options?: {
    readonly includeDeleted?: boolean;
  }): Promise<Mesocycle[]> {
    const sql = options?.includeDeleted
      ? 'SELECT * FROM mesocycles ORDER BY created_at DESC'
      : 'SELECT * FROM mesocycles WHERE deleted_at IS NULL ORDER BY created_at DESC';

    const rows = this.db.sqlite.prepare(sql).all() as unknown as MesocycleRow[];
    return rows.map((row) =>
      this.hydrateMesocycle(row, options?.includeDeleted ?? false)
    );
  }

  async findActive(): Promise<Mesocycle | null> {
    const row = this.db.sqlite
      .prepare(
        "SELECT * FROM mesocycles WHERE deleted_at IS NULL AND status = 'Active' ORDER BY created_at DESC LIMIT 1"
      )
      .get() as MesocycleRow | undefined;

    if (!row) {
      return null;
    }

    return this.hydrateMesocycle(row, false);
  }

  async softDelete(
    id: string,
    deletedAt?: string
  ): Promise<Mesocycle | null> {
    const existing = await this.findById(id, { includeDeleted: true });
    if (!existing) {
      return null;
    }

    const timestamp = deletedAt ?? new Date().toISOString();
    this.db.sqlite
      .prepare(
        'UPDATE mesocycles SET deleted_at = ?, updated_at = ? WHERE id = ?'
      )
      .run(timestamp, timestamp, id);

    return this.findById(id, { includeDeleted: true });
  }

  async startWorkout(
    mesocycleId: string,
    workoutId: string,
    now?: string
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = startWorkout(existing, workoutId, now);
    return this.save(updated);
  }

  async saveSetRow(
    mesocycleId: string,
    setRowId: string,
    patch: SetRowPatch,
    now?: string
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = updateSetRow(existing, setRowId, patch, now);
    return this.save(updated);
  }

  async addSetRow(
    mesocycleId: string,
    exerciseSlotId: string,
    now?: string
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = addSetRowToSlot(existing, exerciseSlotId, now);
    return this.save(updated);
  }

  async removeSetRow(
    mesocycleId: string,
    exerciseSlotId: string,
    setRowId: string,
    now?: string
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = removeSetRowFromSlot(
      existing,
      exerciseSlotId,
      setRowId,
      now
    );
    return this.save(updated);
  }

  async swapExerciseSlot(
    mesocycleId: string,
    input: SwapExerciseInSlotInput
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = swapExerciseInSlot(existing, input);
    return this.save(updated);
  }

  async savePreExerciseSoreness(
    mesocycleId: string,
    input: LogPreExerciseSorenessInput
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = logPreExerciseSoreness(existing, input);
    return this.save(updated);
  }

  async applySorenessCoachingReduction(
    mesocycleId: string,
    input: ApplySorenessSetReductionInput
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const exercises = input.exercises ?? this.loadExercisesCatalog();
    const updated = applySorenessSetReduction(existing, {
      ...input,
      exercises,
    });
    return this.save(updated);
  }

  async savePostExerciseBiofeedback(
    mesocycleId: string,
    input: SubmitPostExerciseBiofeedbackInput
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const exercises = input.exercises ?? this.loadExercisesCatalog();
    const updated = submitPostExerciseBiofeedback(existing, {
      ...input,
      exercises,
    });
    return this.save(updated);
  }

  private loadExercisesCatalog(): Exercise[] {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM exercises WHERE deleted_at IS NULL')
      .all() as unknown as {
      id: string;
      name: string;
      primary_muscle_group: string;
      secondary_muscle_groups_json: string;
      equipment_type: string;
      min_load_increment: number;
      is_custom: number;
      created_at: string;
      updated_at: string;
      deleted_at: string | null;
    }[];

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      primaryMuscleGroup: row.primary_muscle_group as PrimaryMuscleGroup,
      secondaryMuscleGroups: JSON.parse(
        row.secondary_muscle_groups_json
      ) as SecondaryMuscleGroup[],
      equipmentType: row.equipment_type as EquipmentType,
      minLoadIncrement: Number(row.min_load_increment),
      isCustom: Boolean(row.is_custom),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at ?? null,
    }));
  }

  async completeWorkout(
    mesocycleId: string,
    workoutId: string,
    now?: string
  ): Promise<Mesocycle> {
    const existing = await this.requireMesocycle(mesocycleId);
    const updated = finishWorkout(existing, workoutId, now);
    return this.save(updated);
  }

  async rolloverMesocycle(
    sourceMesocycleId: string,
    options?: RolloverMesocycleOptions
  ): Promise<Mesocycle> {
    const sourceMesocycle = await this.requireMesocycle(sourceMesocycleId);
    const allMesocycles = await this.findAll();
    const priorMesocycles =
      options?.priorMesocycles ??
      allMesocycles.filter((m) => m.id !== sourceMesocycleId);
    const exercises = options?.exercises ?? this.loadExercisesCatalog();

    const result = rolloverMesocycle(sourceMesocycle, {
      ...options,
      priorMesocycles,
      exercises,
    });

    await this.save(result.completedSourceMesocycle);
    return this.save(result.nextMesocycle);
  }

  async cloneMesocycle(
    sourceMesocycleId: string,
    options?: RolloverMesocycleOptions
  ): Promise<Mesocycle> {
    return this.rolloverMesocycle(sourceMesocycleId, options);
  }

  private async requireMesocycle(mesocycleId: string): Promise<Mesocycle> {
    const existing = await this.findById(mesocycleId, {
      includeDeleted: true,
    });
    if (!existing) {
      throw new Error(`Mesocycle not found: ${mesocycleId}`);
    }
    return existing;
  }

  private hydrateMesocycle(
    row: MesocycleRow,
    includeDeleted: boolean
  ): Mesocycle {
    const microSql = includeDeleted
      ? 'SELECT * FROM microcycles WHERE mesocycle_id = ? ORDER BY week_number ASC'
      : 'SELECT * FROM microcycles WHERE mesocycle_id = ? AND deleted_at IS NULL ORDER BY week_number ASC';

    const microRows = this.db.sqlite
      .prepare(microSql)
      .all(row.id) as unknown as MicrocycleRow[];

    const microcycles: Microcycle[] = microRows.map((microRow) => {
      const workoutSql = includeDeleted
        ? 'SELECT * FROM workouts WHERE microcycle_id = ? ORDER BY day_number ASC'
        : 'SELECT * FROM workouts WHERE microcycle_id = ? AND deleted_at IS NULL ORDER BY day_number ASC';

      const workoutRows = this.db.sqlite
        .prepare(workoutSql)
        .all(microRow.id) as unknown as WorkoutRow[];

      const workouts: Workout[] = workoutRows.map((workoutRow) => {
        const slotSql = includeDeleted
          ? 'SELECT * FROM exercise_slots WHERE workout_id = ? ORDER BY order_index ASC'
          : 'SELECT * FROM exercise_slots WHERE workout_id = ? AND deleted_at IS NULL ORDER BY order_index ASC';

        const slotRows = this.db.sqlite
          .prepare(slotSql)
          .all(workoutRow.id) as unknown as ExerciseSlotRow[];

        const exerciseSlots: ExerciseSlot[] = slotRows.map((slotRow) => {
          const setRowSql = includeDeleted
            ? 'SELECT * FROM set_rows WHERE exercise_slot_id = ? ORDER BY set_number ASC'
            : 'SELECT * FROM set_rows WHERE exercise_slot_id = ? AND deleted_at IS NULL ORDER BY set_number ASC';

          const setRecords = this.db.sqlite
            .prepare(setRowSql)
            .all(slotRow.id) as unknown as SetRowRecord[];

          const setRows: SetRow[] = setRecords.map((sr) => ({
            id: sr.id,
            exerciseSlotId: sr.exercise_slot_id,
            setNumber: Number(sr.set_number),
            prescription: {
              targetRir: Number(sr.target_rir),
              targetLoad:
                sr.target_load !== null ? Number(sr.target_load) : null,
              targetReps:
                sr.target_reps !== null ? Number(sr.target_reps) : null,
            },
            loggedLoad: sr.logged_load !== null ? Number(sr.logged_load) : null,
            loggedReps: sr.logged_reps !== null ? Number(sr.logged_reps) : null,
            completed: Boolean(sr.completed),
            createdAt: sr.created_at,
            updatedAt: sr.updated_at,
            deletedAt: sr.deleted_at,
          }));

          return {
            id: slotRow.id,
            workoutId: slotRow.workout_id,
            orderIndex: Number(slotRow.order_index),
            muscleGroup: slotRow.muscle_group as PrimaryMuscleGroup,
            exerciseId: slotRow.exercise_id,
            setRows,
            biofeedback: slotRow.biofeedback_json
              ? (JSON.parse(slotRow.biofeedback_json) as ExerciseBiofeedback)
              : null,
            createdAt: slotRow.created_at,
            updatedAt: slotRow.updated_at,
            deletedAt: slotRow.deleted_at,
          };
        });

        return {
          id: workoutRow.id,
          microcycleId: workoutRow.microcycle_id,
          dayNumber: Number(workoutRow.day_number),
          label: workoutRow.label,
          status: workoutRow.status as WorkoutStatus,
          exerciseSlots,
          sorenessRatings: JSON.parse(
            workoutRow.soreness_ratings_json || '{}'
          ) as Partial<Record<MuscleGroup, SorenessRating>>,
          completedAt: workoutRow.completed_at,
          createdAt: workoutRow.created_at,
          updatedAt: workoutRow.updated_at,
          deletedAt: workoutRow.deleted_at,
        };
      });

      return {
        id: microRow.id,
        mesocycleId: microRow.mesocycle_id,
        weekNumber: Number(microRow.week_number),
        targetRir: Number(microRow.target_rir),
        isDeload: Boolean(microRow.is_deload),
        workouts,
        createdAt: microRow.created_at,
        updatedAt: microRow.updated_at,
        deletedAt: microRow.deleted_at,
      };
    });

    return {
      id: row.id,
      name: row.name,
      workoutsPerWeek: Number(row.workouts_per_week),
      microcycleCount: Number(row.microcycle_count),
      loadUnit: row.load_unit as LoadUnit,
      startMethod: row.start_method as MesocycleStartMethod,
      templateId: (row.template_id as PrebuiltTemplateId | null) ?? null,
      sourceMesocycleId: row.source_mesocycle_id ?? null,
      musclePriorities: JSON.parse(row.muscle_priorities_json) as Record<
        MuscleGroup,
        MusclePriority
      >,
      status: row.status as MesocycleStatus,
      microcycles,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    };
  }
}
