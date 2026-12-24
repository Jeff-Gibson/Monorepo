export type AffectedDecision =
  | { kind: 'affected'; projects: string[] }
  | { kind: 'not-affected'; projects: string[] }
  | { kind: 'undetermined'; reason: string };

/** The project whose Android APK the Expo preview build produces. */
export const NATIVE_APP_PROJECT = 'workout-native';

/**
 * Turns the stdout of `nx show projects --affected --json` into a decision.
 *
 * Only a JSON array of project names counts as an answer. Anything else — an
 * error message, an empty string, some other JSON shape — is "undetermined",
 * because treating a failed Nx run as "not affected" would wave a native
 * change through without a build.
 */
export function classifyAffectedProjects(nxStdout: string): AffectedDecision {
  const parsed = parseJson(nxStdout);
  if (!isProjectList(parsed)) {
    return {
      kind: 'undetermined',
      reason: `Nx did not print a JSON array of project names. Its output was:\n${nxStdout.trim()}`,
    };
  }
  return {
    kind: parsed.includes(NATIVE_APP_PROJECT) ? 'affected' : 'not-affected',
    projects: parsed,
  };
}

const WORKSPACE_ROOT_PREFIX = '{workspaceRoot}/';

/**
 * The files listed under `namedInputs.sharedGlobals` in `nx.json`, as
 * workspace-relative paths.
 *
 * Those files invalidate every cached task in the workspace, which is why Nx
 * marks every project affected when one of them changes. They are not inputs
 * to the APK, so the gate leaves them out when deciding whether a change
 * reaches the native app.
 *
 * An unreadable `nx.json` yields no files, so nothing is excluded. Glob
 * patterns are skipped for the same reason: the gate only excludes exact paths.
 */
export function readSharedGlobalFiles(nxJsonText: string): string[] {
  const nxJson = parseJson(nxJsonText);
  const entries =
    isRecord(nxJson) && isRecord(nxJson.namedInputs)
      ? nxJson.namedInputs.sharedGlobals
      : undefined;
  if (!Array.isArray(entries)) {
    return [];
  }
  return entries.flatMap((entry) => {
    if (typeof entry !== 'string') {
      return [];
    }
    const normalized = entry.replace(WORKSPACE_ROOT_PREFIX, '');
    return /[*?[{]/.test(normalized) ? [] : [normalized];
  });
}

/**
 * Separates changed files into those that may reach the native app and those
 * excluded as workspace-wide shared globals.
 */
export function partitionSharedGlobals(
  changedFiles: string[],
  sharedGlobalFiles: string[]
): { relevantFiles: string[]; excludedFiles: string[] } {
  const excludedSet = new Set(sharedGlobalFiles);
  const relevantFiles: string[] = [];
  const excludedFiles: string[] = [];
  for (const file of changedFiles) {
    if (excludedSet.has(file)) {
      excludedFiles.push(file);
    } else {
      relevantFiles.push(file);
    }
  }
  return { relevantFiles, excludedFiles };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isProjectList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}
