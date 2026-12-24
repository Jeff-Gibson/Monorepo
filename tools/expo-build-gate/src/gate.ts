import type { ExpoBuild } from './expo-check-run.ts';

/** Name of the always-reporting required PR check owned by this workflow. */
export const CHECK_RUN_NAME = 'expo-build-gate';

/** PR label that triggers the Expo GitHub App to build an Android preview APK. */
export const BUILD_LABEL = 'eas-build-android:preview';

const EXPO_GITHUB_SETTINGS_URL =
  'https://expo.dev/accounts/gibby9720/projects/workout-native/github';

export type LabelEvent = {
  action?: string;
  labelName?: string;
  labels?: readonly string[];
};

/**
 * Whether `eas-build-android:preview` is currently attached to the PR.
 */
export function isBuildLabelApplied(event: LabelEvent): boolean {
  if (event.action === 'labeled' && event.labelName === BUILD_LABEL) {
    return true;
  }
  if (event.action === 'unlabeled' && event.labelName === BUILD_LABEL) {
    return false;
  }
  return event.labels?.includes(BUILD_LABEL) ?? false;
}

export type CheckRunPayload = {
  name: typeof CHECK_RUN_NAME;
  status: 'in_progress' | 'completed';
  conclusion?: 'success' | 'failure';
  detailsUrl?: string;
  title: string;
  summary: string;
};

export type GateEvaluationInput =
  | {
      kind: 'not-native-reachable';
      changedFileCount: number;
      excludedFiles: string[];
    }
  | {
      kind: 'native-reachable';
      headSha: string;
      hasLabel: boolean;
      build: ExpoBuild | null;
    }
  | {
      kind: 'undetermined';
      reason: string;
    };

/**
 * Computes the exact `expo-build-gate` check-run payload.
 *
 * Build URLs live only in check-run details (`detailsUrl` and `summary`) — this
 * workflow never posts PR comments.
 */
