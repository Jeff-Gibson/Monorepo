export type NativeReachabilityDecision =
  | { kind: 'native-change'; files: string[] }
  | { kind: 'js-or-non-native-only'; changedFileCount: number }
  | { kind: 'undetermined'; reason: string };

/**
 * Exact workspace-relative paths under `apps/workout-native/` whose changes
 * modify the native APK layer rather than the JS/TS bundle.
 */
const NATIVE_EXACT_FILES = new Set([
  'apps/workout-native/app.json',
  'apps/workout-native/eas.json',
  'apps/workout-native/package.json',
  'apps/workout-native/google-services.json',
  'apps/workout-native/GoogleService-Info.plist',
]);

/**
 * Path patterns for native config, generated/committed native projects,
 * bundled native assets, and custom Expo config plugins.
 *
 * Intentionally excludes JS/TS source, tests, docs, `packages/*`, and root
 * dev-dependency lockfile churn: JS-only changes ship via `eas update` (JEF-29)
 * without spending one of the 15/month free-tier Android APK builds.
 */
const NATIVE_PATTERNS: readonly RegExp[] = [
  /^apps\/workout-native\/app\.config\.[^/]+$/,
  /^apps\/workout-native\/babel\.config\.[^/]+$/,
  /^apps\/workout-native\/metro\.config\.[^/]+$/,
  /^apps\/workout-native\/assets\//,
  /^apps\/workout-native\/android\//,
  /^apps\/workout-native\/ios\//,
  /^apps\/workout-native\/plugins\//,
];

/**
 * Classifies changed files (from `git diff --name-only --no-renames`) into
 * whether they touch the native Android APK layer of `workout-native`.
 */
export function classifyNativeChanges(
  changedFiles: readonly string[]
): NativeReachabilityDecision {
  const nativeFiles = changedFiles.filter((file) =>
    isNativeLayerFile(normalizePath(file))
  );
  if (nativeFiles.length > 0) {
    return { kind: 'native-change', files: nativeFiles };
  }
  return {
    kind: 'js-or-non-native-only',
    changedFileCount: changedFiles.length,
  };
}

function isNativeLayerFile(file: string): boolean {
  return (
    NATIVE_EXACT_FILES.has(file) ||
    NATIVE_PATTERNS.some((pattern) => pattern.test(file))
  );
}

function normalizePath(file: string): string {
  return file.replace(/\\/g, '/').replace(/^\.\//, '');
}
