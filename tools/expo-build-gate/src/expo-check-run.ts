export type ExpoBuildState =
  | { kind: 'pending' }
  | { kind: 'success' }
  | { kind: 'failure' }
  | { kind: 'other'; conclusion: string };

export type ExpoBuild = {
  buildId: string | null;
  state: ExpoBuildState;
  url: string | null;
};

const BUILD_UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const ANDROID_PREVIEW_NAME_WITH_UUID = new RegExp(
  ` - Android - preview \\((${BUILD_UUID})\\)$`,
  'i'
);
const BUILD_URL_PATTERN = new RegExp(
  `https://expo\\.dev/[^\\s<>"'\`\\])]*?/builds/(${BUILD_UUID})(?:\\?[^\\s<>"'\`\\])]*)?`,
  'i'
);
const EXPO_ACCOUNT = 'gibby9720';
const EXPO_PROJECT = 'workout-native';
const OWN_CHECK_RUN_NAME = 'expo-build-gate';

type CheckRunRecord = Record<string, unknown>;

/**
 * Finds the latest Expo GitHub App check run representing an Android preview
 * build for a commit.
 *
 * Returns null if the Expo GitHub App has not reported a matching check run.
 * Always ignores our own `expo-build-gate` check run.
 */
export function readExpoPreviewBuild(checkRuns: unknown): ExpoBuild | null {
  if (!Array.isArray(checkRuns)) {
    return null;
  }

  const candidates = checkRuns
    .map((entry) => asRecord(entry))
    .filter((checkRun) => isAndroidPreviewExpoCheckRun(checkRun));

  if (candidates.length === 0) {
    return null;
  }

  const ownedByExpo = candidates.filter((checkRun) =>
    isOwnedByApp(checkRun, 'expo')
  );
  const chosen = pickLatest(ownedByExpo.length > 0 ? ownedByExpo : candidates);
  const buildUrlMatch = findBuildUrlAndId(chosen);
  const nameUuidMatch = ANDROID_PREVIEW_NAME_WITH_UUID.exec(
    String(chosen.name ?? '')
  );
  const buildId = buildUrlMatch?.buildId ?? nameUuidMatch?.[1] ?? null;
  const url =
    buildUrlMatch?.url ??
    (buildId
      ? `https://expo.dev/accounts/${EXPO_ACCOUNT}/projects/${EXPO_PROJECT}/builds/${buildId}`
      : readSafeExpoUrl(chosen.details_url));

  return {
    buildId,
    state: readState(chosen),
    url,
  };
}

function isAndroidPreviewExpoCheckRun(checkRun: CheckRunRecord): boolean {
  const name = String(checkRun.name ?? '');
  if (name === OWN_CHECK_RUN_NAME) {
    return false;
  }

  if (ANDROID_PREVIEW_NAME_WITH_UUID.test(name)) {
    return true;
  }

  const normalizedName = name.toLowerCase();
  const mentionsAndroidPreview =
    normalizedName.includes('android') && normalizedName.includes('preview');
  if (!mentionsAndroidPreview) {
    return false;
  }

  // Require either Expo GitHub App ownership or an expo.dev build URL so an
  // unrelated CI job mentioning "android" and "preview" cannot spoof the gate.
  return isOwnedByApp(checkRun, 'expo') || findBuildUrlAndId(checkRun) !== null;
}

function findBuildUrlAndId(
  checkRun: CheckRunRecord
): { url: string; buildId: string } | null {
  const output = asRecord(checkRun.output);
  for (const field of [checkRun.details_url, output.text, output.summary]) {
    if (typeof field !== 'string') {
      continue;
    }
    const match = BUILD_URL_PATTERN.exec(field);
    if (match?.[0] && match[1]) {
      return { url: match[0], buildId: match[1] };
    }
  }
  return null;
}

function readSafeExpoUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  return /^https:\/\/expo\.dev\//i.test(value) ? value : null;
}

function asRecord(value: unknown): CheckRunRecord {
  return typeof value === 'object' && value !== null
    ? (value as CheckRunRecord)
    : {};
}

function isOwnedByApp(checkRun: CheckRunRecord, appSlug: string): boolean {
  const app = checkRun.app;
  return (
    typeof app === 'object' &&
    app !== null &&
    (app as CheckRunRecord).slug === appSlug
  );
}

function pickLatest(candidates: CheckRunRecord[]): CheckRunRecord {
  return candidates.reduce((newest, candidate) =>
    readTimestamp(candidate.started_at) > readTimestamp(newest.started_at)
      ? candidate
      : newest
  );
}

function readTimestamp(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function readState(checkRun: CheckRunRecord): ExpoBuildState {
  if (checkRun.status !== 'completed') {
    return { kind: 'pending' };
  }
  const conclusion =
    typeof checkRun.conclusion === 'string' ? checkRun.conclusion : 'unknown';
  if (conclusion === 'success') {
    return { kind: 'success' };
  }
  if (conclusion === 'failure') {
    return { kind: 'failure' };
  }
  return { kind: 'other', conclusion };
}