export function evaluateGate(input: GateEvaluationInput): CheckRunPayload {
  if (input.kind === 'not-native-reachable') {
    const fileLabel = (count: number) =>
      `${count} ${count === 1 ? 'file' : 'files'}`;
    const excludedNote =
      input.excludedFiles.length > 0
        ? `It changes ${fileLabel(input.changedFileCount)}; ${input.excludedFiles.map((file) => `\`${file}\``).join(', ')} ${input.excludedFiles.length === 1 ? 'is' : 'are'} workspace workflow configuration that no build reads.`
        : `It changes ${fileLabel(input.changedFileCount)}.`;

    return {
      name: CHECK_RUN_NAME,
      status: 'completed',
      conclusion: 'success',
      title: 'No native-reachable change',
      summary: [
        '## Expo build gate: no build needed',
        '',
        'This pull request does not affect `workout-native` or its dependencies, so no Expo preview build is required.',
        '',
        excludedNote,
        '',
      ].join('\n'),
    };
  }

  if (input.kind === 'undetermined') {
    return {
      name: CHECK_RUN_NAME,
      status: 'completed',
      conclusion: 'failure',
      title: 'Could not determine affected projects',
      summary: [
        '## Expo build gate: failed',
        '',
        'The gate could not determine whether this pull request affects `workout-native`. Failing closed so a native change cannot bypass the build requirement.',
        '',
        '```text',
        input.reason,
        '```',
        '',
      ].join('\n'),
    };
  }

  const commit = `\`${input.headSha.slice(0, 12)}\``;
  const { build, hasLabel } = input;

  if (build?.state.kind === 'success') {
    return {
      name: CHECK_RUN_NAME,
      status: 'completed',
      conclusion: 'success',
      detailsUrl: build.url ?? undefined,
      title: 'Android preview build finished',
      summary: [
        '## Expo build gate: passed',
        '',
        `Expo finished an Android preview build for commit ${commit}.`,
        '',
        build.url
          ? `Build page: ${build.url}`
          : 'The Expo check run succeeded without exposing a build URL.',
        '',
      ].join('\n'),
    };
  }

  if (build?.state.kind === 'failure' || build?.state.kind === 'other') {
    const detail =
      build.state.kind === 'failure'
        ? `The Expo Android preview build for commit ${commit} finished with conclusion \`failure\`.`
        : `The Expo Android preview build for commit ${commit} ended as \`${build.state.conclusion}\`. Only a \`success\` build satisfies this check.`;

    return {
      name: CHECK_RUN_NAME,
      status: 'completed',
      conclusion: 'failure',
      detailsUrl: build.url ?? undefined,
      title: 'Android preview build failed',
      summary: [
        '## Expo build gate: failed',
        '',
        detail,
        '',
        ...(build.url ? [`Build page: ${build.url}`, ''] : []),
        `To request a new build, push a new commit, or remove the \`${BUILD_LABEL}\` label and apply it again.`,
        '',
      ].join('\n'),
    };
  }

  if (build?.state.kind === 'pending') {
    return {
      name: CHECK_RUN_NAME,
      status: 'in_progress',
      detailsUrl: build.url ?? undefined,
      title: 'Waiting for Expo Android preview build',
      summary: [
        '## Expo build gate: waiting for build',
        '',
        `An Expo Android preview build for commit ${commit} is currently running or queued.`,
        '',
        ...(build.url ? [`Build page: ${build.url}`, ''] : []),
        'Builds queue at low priority on the Expo free plan, so waits of 90+ minutes are possible at peak times. This check will update automatically when Expo completes.',
        '',
      ].join('\n'),
    };
  }

  if (hasLabel) {
    return {
      name: CHECK_RUN_NAME,
      status: 'in_progress',
      title: 'Waiting for Expo GitHub App',
      summary: [
        '## Expo build gate: waiting for Expo build',
        '',
        `The \`${BUILD_LABEL}\` label is applied, and the gate is waiting for the Expo GitHub App to start a build for commit ${commit}.`,
        '',
        'If no build starts within a few minutes, check:',
        '',
        `- The Expo GitHub App is installed and linked to \`apps/workout-native\`: ${EXPO_GITHUB_SETTINGS_URL}`,
        `- The \`preview\` profile in \`apps/workout-native/eas.json\` declares \`android.image\`.`,
        '- The monthly Expo free-plan quota (15 Android builds/month) has not been exhausted.',
        '',
      ].join('\n'),
    };
  }

  return {
    name: CHECK_RUN_NAME,
    status: 'in_progress',
    title: `Apply ${BUILD_LABEL} label to build`,
    summary: [
      '## Expo build gate: build required',
      '',
      `This pull request changes files that reach \`workout-native\`, so commit ${commit} needs a finished Expo Android preview build before merging.`,
      '',
      `**Apply the \`${BUILD_LABEL}\` label to this pull request when it is merge-ready.**`,
      '',
      '- Free tier: 15 Android builds/month, low-priority queue (90+ minute waits at peak times).',
      '- Remove the label while iterating — every push under the label triggers a new build.',
      '- No automatic builds run on `main`; the PR-approved build is the auditable merge artifact.',
      '',
    ].join('\n'),
  };
}

export type ExistingCheckRun = {
  id: number;
  name?: string;
  status?: string;
  app?: { slug?: string | null } | null;
};

export type CheckRunWriteAction =
  { method: 'POST' } | { method: 'PATCH'; checkRunId: number };

/**
 * Updates the latest `github-actions`-owned `expo-build-gate` check run in
 * place when possible, or creates a new check run when none exists or when
 * transitioning a completed check run back to `in_progress`.
 */
export function selectCheckRunWriteAction(
  existingCheckRuns: readonly ExistingCheckRun[],
  nextStatus: CheckRunPayload['status']
): CheckRunWriteAction {
  const ownRuns = existingCheckRuns
    .filter(
      (run) =>
        run.name === CHECK_RUN_NAME &&
        (run.app?.slug === 'github-actions' || run.app?.slug == null)
    )
    .sort((a, b) => b.id - a.id);

  const latest = ownRuns[0];
  if (!latest) {
    return { method: 'POST' };
  }
  if (latest.status === 'completed' && nextStatus === 'in_progress') {
    return { method: 'POST' };
  }
  return { method: 'PATCH', checkRunId: latest.id };
}
