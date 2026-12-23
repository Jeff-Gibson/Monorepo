import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MuscleGroup, MusclePriority } from '@monorepo/workout-domain';
import { MesocycleBuilderState } from '../mesocycle-builder-engine';
import {
  getMusclePriorityRows,
  getRecoveryBudgetMeter,
  MUSCLE_PRIORITY_SEGMENT_OPTIONS,
} from '../mesocycle-wizard-view-model';
import { PALETTE } from '../shared-ui';

interface BudgetStepProps {
  readonly wizard: MesocycleBuilderState;
  readonly onSelectMusclePriority: (
    muscleGroup: MuscleGroup,
    priority: MusclePriority
  ) => void;
}

/**
 * Step 2 — the Recovery Budget meter plus one segmented control per
 * Muscle Group, with each choice's weekly set trajectory under the
 * muscle name so Emphasize visibly out-ramps Grow even where week 1
 * matches. Lowering a priority frees points; the shell's Next action
 * stays disabled while the budget is over.
 */
export function BudgetStep({
  wizard,
  onSelectMusclePriority,
}: BudgetStepProps): React.ReactElement {
  const meter = getRecoveryBudgetMeter(wizard.recoveryBudget);
  const rows = getMusclePriorityRows(
    wizard.musclePriorities,
    wizard.structure.microcycleCount
  );

  return (
    <>
      <View style={styles.budgetCard}>
        <View style={styles.budgetTop}>
          <Text style={styles.budgetLabel}>Recovery Budget</Text>
          <Text
            style={[
              styles.budgetPoints,
              meter.isOverBudget && styles.budgetPointsOver,
            ]}
          >
            {meter.label}
          </Text>
        </View>
        <View style={styles.budgetTrack}>
          <View
            style={[
              styles.budgetFill,
              meter.isOverBudget && styles.budgetFillOver,
              { width: `${meter.fillPercent}%` },
            ]}
          />
        </View>
      </View>

      {rows.map((row) => (
        <View key={row.muscleGroup} style={styles.priorityRow}>
          <View style={styles.priorityRowHead}>
            <Text style={styles.priorityRowTitle}>{row.muscleGroup}</Text>
            <Text style={styles.priorityRowTrajectory}>
              {row.trajectoryLabel}
            </Text>
          </View>
          <View style={styles.prioritySegment}>
            {MUSCLE_PRIORITY_SEGMENT_OPTIONS.map((option) => {
              const isActive = row.priority === option;
              return (
                <Pressable
                  key={option}
                  style={[
                    styles.priorityButton,
                    isActive && styles.priorityButtonActive,
                  ]}
                  onPress={() =>
                    onSelectMusclePriority(row.muscleGroup, option)
                  }
                >
                  <Text
                    style={[
                      styles.priorityButtonText,
                      isActive && styles.priorityButtonTextActive,
                    ]}
                  >
                    {option}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  budgetCard: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
    gap: 8,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  budgetLabel: {
    color: PALETTE.text,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetPoints: {
    color: PALETTE.lime,
    fontSize: 13,
    fontWeight: '700',
  },
  budgetPointsOver: {
    color: PALETTE.orange,
  },
  budgetTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: PALETTE.bgDeep,
    borderColor: PALETTE.line,
    borderWidth: 1,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
    backgroundColor: PALETTE.btnFill,
  },
  budgetFillOver: {
    backgroundColor: PALETTE.orange,
  },
  priorityRow: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  priorityRowHead: {
    gap: 2,
  },
  priorityRowTitle: {
    color: PALETTE.text,
    fontSize: 14,
    fontWeight: '700',
  },
  priorityRowTrajectory: {
    color: PALETTE.lime,
    fontSize: 11,
  },
  prioritySegment: {
    flexDirection: 'row',
    gap: 6,
  },
  priorityButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.bgDeep,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
  },
  priorityButtonActive: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  priorityButtonText: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  priorityButtonTextActive: {
    color: PALETTE.lime,
  },
});
