import {
  EquipmentType,
  PrimaryMuscleGroup,
  SecondaryMuscleGroup,
} from './types';

export interface Exercise {
  readonly id: string;
  readonly name: string;
  readonly primaryMuscleGroup: PrimaryMuscleGroup;
  readonly secondaryMuscleGroups: readonly SecondaryMuscleGroup[];
  readonly equipmentType: EquipmentType;
  readonly minLoadIncrement: number;
  readonly isCustom: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

const SEED_TIMESTAMP = '2026-01-01T00:00:00.000Z';

function makeSeedId(index: number): string {
  const hex = (index + 1).toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${hex}`;
}

interface RawSeedExercise {
  readonly name: string;
  readonly primaryMuscleGroup: PrimaryMuscleGroup;
  readonly secondaryMuscleGroups: readonly SecondaryMuscleGroup[];
  readonly equipmentType: EquipmentType;
  readonly minLoadIncrement: number;
}

const RAW_SEED_EXERCISES: readonly RawSeedExercise[] = [
  // Chest (8)
  {
    name: 'Incline Dumbbell Bench Press',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts', 'Triceps'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Barbell Bench Press',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts', 'Triceps'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Incline Barbell Bench Press',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts', 'Triceps'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Flat Dumbbell Bench Press',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts', 'Triceps'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Cable Chest Flye',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Machine Chest Press',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts', 'Triceps'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Pec Deck Machine Flye',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Chest Dip',
    primaryMuscleGroup: 'Chest',
    secondaryMuscleGroups: ['Front Delts', 'Triceps'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Back (8)
  {
    name: 'Neutral Grip Lat Pulldown',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Rear Delts'],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },
  {
    name: 'Wide Grip Lat Pulldown',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Rear Delts'],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },
  {
    name: 'Barbell Bent-Over Row',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Rear Delts', 'Traps'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Chest-Supported Machine Row',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Rear Delts', 'Traps'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Single-Arm Dumbbell Row',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Rear Delts'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Seated Cable Row',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Rear Delts', 'Traps'],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },
  {
    name: 'Pull-Up',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Biceps', 'Forearms'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Cable Straight-Arm Pulldown',
    primaryMuscleGroup: 'Back',
    secondaryMuscleGroups: ['Triceps'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },

  // Quads (8)
  {
    name: 'High Bar Back Squat',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Hack Squat',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Leg Press',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Machine',
    minLoadIncrement: 10,
  },
  {
    name: 'Seated Leg Extension',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Dumbbell Bulgarian Split Squat',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Barbell Front Squat',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: ['Glutes', 'Abs'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Sissy Squat',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: [],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Cable Belt Squat',
    primaryMuscleGroup: 'Quads',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },

  // Hamstrings (6)
  {
    name: 'Seated Leg Curl',
    primaryMuscleGroup: 'Hamstrings',
    secondaryMuscleGroups: ['Calves'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Lying Leg Curl',
    primaryMuscleGroup: 'Hamstrings',
    secondaryMuscleGroups: ['Calves'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Barbell Romanian Deadlift',
    primaryMuscleGroup: 'Hamstrings',
    secondaryMuscleGroups: ['Glutes', 'Back'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Dumbbell Romanian Deadlift',
    primaryMuscleGroup: 'Hamstrings',
    secondaryMuscleGroups: ['Glutes', 'Forearms'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Nordic Hamstring Curl',
    primaryMuscleGroup: 'Hamstrings',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Cable Pull-Through',
    primaryMuscleGroup: 'Hamstrings',
    secondaryMuscleGroups: ['Glutes'],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },

  // Glutes (6)
  {
    name: 'Barbell Hip Thrust',
    primaryMuscleGroup: 'Glutes',
    secondaryMuscleGroups: ['Hamstrings'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Machine Hip Thrust',
    primaryMuscleGroup: 'Glutes',
    secondaryMuscleGroups: ['Hamstrings'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Dumbbell Walking Lunge',
    primaryMuscleGroup: 'Glutes',
    secondaryMuscleGroups: ['Quads', 'Hamstrings'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Cable Glute Kickback',
    primaryMuscleGroup: 'Glutes',
    secondaryMuscleGroups: ['Hamstrings'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Seated Hip Abduction Machine',
    primaryMuscleGroup: 'Glutes',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Single-Leg Glute Bridge',
    primaryMuscleGroup: 'Glutes',
    secondaryMuscleGroups: ['Hamstrings'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Calves (7)
  {
    name: 'Standing Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Seated Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Leg Press Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 10,
  },
  {
    name: 'Single-Leg Dumbbell Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Bodyweight Standing Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Barbell Standing Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Cable Standing Calf Raise',
    primaryMuscleGroup: 'Calves',
    secondaryMuscleGroups: [],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },

  // Front Delts (6)
  {
    name: 'Seated Dumbbell Shoulder Press',
    primaryMuscleGroup: 'Front Delts',
    secondaryMuscleGroups: ['Side Delts', 'Triceps'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Standing Barbell Overhead Press',
    primaryMuscleGroup: 'Front Delts',
    secondaryMuscleGroups: ['Side Delts', 'Triceps'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Machine Shoulder Press',
    primaryMuscleGroup: 'Front Delts',
    secondaryMuscleGroups: ['Side Delts', 'Triceps'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Cable Front Raise',
    primaryMuscleGroup: 'Front Delts',
    secondaryMuscleGroups: [],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Dumbbell Front Raise',
    primaryMuscleGroup: 'Front Delts',
    secondaryMuscleGroups: [],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Pike Push-Up',
    primaryMuscleGroup: 'Front Delts',
    secondaryMuscleGroups: ['Triceps', 'Chest'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Side Delts (7)
  {
    name: 'Bayesian Cable Lateral Raise',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: ['Traps'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Cable Lateral Raise',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: ['Traps'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Dumbbell Lateral Raise',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: ['Traps'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Machine Lateral Raise',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: ['Traps'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Wide-Grip Barbell Upright Row',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: ['Traps', 'Biceps'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Chest-Supported Incline Dumbbell Lateral Raise',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: [],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Side Plank Hip Abduction / Bodyweight Lateral Raise',
    primaryMuscleGroup: 'Side Delts',
    secondaryMuscleGroups: ['Abs'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Rear Delts (6)
  {
    name: 'Reverse Pec Deck Flye',
    primaryMuscleGroup: 'Rear Delts',
    secondaryMuscleGroups: ['Traps', 'Back'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Cable Face Pull',
    primaryMuscleGroup: 'Rear Delts',
    secondaryMuscleGroups: ['Traps', 'Back'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Chest-Supported Dumbbell Rear Delt Flye',
    primaryMuscleGroup: 'Rear Delts',
    secondaryMuscleGroups: ['Traps'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Cross-Body Cable Rear Delt Flye',
    primaryMuscleGroup: 'Rear Delts',
    secondaryMuscleGroups: ['Traps'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Barbell Rear Delt Row',
    primaryMuscleGroup: 'Rear Delts',
    secondaryMuscleGroups: ['Back', 'Traps', 'Biceps'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Inverted Rear Delt Ring Row',
    primaryMuscleGroup: 'Rear Delts',
    secondaryMuscleGroups: ['Back', 'Biceps'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Biceps (6)
  {
    name: 'Incline Dumbbell Curl',
    primaryMuscleGroup: 'Biceps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'EZ-Bar Barbell Curl',
    primaryMuscleGroup: 'Biceps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Bayesian Cable Curl',
    primaryMuscleGroup: 'Biceps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Machine Preacher Curl',
    primaryMuscleGroup: 'Biceps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Dumbbell Hammer Curl',
    primaryMuscleGroup: 'Biceps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Underhand Chin-Up',
    primaryMuscleGroup: 'Biceps',
    secondaryMuscleGroups: ['Back', 'Forearms'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Triceps (6)
  {
    name: 'Cable Rope Triceps Pushdown',
    primaryMuscleGroup: 'Triceps',
    secondaryMuscleGroups: [],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Overhead Cable Triceps Extension',
    primaryMuscleGroup: 'Triceps',
    secondaryMuscleGroups: [],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'EZ-Bar Skullcrusher',
    primaryMuscleGroup: 'Triceps',
    secondaryMuscleGroups: [],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Seated Dumbbell Overhead Triceps Extension',
    primaryMuscleGroup: 'Triceps',
    secondaryMuscleGroups: [],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Machine Triceps Dip',
    primaryMuscleGroup: 'Triceps',
    secondaryMuscleGroups: ['Chest', 'Front Delts'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Diamond Push-Up',
    primaryMuscleGroup: 'Triceps',
    secondaryMuscleGroups: ['Chest', 'Front Delts'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Traps (5)
  {
    name: 'Barbell Shrug',
    primaryMuscleGroup: 'Traps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Dumbbell Shrug',
    primaryMuscleGroup: 'Traps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Cable Shrug',
    primaryMuscleGroup: 'Traps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },
  {
    name: 'Machine Kelso Shrug',
    primaryMuscleGroup: 'Traps',
    secondaryMuscleGroups: ['Back'],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Inverted Scapular Shrug',
    primaryMuscleGroup: 'Traps',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Forearms (5)
  {
    name: 'Barbell Wrist Curl',
    primaryMuscleGroup: 'Forearms',
    secondaryMuscleGroups: [],
    equipmentType: 'Barbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Dumbbell Reverse Wrist Curl',
    primaryMuscleGroup: 'Forearms',
    secondaryMuscleGroups: [],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Cable Reverse Curl',
    primaryMuscleGroup: 'Forearms',
    secondaryMuscleGroups: ['Biceps'],
    equipmentType: 'Cable',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Machine Gripper Squeeze',
    primaryMuscleGroup: 'Forearms',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Dead Hang',
    primaryMuscleGroup: 'Forearms',
    secondaryMuscleGroups: ['Back'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },

  // Abs (6)
  {
    name: 'Kneeling Cable Crunch',
    primaryMuscleGroup: 'Abs',
    secondaryMuscleGroups: [],
    equipmentType: 'Cable',
    minLoadIncrement: 5,
  },
  {
    name: 'Hanging Leg Raise',
    primaryMuscleGroup: 'Abs',
    secondaryMuscleGroups: ['Forearms'],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Machine Ab Crunch',
    primaryMuscleGroup: 'Abs',
    secondaryMuscleGroups: [],
    equipmentType: 'Machine',
    minLoadIncrement: 5,
  },
  {
    name: 'Weighted Decline Dumbbell Crunch',
    primaryMuscleGroup: 'Abs',
    secondaryMuscleGroups: [],
    equipmentType: 'Dumbbell',
    minLoadIncrement: 2.5,
  },
  {
    name: 'Barbell Rollout',
    primaryMuscleGroup: 'Abs',
    secondaryMuscleGroups: ['Front Delts'],
    equipmentType: 'Barbell',
    minLoadIncrement: 5,
  },
  {
    name: 'Ab Wheel / Bodyweight Plank Crunch',
    primaryMuscleGroup: 'Abs',
    secondaryMuscleGroups: [],
    equipmentType: 'Bodyweight',
    minLoadIncrement: 2.5,
  },
];

export const SEEDED_EXERCISES: readonly Exercise[] = RAW_SEED_EXERCISES.map(
  (raw, index) => ({
    id: makeSeedId(index),
    name: raw.name,
    primaryMuscleGroup: raw.primaryMuscleGroup,
    secondaryMuscleGroups: [...raw.secondaryMuscleGroups],
    equipmentType: raw.equipmentType,
    minLoadIncrement: raw.minLoadIncrement,
    isCustom: false,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    deletedAt: null,
  })
);
