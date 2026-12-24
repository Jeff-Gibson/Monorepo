import { describe, expect, it } from 'vitest';
import {
  BUILD_LABEL,
  CHECK_RUN_NAME,
  evaluateGate,
  isBuildLabelApplied,
  selectCheckRunWriteAction,
} from './gate.ts';

const HEAD_SHA = 'abcdef1234567890abcdef1234567890abcdef12';
const BUILD_URL =
  'https://expo.dev/accounts/gibby9720/projects/workout-native/builds/11111111-1111-4111-8111-111111111111';

describe('isBuildLabelApplied', () => {
  it('trusts labeled/unlabeled event actions for the build label', () => {
    expect(
      isBuildLabelApplied({
        action: 'labeled',
        labelName: BUILD_LABEL,
        labels: [],
      })
    ).toBe(true);
    expect(
      isBuildLabelApplied({
        action: 'unlabeled',
        labelName: BUILD_LABEL,
        labels: [BUILD_LABEL],
      })
    ).toBe(false);
  });

  it('falls back to the labels list for other events', () => {
    expect(
      isBuildLabelApplied({
        action: 'synchronize',
        labels: ['bug', BUILD_LABEL],
      })
    ).toBe(true);
    expect(
      isBuildLabelApplied({
        action: 'labeled',
        labelName: 'bug',
        labels: ['bug'],
      })
    ).toBe(false);
  });
});

describe('evaluateGate', () => {
  it('passes immediately when no native-layer files changed', () => {
    const result = evaluateGate({
      kind: 'not-native-reachable',
      changedFileCount: 2,
    });
    expect(result).toMatchObject({
      name: CHECK_RUN_NAME,
      status: 'completed',
      conclusion: 'success',
    });
    expect(result.summary).toContain('2 files');
    expect(result.summary).toContain('eas update');
  });

  it('fails closed when native changes cannot be determined', () => {
    const result = evaluateGate({
      kind: 'undetermined',
      reason: 'git diff failed',
    });
    expect(result).toMatchObject({
      name: CHECK_RUN_NAME,
      status: 'completed',
      conclusion: 'failure',
    });
    expect(result.summary).toContain('git diff failed');
  });

  it('stays pending with label instructions and matched native files', () => {
    const result = evaluateGate({
      kind: 'native-reachable',
      headSha: HEAD_SHA,
      hasLabel: false,
      build: null,
      nativeFiles: ['apps/workout-native/app.json'],
    });
    expect(result).toMatchObject({
      name: CHECK_RUN_NAME,
      status: 'in_progress',
    });
    expect(result.conclusion).toBeUndefined();
    expect(result.summary).toContain(BUILD_LABEL);
    expect(result.summary).toContain('apps/workout-native/app.json');
    expect(result.summary).toContain('15 Android builds/month');
  });

  it('stays pending with troubleshooting notes when label is applied but no build exists yet', () => {
    const result = evaluateGate({
      kind: 'native-reachable',
      headSha: HEAD_SHA,
      hasLabel: true,
      build: null,
    });
    expect(result.status).toBe('in_progress');
    expect(result.summary).toContain('apps/workout-native');
  });

  it('stays pending with build URL while Expo build is queued or running', () => {
    const result = evaluateGate({
      kind: 'native-reachable',
      headSha: HEAD_SHA,
      hasLabel: true,
      build: {
        buildId: '11111111-1111-4111-8111-111111111111',
        state: { kind: 'pending' },
        url: BUILD_URL,
      },
    });
    expect(result).toMatchObject({
      status: 'in_progress',
      detailsUrl: BUILD_URL,
    });
    expect(result.summary).toContain(BUILD_URL);
  });

  it('passes with build URL in details when Expo build finishes successfully', () => {
    const result = evaluateGate({
      kind: 'native-reachable',
      headSha: HEAD_SHA,
      hasLabel: false,
      build: {
        buildId: '11111111-1111-4111-8111-111111111111',
        state: { kind: 'success' },
        url: BUILD_URL,
      },
    });
    expect(result).toMatchObject({
      status: 'completed',
      conclusion: 'success',
      detailsUrl: BUILD_URL,
    });
    expect(result.summary).toContain(BUILD_URL);
  });

  it('fails with build URL when Expo build errors or ends non-success', () => {
    const failed = evaluateGate({
      kind: 'native-reachable',
      headSha: HEAD_SHA,
      hasLabel: true,
      build: {
        buildId: '11111111-1111-4111-8111-111111111111',
        state: { kind: 'failure' },
        url: BUILD_URL,
      },
    });
    expect(failed).toMatchObject({
      status: 'completed',
      conclusion: 'failure',
      detailsUrl: BUILD_URL,
    });
    expect(failed.summary).toContain(BUILD_URL);

    const cancelled = evaluateGate({
      kind: 'native-reachable',
      headSha: HEAD_SHA,
      hasLabel: true,
      build: {
        buildId: '11111111-1111-4111-8111-111111111111',
        state: { kind: 'other', conclusion: 'cancelled' },
        url: BUILD_URL,
      },
    });
    expect(cancelled).toMatchObject({
      status: 'completed',
      conclusion: 'failure',
    });
    expect(cancelled.summary).toContain('cancelled');
  });
});

describe('selectCheckRunWriteAction', () => {
  it('creates a new check run when none exists', () => {
    expect(selectCheckRunWriteAction([], 'in_progress')).toEqual({
      method: 'POST',
    });
  });

  it('updates an existing in-progress check run in place', () => {
    expect(
      selectCheckRunWriteAction(
        [
          {
            id: 42,
            name: CHECK_RUN_NAME,
            status: 'in_progress',
            app: { slug: 'github-actions' },
          },
          {
            id: 99,
            name: CHECK_RUN_NAME,
            status: 'in_progress',
            app: { slug: 'github-actions' },
          },
        ],
        'completed'
      )
    ).toEqual({ method: 'PATCH', checkRunId: 99 });
  });

  it('creates a new check run when moving from completed back to in_progress', () => {
    expect(
      selectCheckRunWriteAction(
        [
          {
            id: 99,
            name: CHECK_RUN_NAME,
            status: 'completed',
            app: { slug: 'github-actions' },
          },
        ],
        'in_progress'
      )
    ).toEqual({ method: 'POST' });
  });

  it('ignores check runs owned by other apps', () => {
    expect(
      selectCheckRunWriteAction(
        [
          {
            id: 99,
            name: CHECK_RUN_NAME,
            status: 'in_progress',
            app: { slug: 'some-other-app' },
          },
        ],
        'completed'
      )
    ).toEqual({ method: 'POST' });
  });
});
