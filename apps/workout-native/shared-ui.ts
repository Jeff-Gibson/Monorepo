import { StyleSheet } from 'react-native';

/**
 * Visual language shared across the workout app's screens: the palette
 * tokens, the dashed empty-state card, the option-pill and icon-button
 * styles more than one surface uses, and the error fallback every
 * repository-loading surface settles on. Anything used by a single screen
 * stays co-located with that screen.
 */

export const PALETTE = {
  bg: '#111412',
  panel: '#1a1e1b',
  panel2: '#222823',
  line: '#343b35',
  text: '#e2e5df',
  muted: '#a0a79f',
  dim: '#7b847b',
  lime: '#a6b49b',
  limeInk: '#1b211a',
  orange: '#c59b80',
  btnFill: '#899583',
  btnInk: '#141a14',
  bgDeep: '#0c100d',
  headLine: '#202620',
  limeSoft: 'rgba(166, 180, 155, 0.08)',
  limeFaint: 'rgba(166, 180, 155, 0.04)',
  chipLine: '#596252',
  chipFill: 'rgba(166, 180, 155, 0.07)',
  removeBg: '#211814',
  removeLine: '#45352e',
  modalBg: '#202521',
  modalLine: '#3a443a',
  backdrop: 'rgba(3, 5, 4, 0.79)',
  /** Dashed border for the quiet empty-state surfaces. */
  emptyLine: '#4a5449',
} as const;

/**
 * The message to surface when a repository call fails: the thrown Error's
 * message when one is available, otherwise the calling screen's fallback.
 */
export function errorToMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/** The dashed empty-state card shared by the Today and Mesocycles tabs. */
export const emptyStateStyles = StyleSheet.create({
  emptyStateCard: {
    alignSelf: 'stretch',
    borderStyle: 'dashed',
    borderWidth: 1,
    borderColor: PALETTE.emptyLine,
    backgroundColor: PALETTE.panel,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyStateTitle: {
    color: PALETTE.text,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyStateBody: {
    color: PALETTE.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});

/** Selectable pill shared by the wizard's option rows and scope rows. */
export const optionPillStyles = StyleSheet.create({
  optionPill: {
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  optionPillActive: {
    backgroundColor: PALETTE.lime,
    borderColor: PALETTE.lime,
  },
  optionPillText: {
    color: PALETTE.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  optionPillTextActive: {
    color: PALETTE.limeInk,
  },
});

/** Square 44 pt action button shared by the wizard shell and day nav. */
export const iconButtonStyles = StyleSheet.create({
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.panel,
    borderColor: PALETTE.line,
    borderWidth: 1,
    borderRadius: 12,
  },
  iconButtonText: {
    color: PALETTE.lime,
    fontSize: 16,
    fontWeight: '700',
  },
  iconButtonDisabled: {
    opacity: 0.45,
  },
});
