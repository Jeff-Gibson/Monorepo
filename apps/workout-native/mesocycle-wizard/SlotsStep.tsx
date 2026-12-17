import { useState } from 'react';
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
import DraggableFlatList, {
  RenderItemParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import {
  getMesocycleBuilderExerciseChoices,
  MesocycleBuilderSlotRef,
  MesocycleBuilderState,
} from '../mesocycle-builder-engine';
import {
  getSlotStepDayNav,
  getSlotStepDayRegenerateControl,
  getSlotStepReplaceChoices,
  getSlotStepSlotCards,
  SLOT_STEP_INLINE_CHOICE_LIMIT,
  SlotStepDayRegenerateControl,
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
  /** Full-order commit after a drag drop — the engine reassigns orderIndex. */
  readonly onReorderSlots: (
    dayNumber: number,
    orderedSlotIds: readonly string[]
  ) => void;
  readonly onApplySlotExercise: (
    slotRef: MesocycleBuilderSlotRef,
    exerciseId: string
  ) => void;
  readonly onOpenReplaceSheet: (target: ReplaceTargetSlot) => void;
  readonly onOpenAddSheet: (dayNumber: number) => void;
  /** Opts an edited day back into the current plan. */
  readonly onRegenerateDay: (dayNumber: number) => void;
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

// ---------------------------------------------------------------------------
// Long-press-to-drag slot list (one per day pane).
// ---------------------------------------------------------------------------

interface DaySlotsPaneProps {
  readonly dayNumber: number;
  readonly cards: readonly SlotStepSlotCard[];
  /** The day's regenerate control, or null on untouched days. */
  readonly regenerateControl: SlotStepDayRegenerateControl | null;
  /** False while any pane is dragging — freezes the horizontal pager. */
  readonly scrollEnabled: boolean;
  readonly onDraggingChange: (isDragging: boolean) => void;
  readonly onReorderSlots: (
    dayNumber: number,
    orderedSlotIds: readonly string[]
  ) => void;
  readonly onRemoveSlot: (slotRef: MesocycleBuilderSlotRef) => void;
  readonly onApplySlotExercise: (
    slotRef: MesocycleBuilderSlotRef,
    exerciseId: string
  ) => void;
  readonly onOpenReplaceSheet: (target: ReplaceTargetSlot) => void;
  readonly onOpenAddSheet: (dayNumber: number) => void;
  readonly onRegenerateDay: (dayNumber: number) => void;
  readonly exerciseChoices: ReturnType<
    typeof getMesocycleBuilderExerciseChoices
  >;
}

/**
 * One day's reorderable slot list. Dragging starts with a 300ms hold on
 * the ⠿ grip (which calls the list's `drag()` activator); every other
 * touch — Remove, Replace, Add, Regenerate, vertical scroll — behaves
 * as before. Fully native interactions via Reanimated + Gesture Handler,
 * with autoscroll near the list edges. Drop commits the visible order
 * through the engine's reorder operation: position only, set counts
 * untouched.
 *
 * A day the lifter has edited carries a banner and the per-day
 * regenerate control: regeneration preserves edited days, so rejoining
 * the current plan is the lifter's explicit choice.
 */
function DaySlotsPane({
  dayNumber,
  cards,
  regenerateControl,
  scrollEnabled,
  onDraggingChange,
  onReorderSlots,
  onRemoveSlot,
  onApplySlotExercise,
  onOpenReplaceSheet,
  onOpenAddSheet,
  onRegenerateDay,
  exerciseChoices,
}: DaySlotsPaneProps): React.ReactElement {
  const renderItem = ({
    item: card,
    drag,
    isActive,
  }: RenderItemParams<SlotStepSlotCard>): React.ReactElement => {
    const slotRef: MesocycleBuilderSlotRef = {
      dayNumber,
      slotId: card.slotId,
    };
    const dragLabel = card.exerciseName ?? `${card.muscleGroup} slot`;
    const openSheet = (): void => {
      onOpenReplaceSheet({
        ...slotRef,
        mode: 'replace',
        muscleGroup: card.muscleGroup,
        exerciseName: card.exerciseName,
      });
    };

    const cardBody = card.isEmpty ? (
      <View style={[styles.slotCard, styles.slotCardEmpty]}>
        <Text style={styles.slotMuscle}>{card.muscleGroup} — Empty Slot</Text>
        <Text style={styles.slotEquip}>{card.setCountsLabel}</Text>
        <View style={styles.replaceChips}>
          {getSlotStepReplaceChoices(exerciseChoices, card.muscleGroup)
            .slice(0, SLOT_STEP_INLINE_CHOICE_LIMIT)
            .map((exercise) => (
              <Pressable
                key={exercise.id}
                style={styles.replaceChip}
                disabled={isActive}
                onPress={() => onApplySlotExercise(slotRef, exercise.id)}
              >
                <Text style={styles.replaceChipText}>
                  + {exercise.name} ({exercise.equipmentType})
                </Text>
              </Pressable>
            ))}
          <Pressable
            style={styles.replaceChip}
            disabled={isActive}
            onPress={openSheet}
          >
            <Text style={styles.replaceChipText}>More Exercises…</Text>
          </Pressable>
        </View>
      </View>
    ) : (
      <View style={styles.slotCard}>
        <View style={styles.slotTop}>
          <View style={styles.slotHeading}>
            <Text style={styles.slotMuscle}>{card.muscleGroup}</Text>
            <Text style={styles.slotName}>{card.exerciseName}</Text>
          </View>
          <Pressable
            style={styles.removeButton}
            disabled={isActive}
            onPress={() => onRemoveSlot(slotRef)}
            accessibilityLabel="Remove Exercise"
          >
            <Text style={styles.removeButtonText}>✕</Text>
          </Pressable>
        </View>
        <Text style={styles.slotEquip}>
          {card.equipmentType} • {card.setCountsLabel}
        </Text>
        <Pressable
          style={styles.replaceChip}
          disabled={isActive}
          onPress={openSheet}
        >
          <Text style={styles.replaceChipText}>Replace Exercise</Text>
        </Pressable>
      </View>
    );

    return (
      <ScaleDecorator>
        <Pressable
          style={isActive ? styles.cardActive : undefined}
          onLongPress={drag}
          delayLongPress={300}
          disabled={isActive}
          accessibilityLabel={`Drag ${dragLabel} to reorder`}
          accessibilityHint="Touch and hold, then drag up or down to reorder this Exercise"
        >
          {cardBody}
        </Pressable>
      </ScaleDecorator>
    );
  };

  return (
    <DraggableFlatList
      data={[...cards]}
      keyExtractor={(card) => card.slotId}
      renderItem={renderItem}
      scrollEnabled={scrollEnabled}
      contentContainerStyle={styles.dayPaneBody}
      ListHeaderComponent={
        regenerateControl !== null ? (
          <View style={styles.editedDayCard}>
            <Text style={styles.editedDayText}>
              You've edited this day — it's preserved when Muscle Priorities
              change.
            </Text>
            <Pressable
              style={styles.regenerateButton}
              onPress={() => onRegenerateDay(regenerateControl.dayNumber)}
              accessibilityLabel={regenerateControl.label}
            >
              <Text style={styles.regenerateButtonText}>
                ↻ Regenerate Day {regenerateControl.dayNumber} to the plan
              </Text>
            </Pressable>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={styles.dayEmptyCard}>
          <Text style={styles.dayEmptyText}>
            Every Exercise Slot was removed from this Workout.
          </Text>
          <AddExerciseButton
            dayNumber={dayNumber}
            onPress={() => onOpenAddSheet(dayNumber)}
          />
        </View>
      }
      ListFooterComponent={
        cards.length > 0 ? (
          <AddExerciseButton
            dayNumber={dayNumber}
            onPress={() => onOpenAddSheet(dayNumber)}
          />
        ) : undefined
      }
      onDragBegin={() => onDraggingChange(true)}
      onDragEnd={({ data }) => {
        onDraggingChange(false);
        const orderedSlotIds = data.map((card) => card.slotId);
        const isUnchanged =
          orderedSlotIds.length === cards.length &&
          orderedSlotIds.every(
            (slotId, index) => slotId === cards[index]?.slotId
          );
        if (!isUnchanged) {
          onReorderSlots(dayNumber, orderedSlotIds);
        }
      }}
      onRelease={() => onDraggingChange(false)}
    />
  );
}

/**
 * Step 3 — day-by-day Exercise Slots. Day pills / prev-next arrows /
 * horizontal paging all drive one activeDayNumber; every pane renders its
 * own long-press-to-drag slot list. All slot operations run through the
 * engine, and edited days offer the per-day regenerate control.
 */
export function SlotsStep({
  wizard,
  activeDayNumber,
  paneWidth,
  pagerRef,
  onSelectDay,
  onPagerSettle,
  onRemoveSlot,
  onReorderSlots,
  onApplySlotExercise,
  onOpenReplaceSheet,
  onOpenAddSheet,
  onRegenerateDay,
}: SlotsStepProps): React.ReactElement {
  const dayNav = getSlotStepDayNav(wizard.draftWorkouts, activeDayNumber);
  const exerciseChoices = getMesocycleBuilderExerciseChoices(wizard);
  const [isDragging, setIsDragging] = useState(false);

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
      <Text style={styles.dragHint}>
        Touch and hold any Exercise, then drag to reorder
      </Text>

      <ScrollView
        ref={pagerRef}
        style={styles.slotsPager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={!isDragging}
        onMomentumScrollEnd={onPagerSettle}
      >
        {wizard.draftWorkouts.map((day) => (
          <View
            key={day.dayNumber}
            style={[styles.dayPane, { width: paneWidth }]}
          >
            <DaySlotsPane
              dayNumber={day.dayNumber}
              cards={getSlotStepSlotCards(
                wizard.draftWorkouts,
                day.dayNumber,
                wizard.exercises
              )}
              regenerateControl={getSlotStepDayRegenerateControl(
                wizard.draftWorkouts,
                wizard.editedDayNumbers,
                day.dayNumber
              )}
              scrollEnabled={!isDragging}
              onDraggingChange={setIsDragging}
              onReorderSlots={onReorderSlots}
              onRemoveSlot={onRemoveSlot}
              onApplySlotExercise={onApplySlotExercise}
              onOpenReplaceSheet={onOpenReplaceSheet}
              onOpenAddSheet={onOpenAddSheet}
              onRegenerateDay={onRegenerateDay}
              exerciseChoices={exerciseChoices}
            />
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
  dragHint: {
    color: PALETTE.muted,
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: 18,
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
  editedDayCard: {
    backgroundColor: PALETTE.limeFaint,
    borderColor: PALETTE.chipLine,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    gap: 9,
  },
  editedDayText: {
    color: PALETTE.muted,
    fontSize: 11,
    lineHeight: 16,
  },
  regenerateButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.chipFill,
    borderColor: PALETTE.chipLine,
    borderWidth: 1,
    borderRadius: 10,
  },
  regenerateButtonText: {
    color: PALETTE.text,
    fontSize: 12,
    fontWeight: '700',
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
  cardActive: {
    opacity: 0.92,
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
