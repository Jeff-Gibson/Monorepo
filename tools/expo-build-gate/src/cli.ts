import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import {
  classifyAffectedProjects,
  partitionSharedGlobals,
  readSharedGlobalFiles,
} from './affected.ts';
import { readExpoPreviewBuild } from './expo-check-run.ts';
import {
  CHECK_RUN_NAME,
  evaluateGate,
  isBuildLabelApplied,
  selectCheckRunWriteAction,
  type CheckRunPayload,
  type ExistingCheckRun,
} from './gate.ts';

type PullRequestPayload = {
  action?: string;
  label?: { name?: string };
  pull_request?: {
    base?: { sha?: string };
    head?: { sha?: string };
    labels?: Array<{ name?: string }>;
  };
};

type CheckRunEventPayload = {
  action?: string;
  check_run?: {
    name?: string;
    head_sha?: string;
  };
};

async function main(): Promise<void> {
  const eventName = requireEnv('GITHUB_EVENT_NAME');
  const eventPath = requireEnv('GITHUB_EVENT_PATH');
  const repository = requireEnv('GITHUB_REPOSITORY');
  const token = requireEnv('GITHUB_TOKEN');
  const event = JSON.parse(readFileSync(eventPath, 'utf8')) as unknown;

  if (eventName === 'pull_request') {
    await handlePullRequestEvent(
      event as PullRequestPayload,
      repository,
      token
    );
    return;
  }

  if (eventName === 'check_run') {
    await handleCheckRunEvent(event as CheckRunEventPayload, repository, token);
    return;
  }

  throw new Error(`Unsupported GITHUB_EVENT_NAME: ${eventName}`);
}

async function handlePullRequestEvent(
  event: PullRequestPayload,
  repository: string,
  token: string
): Promise<void> {
  const baseSha = process.env.NX_BASE || event.pull_request?.base?.sha;
  const headSha = process.env.NX_HEAD || event.pull_request?.head?.sha;
  if (!headSha) {
    throw new Error('Missing pull request head SHA.');
  }

  const checkRuns = await listCheckRuns(repository, headSha, token);

  let evaluation: CheckRunPayload;
  if (!baseSha) {
    evaluation = evaluateGate({
      kind: 'undetermined',
      reason: 'Missing pull request base SHA.',
    });
  } else {
    const affected = evaluateNativeReachability(baseSha, headSha);
    if (affected.kind === 'undetermined') {
      evaluation = evaluateGate({
        kind: 'undetermined',
        reason: affected.reason,
      });
    } else if (affected.kind === 'not-affected') {
      evaluation = evaluateGate({
        kind: 'not-native-reachable',
        changedFileCount: affected.changedFileCount,
        excludedFiles: affected.excludedFiles,
      });
    } else {
      const hasLabel = isBuildLabelApplied({
        action: event.action,
        labelName: event.label?.name,
        labels: (event.pull_request?.labels ?? [])
          .map((label) => label.name)
          .filter((name): name is string => typeof name === 'string'),
      });
      evaluation = evaluateGate({
        kind: 'native-reachable',
        headSha,
        hasLabel,
        build: readExpoPreviewBuild(checkRuns),
      });
    }
  }

  await publishCheckRun(repository, headSha, token, checkRuns, evaluation);
  writeStepSummary(evaluation.summary);
}

async function handleCheckRunEvent(
  event: CheckRunEventPayload,
  repository: string,
  token: string
): Promise<void> {
  const headSha = event.check_run?.head_sha;
  if (!headSha) {
    throw new Error('Missing check_run.head_sha.');
  }

  const checkRuns = await listCheckRuns(repository, headSha, token);
  const existingGateRun = checkRuns.find((run) => run.name === CHECK_RUN_NAME);
  if (!existingGateRun) {
    console.log(
      `No existing ${CHECK_RUN_NAME} check run on ${headSha}; skipping.`
    );
    return;
  }

  const build = readExpoPreviewBuild(checkRuns);
  if (!build) {
    console.log(
      `No matching Expo Android preview build check run on ${headSha}; skipping.`
    );
    return;
  }

  // Only an existing pending or previously evaluated build check gets updated
  // here; label presence is re-evaluated on pull_request events.
  const evaluation = evaluateGate({
    kind: 'native-reachable',
    headSha,
    hasLabel: true,
    build,
  });

  await publishCheckRun(repository, headSha, token, checkRuns, evaluation);
  writeStepSummary(evaluation.summary);
}

