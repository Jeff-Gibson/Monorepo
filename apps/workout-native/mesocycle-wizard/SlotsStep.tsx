import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  getMesocycleBuilderExerciseChoices,
  MesocycleBuilderSlotRef,
  MesocycleBuilderState,
} from '../mesocycle-builder-engine';
import {
  getSlotStepDayNav,
  getSlotStepReplaceChoices,
  getSlotStepSlotCards,
  SLOT_STEP_INLINE_CHOICE_LIMIT,
  SlotStepSlotCard,
} from '../mesocycle-wizard-view-model';
import { PALETTE, iconButtonStyles } from '../shared-ui';
import { ReplaceTargetSlot } from './ReplaceExerciseSheet';

interface SlotsStepProps {
  readonly wizard: MesocycleBuilderState;
  /** The active day number; day pills, arrows, and paging all drive it. */
  readonly activeDayNumber: number;
  /** One pane per scheduled Workout, sized to the window width. */
  readonly paneWidth: number;
  /** The horizontal pager's ref — the shell scrolls it on day changes. */
  readonly pagerRef: React.RefObject<ScrollViewInstance | null>;
  readonly onSelectDay: (dayNumber: number) => void;
  readonly onPagerSettle: (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => void;
  readonly onRemoveSlot: (slotRef: MesocycleBuilderSlotRef) => void;
  readonly onMoveSlot: (
    slotRef: MesocycleBuilderSlotRef,
    direction: 'up' | 'down'
  ) => void;
  readonly onApplySlotExercise: (
    slotRef: MesocycleBuilderSlotRef,
    exerciseId: string
  ) => void;
  readonly onOpenReplaceSheet: (target: ReplaceTargetSlot) => void;
  readonly onOpenAddSheet: (dayNumber: number) => void;
}

interface AddExerciseButtonProps {
  readonly dayNumber: number;
  readonly onPress: () => void;
}

/**
 * The Add control every Workout pane offers — over the empty-state card
 * and at the end of a filled day alike. One shape, one screen-reader
 * label.
 */
function AddExerciseButton({
  dayNumber,
  onPress,
}: AddExerciseButtonProps): React.ReactElement {
  return (
    <Pressable
      style={styles.addButton}
      onPress={onPress}
      accessibilityLabel={`Add Exercise to Day ${dayNumber}`}
    >
      <Text style={styles.replaceChipText}>+ Add Exercise</Text>
    </Pressable>
  );
}

/**
 * Step 3 — day-by-day Exercise Slots. Day pills / prev-next arrows /
 * horizontal paging all drive one activeDayNumber; every pane renders
 * its own slot cards. All slot operations run through the engine.
 */
export function SlotsStep({
  wizard,
  activeDayNumber,
  paneWidth,
  pagerRef,
  onSelectDay,
  onPagerSettle,
  onRemoveSlot,
  onMoveSlot,
  onApplySlotExercise,
  onOpenReplaceSheet,
  onOpenAddSheet,
}: SlotsStepProps): React.ReactElement {
  const dayNav = getSlotStepDayNav(wizard.draftWorkouts, activeDayNumber);
  const exerciseChoices = getMesocycleBuilderExerciseChoices(wizard);

  const renderMoveControls = (
    slotRef: MesocycleBuilderSlotRef,
    moveLabel: string,
    canMoveUp: boolean,
    canMoveDown: boolean
  ): React.ReactElement => (
    <View style={styles.moveRow}>
      <Pressable
        style={[styles.moveButton, !canMoveUp && styles.moveButtonDisabled]}
        disabled={!canMoveUp}
        onPress={() => onMoveSlot(slotRef, 'up')}
        accessibilityLabel={`Move ${moveLabel} up`}
        accessibilityHint="Reorders this Exercise one position earlier in the day"
      >
        <Text
          style={[
            styles.moveButtonText,
            !canMoveUp && styles.moveButtonTextDisabled,
          ]}
        >
          ↑ Up
        </Text>
      </Pressable>
      <Pressable
        style={[styles.moveButton, !canMoveDown && styles.moveButtonDisabled]}
        disabled={!canMoveDown}
        onPress={() => onMoveSlot(slotRef, 'down')}
        accessibilityLabel={`Move ${moveLabel} down`}
        accessibilityHint="Reorders this Exercise one position later in the day"
      >
        <Text
          style={[
            styles.moveButtonText,
            !canMoveDown && styles.moveButtonTextDisabled,
          ]}
        >
          ↓ Down
        </Text>
      </Pressable>
    </View>
  );

  const renderSlotCard = (
    dayNumber: number,
    card: SlotStepSlotCard,
    cardIndex: number,
    cardCount: number
  ): React.ReactElement => {
    const slotRef: MesocycleBuilderSlotRef = {
      dayNumber,
      slotId: card.slotId,
    };
    const canMoveUp = cardIndex > 0;
    const canMoveDown = cardIndex < cardCount - 1;
    const openSheet = (): void => {
      onOpenReplaceSheet({
        ...slotRef,
        mode: 'replace',
        muscleGroup: card.muscleGroup,
        exerciseName: card.exerciseName,
      });
    };

    if (card.isEmpty) {
      // Empty slots offer the same filtered choices as replacements:
      // quick-pick chips scoped to the slot's Muscle Group, plus the
      // sheet for the full Equipment Profile-filtered catalog.
      const scopedChoices = getSlotStepReplaceChoices(
        exerciseChoices,
        card.muscleGroup
      );
      const inlineChoices = scopedChoices.slice(
        0,
        SLOT_STEP_INLINE_CHOICE_LIMIT
      );
      const remainingCount = scopedChoices.length - inlineChoices.length;

      return (
        <View key={card.slotId} style={[styles.slotCard, styles.slotCardEmpty]}>
          <Text style={styles.slotMuscle}>{card.muscleGroup} — Empty Slot</Text>
          <Text style={styles.slotEquip}>{card.setCountsLabel}</Text>
          {renderMoveControls(
            slotRef,
            `empty ${card.muscleGroup} slot`,
            canMoveUp,
            canMoveDown
          )}
          <View style={styles.replaceChips}>
            {inlineChoices.map((exercise) => (
              <Pressable
                key={exercise.id}
                style={styles.replaceChip}
                onPress={() => onApplySlotExercise(slotRef, exercise.id)}
              >
                <Text style={styles.replaceChipText}>
                  + {exercise.name} ({exercise.equipmentType})
                </Text>
              </Pressable>
            ))}
            <Pressable style={styles.replaceChip} onPress={openSheet}>
              <Text style={styles.replaceChipText}>
                {remainingCount > 0
                  ? `+ ${remainingCount} more…`
                  : 'More Exercises…'}
              </Text>
            </Pressable>
          </View>
        </View>
      );
    }

    return (
      <View key={card.slotId} style={styles.slotCard}>
        <View style={styles.slotTop}>
          <View style={styles.slotHeading}>
            <Text style={styles.slotMuscle}>{card.muscleGroup}</Text>
            <Text style={styles.slotName}>{card.exerciseName}</Text>
          </View>
          <Pressable
            style={styles.removeButton}
            onPress={() => onRemoveSlot(slotRef)}
            accessibilityLabel="Remove Exercise"
          >
            <Text style={styles.removeButtonText}>✕</Text>
          </Pressable>
        </View>
        <Text style={styles.slotEquip}>
          {card.equipmentType} • {card.setCountsLabel}
        </Text>
        {renderMoveControls(
          slotRef,
          card.exerciseName ?? card.muscleGroup,
          canMoveUp,
          canMoveDown
        )}
        <Pressable style={styles.replaceChip} onPress={openSheet}>
          <Text style={styles.replaceChipText}>Replace Exercise</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.slotsStep}>
      <View style={styles.dayNavBar}>
        <Pressable
          style={[
            iconButtonStyles.iconButton,
            !dayNav.canGoPrevious && iconButtonStyles.iconButtonDisabled,
          ]}
          disabled={!dayNav.canGoPrevious}
          onPress={() => onSelectDay(dayNav.activeDayNumber - 1)}
          accessibilityLabel="Previous Day"
        >
          <Text style={iconButtonStyles.iconButtonText}>‹</Text>
        </Pressable>
        <ScrollView
          style={styles.dayPills}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dayPillsContent}
        >
          {dayNav.pills.map((pill) => (
            <Pressable
              key={pill.dayNumber}
              style={[styles.dayPill, pill.isActive && styles.dayPillActive]}
              onPress={() => onSelectDay(pill.dayNumber)}
            >
              <Text
                style={[
                  styles.dayPillText,
                  pill.isActive && styles.dayPillTextActive,
                ]}
              >
                {pill.dayNumber}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          style={[
            iconButtonStyles.iconButton,
            !dayNav.canGoNext && iconButtonStyles.iconButtonDisabled,
          ]}
          disabled={!dayNav.canGoNext}
          onPress={() => onSelectDay(dayNav.activeDayNumber + 1)}
          accessibilityLabel="Next Day"
        >
          <Text style={iconButtonStyles.iconButtonText}>›</Text>
        </Pressable>
      </View>

      <Text style={styles.dayTitleStrip}>{dayNav.title}</Text>

      <ScrollView
        ref={pagerRef}
        style={styles.slotsPager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onPagerSettle}
      >
        {wizard.draftWorkouts.map((day) => (
          <View
            key={day.dayNumber}
            style={[styles.dayPane, { width: paneWidth }]}
          >
            <ScrollView contentContainerStyle={styles.dayPaneBody}>
              {day.slots.length === 0 ? (
                <View style={styles.dayEmptyCard}>
                  <Text style={styles.dayEmptyText}>
                    Every Exercise Slot was removed from this Workout.
                  </Text>
                  <AddExerciseButton
                    dayNumber={day.dayNumber}
                    onPress={() => onOpenAddSheet(day.dayNumber)}
                  />
                </View>
              ) : (
                <>
                  {getSlotStepSlotCards(
                    wizard.draftWorkouts,
                    day.dayNumber,
                    wizard.exercises
                  ).map((card, cardIndex, cards) =>
                    renderSlotCard(day.dayNumber, card, cardIndex, cards.length)
                  )}
                  <AddExerciseButton
                    dayNumber={day.dayNumber}
                    onPress={() => onOpenAddSheet(day.dayNumber)}
                  />
                </>
              )}
            </ScrollView>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  slotsStep: {
    flex: 1,
  },
  dayNavBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexGrow: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  dayPills: {
    flex: 1,
  },
  dayPillsContent: {
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPill: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 11,
  },
  dayPillActive: {
    backgroundColor: PALETTE.btnFill,
    borderColor: PALETTE.btnFill,
  },
  dayPillText: {
    color: PALETTE.muted,
    fontFamily: 'monospace',
    fontSize: 13,
    fontWeight: '700',
  },
  dayPillTextActive: {
    color: PALETTE.btnInk,
  },
  dayTitleStrip: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    flexGrow: 0,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 2,
  },
  slotsPager: {
    flex: 1,
  },
  dayPane: {
    flex: 1,
  },
  dayPaneBody: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 9,
  },
  dayEmptyCard: {
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: PALETTE.chipLine,
    backgroundColor: PALETTE.limeFaint,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
  },
  dayEmptyText: {
    color: PALETTE.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  slotCard: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
  },
  slotCardEmpty: {
    borderStyle: 'dashed',
    borderColor: PALETTE.chipLine,
    backgroundColor: PALETTE.limeFaint,
    justifyContent: 'center',
  },
  slotTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  slotHeading: {
    flexShrink: 1,
    gap: 3,
  },
  slotMuscle: {
    color: PALETTE.lime,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  slotName: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  slotEquip: {
    color: PALETTE.muted,
    fontSize: 11,
  },
  removeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.removeBg,
    borderColor: PALETTE.removeLine,
    borderWidth: 1,
    borderRadius: 12,
  },
  removeButtonText: {
    color: PALETTE.orange,
    fontSize: 16,
    fontWeight: '700',
  },
  replaceChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  replaceChip: {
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
  replaceChipText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
  },
  moveRow: {
    flexDirection: 'row',
    gap: 6,
  },
  moveButton: {
    flex: 1,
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
  moveButtonDisabled: {
    opacity: 0.45,
  },
  moveButtonText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
  },
  moveButtonTextDisabled: {
    color: PALETTE.muted,
  },
  addButton: {
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.chipFill,
    borderColor: PALETTE.chipLine,
    borderWidth: 1,
    borderRadius: 10,
    borderStyle: 'dashed',
  },
});
