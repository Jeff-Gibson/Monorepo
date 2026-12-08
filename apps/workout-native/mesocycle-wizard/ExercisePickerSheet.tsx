import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PALETTE, optionPillStyles } from '../shared-ui';

/**
 * A single Exercise row the picker can display. Deliberately minimal —
 * id, name, and the two detail lines — so any caller (wizard Slots step
 * today, Today tab or library surfaces tomorrow) can map its own Exercise
 * type into the sheet without importing wizard state.
 */
export interface ExercisePickerOption {
  readonly id: string;
  readonly name: string;
  readonly primaryMuscleGroup: string;
  readonly equipmentType: string;
}

export interface ExercisePickerScopeOption<TScope extends string = string> {
  readonly scope: TScope;
  readonly label: string;
  readonly isActive: boolean;
}

export interface ExercisePickerSheetProps<TScope extends string = string> {
  readonly title: string;
  readonly subtitle: string;
  readonly scopeOptions: readonly ExercisePickerScopeOption<TScope>[];
  readonly onSelectScope: (scope: TScope) => void;
  /**
   * Add-mode shortcut chips. Empty (the Replace flow) hides the section
   * entirely so a replacement never duplicates the main list.
   */
  readonly quickPicks: readonly ExercisePickerOption[];
  readonly quickPickLabel?: string;
  readonly exercises: readonly ExercisePickerOption[];
  readonly emptyText: string;
  readonly isAddMode: boolean;
  readonly onChooseExercise: (exerciseId: string) => void;
  readonly onClose: () => void;
  /**
   * Reserved slot for the JEF-40 name-search input. The sheet renders it
   * between the scope pills and the list when provided; the wizard passes
   * nothing until search lands.
   */
  readonly searchControl?: React.ReactElement | null;
}

/**
 * Reusable Choose/Replace Exercise sheet. Presentational only: every list
 * it shows arrives via props, so any surface that needs an "add an
 * Exercise" experience gets the same sheet, pills, shortcuts, and
 * screen-reader labels by mapping its catalog into options.
 */
export function ExercisePickerSheet<TScope extends string = string>({
  title,
  subtitle,
  scopeOptions,
  onSelectScope,
  quickPicks,
  quickPickLabel = 'Suggested',
  exercises,
  emptyText,
  isAddMode,
  onChooseExercise,
  onClose,
  searchControl = null,
}: ExercisePickerSheetProps<TScope>): React.ReactElement {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.sheetCard}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Text style={styles.sheetSubtitle}>{subtitle}</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.scopeScroller}
            contentContainerStyle={styles.scopeRow}
          >
            {scopeOptions.map((option) => (
              <Pressable
                key={option.scope}
                style={[
                  optionPillStyles.optionPill,
                  option.isActive && optionPillStyles.optionPillActive,
                ]}
                onPress={() => onSelectScope(option.scope)}
              >
                <Text
                  style={[
                    optionPillStyles.optionPillText,
                    option.isActive && optionPillStyles.optionPillTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          {searchControl}

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listBody}
          >
            {quickPicks.length > 0 && (
              <View>
                <Text style={styles.sectionLabel}>{quickPickLabel}</Text>
                <View style={styles.quickPickRow}>
                  {quickPicks.map((exercise) => (
                    <Pressable
                      key={`quick-${exercise.id}`}
                      style={styles.quickPickChip}
                      onPress={() => onChooseExercise(exercise.id)}
                      accessibilityLabel={`Quick pick ${exercise.name}`}
                    >
                      <Text style={styles.quickPickText}>
                        + {exercise.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {exercises.length === 0 ? (
              <Text style={styles.emptyText}>{emptyText}</Text>
            ) : (
              exercises.map((exercise) => (
                <Pressable
                  key={exercise.id}
                  style={styles.optionRow}
                  onPress={() => onChooseExercise(exercise.id)}
                  accessibilityLabel={
                    isAddMode ? `Choose ${exercise.name}` : undefined
                  }
                >
                  <Text style={styles.optionName}>{exercise.name}</Text>
                  <Text style={styles.optionDetail}>
                    {exercise.primaryMuscleGroup} • {exercise.equipmentType}
                  </Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: PALETTE.backdrop,
    justifyContent: 'center',
    padding: 16,
  },
  sheetCard: {
    backgroundColor: PALETTE.modalBg,
    borderColor: PALETTE.modalLine,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 10,
    maxHeight: '82%',
  },
  sheetTitle: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: '700',
  },
  sheetSubtitle: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  // Fixed-height pill strip: it must never compress when the list below
  // grows, which previously cut the scope pills off on long catalogs.
  scopeScroller: {
    flexGrow: 0,
    flexShrink: 0,
  },
  scopeRow: {
    gap: 6,
    paddingVertical: 2,
  },
  sectionLabel: {
    color: PALETTE.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  quickPickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  quickPickChip: {
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.chipFill,
    borderColor: PALETTE.chipLine,
    borderWidth: 1,
    borderRadius: 10,
  },
  quickPickText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
  },
  // The list owns the card's remaining height and scrolls inside it; the
  // pills above stay put no matter how long the catalog gets.
  list: {
    flexGrow: 1,
    flexShrink: 1,
  },
  listBody: {
    gap: 8,
    paddingBottom: 4,
  },
  optionRow: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 3,
  },
  optionName: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
  },
  optionDetail: {
    color: PALETTE.muted,
    fontSize: 11,
  },
  emptyText: {
    color: PALETTE.dim,
    fontSize: 12,
    lineHeight: 18,
    paddingVertical: 12,
  },
});
