import { describe, expect, it } from 'vitest';
import { readExpoPreviewBuild } from './expo-check-run.ts';

const BUILD_ID_1 = '11111111-1111-4111-8111-111111111111';
const BUILD_ID_2 = '22222222-2222-4222-8222-222222222222';

describe('readExpoPreviewBuild', () => {
  it('returns null for empty or non-array inputs', () => {
    expect(readExpoPreviewBuild(null)).toBeNull();
    expect(readExpoPreviewBuild(undefined)).toBeNull();
    expect(readExpoPreviewBuild([])).toBeNull();
  });

  it('ignores our own expo-build-gate check run and unrelated CI checks', () => {
    expect(
      readExpoPreviewBuild([
        {
          name: 'expo-build-gate',
          status: 'completed',
          conclusion: 'success',
          app: { slug: 'github-actions' },
        },
        {
          name: 'Android preview smoke test',
          status: 'completed',
          conclusion: 'success',
          app: { slug: 'github-actions' },
        },
        {
          name: 'main',
          status: 'completed',
          conclusion: 'success',
          app: { slug: 'github-actions' },
        },
      ])
    ).toBeNull();
  });

  it('reads standard Expo check run format with UUID and extracts URL', () => {
    expect(
      readExpoPreviewBuild([
        {
          name: `workout-native - Android - preview (${BUILD_ID_1})`,
          status: 'completed',
          conclusion: 'success',
          started_at: '2026-12-23T19:00:00Z',
          app: { slug: 'expo' },
          details_url: `https://expo.dev/accounts/gibby9720/projects/workout-native/builds/${BUILD_ID_1}`,
        },
      ])
    ).toEqual({
      buildId: BUILD_ID_1,
      state: { kind: 'success' },
      url: `https://expo.dev/accounts/gibby9720/projects/workout-native/builds/${BUILD_ID_1}`,
    });
  });

  it('reads alternative Expo-owned check run names containing android and preview', () => {
    expect(
      readExpoPreviewBuild([
        {
          name: 'eas-build-android:preview',
          status: 'in_progress',
          conclusion: null,
          started_at: '2026-12-23T19:00:00Z',
          app: { slug: 'expo' },
          output: {
            summary: `Building: https://expo.dev/accounts/gibby9720/projects/workout-native/builds/${BUILD_ID_1}`,
          },
        },
      ])
    ).toEqual({
      buildId: BUILD_ID_1,
      state: { kind: 'pending' },
      url: `https://expo.dev/accounts/gibby9720/projects/workout-native/builds/${BUILD_ID_1}`,
    });
  });

  it('falls back to assembling the build URL when only UUID is present in the name', () => {
    expect(
      readExpoPreviewBuild([
        {
          name: `workout-native - Android - preview (${BUILD_ID_1})`,
          status: 'completed',
          conclusion: 'failure',
          started_at: '2026-12-23T19:00:00Z',
          app: { slug: 'expo' },
        },
      ])
    ).toEqual({
      buildId: BUILD_ID_1,
      state: { kind: 'failure' },
      url: `https://expo.dev/accounts/gibby9720/projects/workout-native/builds/${BUILD_ID_1}`,
    });
  });

  it('picks the latest started_at check run and prefers expo-owned runs', () => {
    expect(
      readExpoPreviewBuild([
        {
          name: `workout-native - Android - preview (${BUILD_ID_1})`,
          status: 'completed',
          conclusion: 'failure',
          started_at: '2026-12-23T18:00:00Z',
          app: { slug: 'expo' },
        },
        {
          name: `workout-native - Android - preview (${BUILD_ID_2})`,
          status: 'completed',
          conclusion: 'success',
          started_at: '2026-12-23T19:00:00Z',
          app: { slug: 'expo' },
        },
      ])
    ).toMatchObject({
      buildId: BUILD_ID_2,
      state: { kind: 'success' },
    });
  });

  it('maps non-success terminal conclusions to other', () => {
    expect(
      readExpoPreviewBuild([
        {
          name: `workout-native - Android - preview (${BUILD_ID_1})`,
          status: 'completed',
          conclusion: 'cancelled',
          started_at: '2026-12-23T19:00:00Z',
          app: { slug: 'expo' },
        },
      ])
    ).toMatchObject({
      state: { kind: 'other', conclusion: 'cancelled' },
    });
  });
});
