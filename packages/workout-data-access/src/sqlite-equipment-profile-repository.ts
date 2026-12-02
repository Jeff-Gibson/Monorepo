import {
  createDefaultEquipmentProfile,
  DEFAULT_EQUIPMENT_PROFILE_ID,
  EquipmentProfile,
  EquipmentType,
  toggleEquipmentTypeInProfile,
} from '@monorepo/workout-domain';
import { EquipmentProfileRepository } from './contracts';
import { WorkoutDatabase } from './sqlite-database';

interface EquipmentProfileRow {
  id: string;
  available_equipment_types_json: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

function mapRowToEquipmentProfile(row: EquipmentProfileRow): EquipmentProfile {
  return {
    id: row.id,
    availableEquipmentTypes: JSON.parse(
      row.available_equipment_types_json
    ) as EquipmentType[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? null,
  };
}

export class SqliteEquipmentProfileRepository
  implements EquipmentProfileRepository
{
  constructor(private readonly db: WorkoutDatabase) {}

  async getActiveProfile(): Promise<EquipmentProfile> {
    const row = this.db.sqlite
      .prepare(
        'SELECT * FROM equipment_profiles WHERE id = ? AND deleted_at IS NULL'
      )
      .get(DEFAULT_EQUIPMENT_PROFILE_ID) as unknown as
      | EquipmentProfileRow
      | undefined;

    if (row) {
      return mapRowToEquipmentProfile(row);
    }

    const fallback = createDefaultEquipmentProfile({
      id: DEFAULT_EQUIPMENT_PROFILE_ID,
    });
    return this.saveProfile(fallback);
  }

  async saveProfile(profile: EquipmentProfile): Promise<EquipmentProfile> {
    this.db.sqlite
      .prepare(
        `
      INSERT INTO equipment_profiles (
        id,
        available_equipment_types_json,
        created_at,
        updated_at,
        deleted_at
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        available_equipment_types_json = excluded.available_equipment_types_json,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `
      )
      .run(
        profile.id,
        JSON.stringify(profile.availableEquipmentTypes),
        profile.createdAt,
        profile.updatedAt,
        profile.deletedAt
      );
    return profile;
  }

  async toggleEquipmentType(
    equipmentType: EquipmentType,
    now?: string
  ): Promise<EquipmentProfile> {
    const current = await this.getActiveProfile();
    const updated = toggleEquipmentTypeInProfile(current, equipmentType, now);
    return this.saveProfile(updated);
  }
}
