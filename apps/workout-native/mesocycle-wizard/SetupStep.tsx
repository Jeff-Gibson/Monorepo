import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Mesocycle, PrebuiltTemplateId } from '@monorepo/workout-domain';
import {
  MesocycleBuilderState,
  MesocycleBuilderStructure,
} from '../mesocycle-builder-engine';
import {
  getPrebuiltTemplateOptions,
  getSetupChoiceCards,
  MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS,
  MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS,
  MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS,
  SetupChoiceCard,
} from '../mesocycle-wizard-view-model';
import { PALETTE, optionPillStyles } from '../shared-ui';

interface SetupStepProps {
  readonly wizard: MesocycleBuilderState;
  /** The most recently created Mesocycle, offered as the Clone source. */
  readonly cloneSourceMesocycle: Mesocycle | null;
  readonly onSelectChoice: (card: SetupChoiceCard) => void;
  readonly onSelectTemplate: (templateId: PrebuiltTemplateId) => void;
  readonly onUpdateStructure: (
    patch: Partial<MesocycleBuilderStructure>
  ) => void;
}

/**
 * Step 1 — the start-method choice cards, the Prebuilt Template picker,
 * and the structure inputs. Selecting a card or template restarts the
 * builder through the shell; the typed name is the only field that
 * carries over.
 */
export function SetupStep({
  wizard,
  cloneSourceMesocycle,
  onSelectChoice,
  onSelectTemplate,
  onUpdateStructure,
}: SetupStepProps): React.ReactElement {
  const choiceCards = getSetupChoiceCards({
    startMethod: wizard.startMethod,
    templateId: wizard.templateId,
    cloneSourceMesocycle,
  });

  const renderChoiceCard = (card: SetupChoiceCard): React.ReactElement => (
    <Pressable
      key={card.key}
      style={[styles.choiceCard, card.isSelected && styles.choiceCardSelected]}
      onPress={() => onSelectChoice(card)}
    >
      <View style={styles.choiceTextColumn}>
        <Text style={styles.choiceTitle}>{card.title}</Text>
        <Text style={styles.choiceSubtitle}>{card.subtitle}</Text>
      </View>
      <Text
        style={[
          styles.choiceRadio,
          card.isSelected && styles.choiceRadioSelected,
        ]}
      >
        {card.isSelected ? '✓' : ''}
      </Text>
    </Pressable>
  );

  const renderStructureInput = (): React.ReactElement => (
    <>
      <Text style={styles.sectionLabel}>Name</Text>
      <TextInput
        style={styles.nameInput}
        placeholder="e.g., Winter Mesocycle"
        placeholderTextColor={PALETTE.dim}
        value={wizard.structure.name}
        onChangeText={(name) => onUpdateStructure({ name })}
      />

      <Text style={styles.sectionLabel}>Workouts per Week</Text>
      <View style={styles.optionRow}>
        {MESOCYCLE_WIZARD_WORKOUTS_PER_WEEK_OPTIONS.map((option) => {
          const isActive = wizard.structure.workoutsPerWeek === option;
          return (
            <Pressable
              key={option}
              style={[
                optionPillStyles.optionPill,
                isActive && optionPillStyles.optionPillActive,
              ]}
              onPress={() => onUpdateStructure({ workoutsPerWeek: option })}
            >
              <Text
                style={[
                  optionPillStyles.optionPillText,
                  isActive && optionPillStyles.optionPillTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Microcycles</Text>
      <View style={styles.optionRow}>
        {MESOCYCLE_WIZARD_MICROCYCLE_COUNT_OPTIONS.map((option) => {
          const isActive = wizard.structure.microcycleCount === option;
          return (
            <Pressable
              key={option}
              style={[
                optionPillStyles.optionPill,
                isActive && optionPillStyles.optionPillActive,
              ]}
              onPress={() => onUpdateStructure({ microcycleCount: option })}
            >
              <Text
                style={[
                  optionPillStyles.optionPillText,
                  isActive && optionPillStyles.optionPillTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>Load Unit</Text>
      <View style={styles.optionRow}>
        {MESOCYCLE_WIZARD_LOAD_UNIT_OPTIONS.map((option) => {
          const isActive = wizard.structure.loadUnit === option;
          return (
            <Pressable
              key={option}
              style={[
                optionPillStyles.optionPill,
                isActive && optionPillStyles.optionPillActive,
              ]}
              onPress={() => onUpdateStructure({ loadUnit: option })}
            >
              <Text
                style={[
                  optionPillStyles.optionPillText,
                  isActive && optionPillStyles.optionPillTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );

  return (
    <>
      {choiceCards.map(renderChoiceCard)}

      {wizard.startMethod === 'PrebuiltTemplate' && (
        <>
          <Text style={styles.sectionLabel}>Prebuilt Template</Text>
          <View style={styles.templateRow}>
            {getPrebuiltTemplateOptions().map((option) => {
              const isActive = wizard.templateId === option.id;
              return (
                <Pressable
                  key={option.id}
                  style={[
                    styles.templateOption,
                    isActive && styles.templateOptionActive,
                  ]}
                  onPress={() => onSelectTemplate(option.id)}
                >
                  <Text
                    style={[
                      styles.templateOptionLabel,
                      isActive && styles.templateOptionLabelActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                  <Text style={styles.templateOptionDetail}>
                    {option.detail}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {renderStructureInput()}
    </>
  );
}

const styles = StyleSheet.create({
  choiceCard: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  choiceCardSelected: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  choiceTextColumn: {
    flexShrink: 1,
    gap: 3,
  },
  choiceTitle: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
  },
  choiceSubtitle: {
    color: PALETTE.muted,
    fontSize: 12,
  },
  choiceRadio: {
    width: 22,
    height: 22,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: PALETTE.dim,
    color: PALETTE.limeInk,
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    textAlignVertical: 'center',
    lineHeight: 18,
  },
  choiceRadioSelected: {
    borderColor: PALETTE.lime,
    backgroundColor: PALETTE.lime,
  },
  sectionLabel: {
    color: PALETTE.dim,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  templateRow: {
    flexDirection: 'row',
    gap: 6,
  },
  templateOption: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
  },
  templateOptionActive: {
    backgroundColor: PALETTE.limeSoft,
    borderColor: PALETTE.lime,
  },
  templateOptionLabel: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  templateOptionLabelActive: {
    color: PALETTE.lime,
  },
  templateOptionDetail: {
    color: PALETTE.dim,
    fontSize: 10,
  },
  nameInput: {
    backgroundColor: PALETTE.bg,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 10,
    color: PALETTE.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
});
