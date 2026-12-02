import {
  createCustomExercise,
  CreateCustomExerciseInput,
  EquipmentType,
  Exercise,
  ExerciseFilterCriteria,
  filterExercises,
  PrimaryMuscleGroup,
  SecondaryMuscleGroup,
} from '@monorepo/workout-domain';
import { ExerciseRepository } from './contracts';
import { WorkoutDatabase } from './sqlite-database';

export interface ExerciseRow {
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
}

export function mapRowToExercise(row: ExerciseRow): Exercise {
  return {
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
  };
}

export function queryActiveExercises(db: WorkoutDatabase): Exercise[] {
  const rows = db.sqlite
    .prepare(
      'SELECT * FROM exercises WHERE deleted_at IS NULL ORDER BY rowid ASC'
    )
    .all() as unknown as ExerciseRow[];
  return rows.map(mapRowToExercise);
}

export class SqliteExerciseRepository implements ExerciseRepository {
  constructor(private readonly db: WorkoutDatabase) {}

  async listAll(options?: {
    readonly includeDeleted?: boolean;
  }): Promise<Exercise[]> {
    if (!options?.includeDeleted) {
      return queryActiveExercises(this.db);
    }
    const rows = this.db.sqlite
      .prepare('SELECT * FROM exercises ORDER BY rowid ASC')
      .all() as unknown as ExerciseRow[];
    return rows.map(mapRowToExercise);
  }

  async query(criteria: ExerciseFilterCriteria = {}): Promise<Exercise[]> {
    const all = await this.listAll({
      includeDeleted: criteria.includeDeleted,
    });
    return filterExercises(all, criteria);
  }

  async getById(id: string): Promise<Exercise | null> {
    const row = this.db.sqlite
      .prepare('SELECT * FROM exercises WHERE id = ? AND deleted_at IS NULL')
      .get(id) as unknown as ExerciseRow | undefined;
    return row ? mapRowToExercise(row) : null;
  }

  async createCustom(input: CreateCustomExerciseInput): Promise<Exercise> {
    const exercise = createCustomExercise(input);
    this.db.sqlite
      .prepare(
        `
      INSERT INTO exercises (
        id,
        name,
        primary_muscle_group,
        secondary_muscle_groups_json,
        equipment_type,
        min_load_increment,
        is_custom,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        exercise.id,
        exercise.name,
        exercise.primaryMuscleGroup,
        JSON.stringify(exercise.secondaryMuscleGroups),
        exercise.equipmentType,
        exercise.minLoadIncrement,
        exercise.isCustom ? 1 : 0,
        exercise.createdAt,
        exercise.updatedAt,
        exercise.deletedAt
      );
    return exercise;
  }

  async softDelete(id: string, deletedAt?: string): Promise<Exercise | null> {
    const existing = await this.getById(id);
    if (!existing) {
      return null;
    }
    const timestamp = deletedAt ?? new Date().toISOString();
    this.db.sqlite
      .prepare(
        'UPDATE exercises SET deleted_at = ?, updated_at = ? WHERE id = ?'
      )
      .run(timestamp, timestamp, id);
    return {
      ...existing,
      updatedAt: timestamp,
      deletedAt: timestamp,
    };
  }
}
