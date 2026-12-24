import { describe, expect, it } from 'vitest';
import { classifyNativeChanges } from './affected.ts';

describe('classifyNativeChanges', () => {
  it('flags native config, dependency, and asset files under apps/workout-native', () => {
    const cases = [
      'apps/workout-native/app.json',
      'apps/workout-native/eas.json',
      'apps/workout-native/package.json',
      'apps/workout-native/app.config.ts',
      'apps/workout-native/babel.config.js',
      'apps/workout-native/metro.config.js',
      'apps/workout-native/google-services.json',
      'apps/workout-native/GoogleService-Info.plist',
      'apps/workout-native/assets/icon.png',
      'apps/workout-native/android/app/build.gradle',
      'apps/workout-native/ios/Podfile',
      'apps/workout-native/plugins/withCustom.js',
    ];

    for (const file of cases) {
      expect(classifyNativeChanges([file])).toEqual({
        kind: 'native-change',
        files: [file],
      });
    }
  });

  it('normalizes Windows path separators and leading ./', () => {
    expect(
      classifyNativeChanges(['.\\apps\\workout-native\\app.json'])
    ).toEqual({
      kind: 'native-change',
      files: ['.\\apps\\workout-native\\app.json'],
    });
  });

  it('returns only the matched native files from a mixed diff', () => {
    expect(
      classifyNativeChanges([
        'apps/workout-native/TodayScreen.tsx',
        'packages/workout-domain/src/mesocycle.ts',
        'apps/workout-native/eas.json',
        'README.md',
      ])
    ).toEqual({
      kind: 'native-change',
      files: ['apps/workout-native/eas.json'],
    });
  });

  it('treats JS/TS app code, domain packages, tests, docs, CI, and root config as non-native', () => {
    expect(
      classifyNativeChanges([
        'apps/workout-native/App.tsx',
        'apps/workout-native/TodayScreen.tsx',
        'apps/workout-native/mesocycle-wizard/SlotsStep.tsx',
        'apps/workout-native/app-version.spec.ts',
        'packages/workout-domain/src/mesocycle.ts',
        'packages/workout-data-access/src/repositories.ts',
        '.github/workflows/ci.yml',
        'package.json',
        'pnpm-lock.yaml',
        'vitest.config.ts',
        'docs/adr/0001.md',
      ])
    ).toEqual({
      kind: 'js-or-non-native-only',
      changedFileCount: 11,
    });
  });

  it('treats an empty diff as non-native', () => {
    expect(classifyNativeChanges([])).toEqual({
      kind: 'js-or-non-native-only',
      changedFileCount: 0,
    });
  });
});