function loadSharedGlobalFiles(): string[] {
  try {
    return readSharedGlobalFiles(readFileSync('nx.json', 'utf8'));
  } catch {
    return [];
  }
}

function evaluateNativeReachability(
  baseSha: string,
  headSha: string
):
  | { kind: 'affected' }
  | {
      kind: 'not-affected';
      changedFileCount: number;
      excludedFiles: string[];
    }
  | { kind: 'undetermined'; reason: string } {
  let diffStdout: string;
  try {
    diffStdout = execFileSync(
      'git',
      ['diff', '--name-only', `${baseSha}...${headSha}`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } catch (err) {
    return {
      kind: 'undetermined',
      reason: `git diff failed: ${(err as Error).message}`,
    };
  }

  const changedFiles = diffStdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const sharedGlobalFiles = loadSharedGlobalFiles();

  const { relevantFiles, excludedFiles } = partitionSharedGlobals(
    changedFiles,
    sharedGlobalFiles
  );

  if (relevantFiles.length === 0) {
    return {
      kind: 'not-affected',
      changedFileCount: changedFiles.length,
      excludedFiles,
    };
  }

  let nxStdout: string;
  try {
    nxStdout = execFileSync(
      'pnpm',
      [
        'exec',
        'nx',
        'show',
        'projects',
        '--affected',
        `--files=${relevantFiles.join(',')}`,
        '--json',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } catch (err) {
    return {
      kind: 'undetermined',
      reason: `nx show projects --affected failed: ${(err as Error).message}`,
    };
  }

  const decision = classifyAffectedProjects(nxStdout);
  if (decision.kind === 'undetermined') {
    return decision;
  }
  if (decision.kind === 'not-affected') {
    return {
      kind: 'not-affected',
      changedFileCount: changedFiles.length,
      excludedFiles,
    };
  }
  return { kind: 'affected' };
}

async function listCheckRuns(
  repository: string,
  ref: string,
  token: string
): Promise<ExistingCheckRun[]> {
  const results: ExistingCheckRun[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const response = await githubFetch(
      `/repos/${repository}/commits/${ref}/check-runs?per_page=100&page=${page}`,
      token
    );
    const data = (await response.json()) as {
      check_runs?: ExistingCheckRun[];
      total_count?: number;
    };
    const batch = Array.isArray(data.check_runs) ? data.check_runs : [];
    results.push(...batch);
    if (batch.length < 100 || results.length >= (data.total_count ?? 0)) {
      break;
    }
  }
  return results;
}

async function publishCheckRun(
  repository: string,
  headSha: string,
  token: string,
  existingCheckRuns: ExistingCheckRun[],
  payload: CheckRunPayload
): Promise<void> {
  const action = selectCheckRunWriteAction(existingCheckRuns, payload.status);
  const body: Record<string, unknown> = {
    name: payload.name,
    status: payload.status,
    output: {
      title: payload.title,
      summary: payload.summary,
    },
  };
  if (payload.status === 'completed') {
    body.conclusion = payload.conclusion;
    body.completed_at = new Date().toISOString();
  }
  if (payload.detailsUrl) {
    body.details_url = payload.detailsUrl;
  }

  if (action.method === 'PATCH') {
    await githubFetch(
      `/repos/${repository}/check-runs/${action.checkRunId}`,
      token,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      }
    );
    return;
  }

  await githubFetch(`/repos/${repository}/check-runs`, token, {
    method: 'POST',
    body: JSON.stringify({
      ...body,
      head_sha: headSha,
    }),
  });
}

async function githubFetch(
  apiPath: string,
  token: string,
  init: RequestInit = {}
): Promise<Response> {
  const baseUrl = process.env.GITHUB_API_URL || 'https://api.github.com';
  const response = await fetch(`${baseUrl}${apiPath}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `GitHub API ${init.method ?? 'GET'} ${apiPath} failed (${response.status}): ${text}`
    );
  }
  return response;
}

function writeStepSummary(markdown: string): void {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    appendFileSync(summaryPath, `${markdown}\n`, 'utf8');
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

await main();
