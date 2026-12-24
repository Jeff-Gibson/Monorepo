import { describe, expect, it } from 'vitest';
import {
  classifyAffectedProjects,
  NATIVE_APP_PROJECT,
  partitionSharedGlobals,
  readSharedGlobalFiles,
} from './affected.ts';

describe('classifyAffectedProjects', () => {
  it('returns affected when workout-native is in the JSON array', () => {
    expect(
      classifyAffectedProjects(
        JSON.stringify(['workout-domain', NATIVE_APP_PROJECT])
      )
    ).toEqual({
      kind: 'affected',
      projects: ['workout-domain', NATIVE_APP_PROJECT],
    });
  });

  it('returns not-affected when workout-native is absent', () => {
    expect(
      classifyAffectedProjects(JSON.stringify(['workout-mobile']))
    ).toEqual({
      kind: 'not-affected',
      projects: ['workout-mobile'],
    });
  });

  it('returns not-affected for an empty JSON array', () => {
    expect(classifyAffectedProjects('[]')).toEqual({
      kind: 'not-affected',
      projects: [],
    });
  });

  it('fails closed as undetermined for non-JSON or unexpected shapes', () => {
    expect(classifyAffectedProjects('').kind).toBe('undetermined');
    expect(classifyAffectedProjects('error: nx failed').kind).toBe(
      'undetermined'
    );
    expect(
      classifyAffectedProjects('{"projects":["workout-native"]}').kind
    ).toBe('undetermined');
    expect(classifyAffectedProjects('[123]').kind).toBe('undetermined');
  });
});

describe('readSharedGlobalFiles', () => {
  it('extracts exact workspace-relative paths and skips globs', () => {
    const nxJson = JSON.stringify({
      namedInputs: {
        sharedGlobals: [
          '{workspaceRoot}/.github/workflows/ci.yml',
          '{workspaceRoot}/.nx/pipelines/ci.yaml',
          '{workspaceRoot}/configs/*.json',
          123,
        ],
      },
    });
    expect(readSharedGlobalFiles(nxJson)).toEqual([
      '.github/workflows/ci.yml',
      '.nx/pipelines/ci.yaml',
    ]);
  });

  it('returns empty list for unreadable or incomplete nx.json', () => {
    expect(readSharedGlobalFiles('not json')).toEqual([]);
    expect(readSharedGlobalFiles('{}')).toEqual([]);
  });
});

describe('partitionSharedGlobals', () => {
  it('separates shared-global workflow files from potentially native files', () => {
    expect(
      partitionSharedGlobals(
        [
          '.github/workflows/ci.yml',
          'apps/workout-native/App.tsx',
          'pnpm-lock.yaml',
        ],
        ['.github/workflows/ci.yml', '.nx/pipelines/ci.yaml']
      )
    ).toEqual({
      relevantFiles: ['apps/workout-native/App.tsx', 'pnpm-lock.yaml'],
      excludedFiles: ['.github/workflows/ci.yml'],
    });
  });
});
