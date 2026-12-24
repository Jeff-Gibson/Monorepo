import { describe, expect, it } from 'vitest';

// The app's tsconfig (expo/tsconfig.base) deliberately keeps @types/node out of
// the React Native program, matching workout-repositories.spec.ts. Vitest runs
// this spec in Node, so dynamically import the Node builtins untyped and pin
// only the surface this guard uses.
interface NodeChildProcess {
  execFileSync(
    file: string,
    args: string[],
    options: {
      cwd: string;
      encoding: 'utf8';
      stdio: ['ignore', 'pipe', 'ignore'];
    }
  ): string;
}

interface NodeFs {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}

interface NodePath {
  dirname(p: string): string;
  join(...paths: string[]): string;
  resolve(...paths: string[]): string;
}

interface NodeUrl {
  fileURLToPath(url: string): string;
}

type AppConfig = {
  expo?: {
    version?: unknown;
    android?: {
      versionCode?: unknown;
    };
  };
};

type EasConfig = {
  cli?: {
    appVersionSource?: unknown;
  };
  build?: {
    preview?: {
      android?: {
        image?: unknown;
      };
    };
  };
};

function readVersionInfo(config: AppConfig): {
  version: string;
  versionCode: number;
} {
  const version = config.expo?.version;
  const versionCode = config.expo?.android?.versionCode;
  if (typeof version !== 'string' || version.trim().length === 0) {
    throw new Error('app.json must define a non-empty expo.version string.');
  }
  if (
    typeof versionCode !== 'number' ||
    !Number.isInteger(versionCode) ||
    versionCode < 1
  ) {
    throw new Error(
      'app.json must define expo.android.versionCode as a positive integer.'
    );
  }
  return { version, versionCode };
}

function checkVersionCodeMonotonicity(
  current: AppConfig,
  base: AppConfig | null
): { ok: true } | { ok: false; reason: string } {
  let currentInfo: { version: string; versionCode: number };
  try {
    currentInfo = readVersionInfo(current);
  } catch (err) {
    return { ok: false, reason: (err as Error).message };
  }

  const baseVersion = base?.expo?.version;
  const baseVersionCode = base?.expo?.android?.versionCode;
  if (
    typeof baseVersionCode !== 'number' ||
    !Number.isInteger(baseVersionCode)
  ) {
    return { ok: true };
  }

  if (currentInfo.versionCode < baseVersionCode) {
    return {
      ok: false,
      reason: `expo.android.versionCode regressed from ${baseVersionCode} to ${currentInfo.versionCode}. It must be strictly monotonic.`,
    };
  }

  if (
    typeof baseVersion === 'string' &&
    currentInfo.version !== baseVersion &&
    currentInfo.versionCode <= baseVersionCode
  ) {
    return {
      ok: false,
      reason: `expo.version changed from ${baseVersion} to ${currentInfo.version} without bumping expo.android.versionCode (still ${currentInfo.versionCode}).`,
    };
  }

  return { ok: true };
}

async function loadNodeHelpers() {
  const [{ execFileSync }, { readFileSync }, path, { fileURLToPath }] =
    (await Promise.all([
      import('node:child_process' as string),
      import('node:fs' as string),
      import('node:path' as string),
      import('node:url' as string),
    ])) as unknown as [NodeChildProcess, NodeFs, NodePath, NodeUrl];
  const appDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(appDir, '..', '..');
  return { execFileSync, readFileSync, path, appDir, repoRoot };
}

async function readBaseAppConfig(): Promise<AppConfig | null> {
  const { execFileSync, repoRoot } = await loadNodeHelpers();
  const envBase = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env?.NX_BASE;
  const candidates = [envBase, 'origin/main', 'main'].filter(
    (ref): ref is string => typeof ref === 'string' && ref.length > 0
  );

  for (const ref of candidates) {
    if (/^0+$/.test(ref)) {
      continue;
    }
    try {
      const content = execFileSync(
        'git',
        ['show', `${ref}:apps/workout-native/app.json`],
        { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
      );
      return JSON.parse(content) as AppConfig;
    } catch {
      // Ref may not exist in shallow clones or before main has the file.
    }
  }
  return null;
}

async function readLocalConfigs(): Promise<{
  appConfig: AppConfig;
  easConfig: EasConfig;
}> {
  const { readFileSync, path, appDir } = await loadNodeHelpers();
  return {
    appConfig: JSON.parse(
      readFileSync(path.join(appDir, 'app.json'), 'utf8')
    ) as AppConfig,
    easConfig: JSON.parse(
      readFileSync(path.join(appDir, 'eas.json'), 'utf8')
    ) as EasConfig,
  };
}

describe('workout-native versioning and EAS config', () => {
  it('keeps cli.appVersionSource set to local', async () => {
    const { easConfig } = await readLocalConfigs();
    expect(easConfig.cli?.appVersionSource).toBe('local');
  });

  it('declares build.preview.android.image for Expo GitHub App builds', async () => {
    const { easConfig } = await readLocalConfigs();
    expect(typeof easConfig.build?.preview?.android?.image).toBe('string');
    expect(
      (easConfig.build?.preview?.android?.image as string).trim()
    ).not.toBe('');
  });

  it('defines expo.android.versionCode as a positive integer', async () => {
    const { appConfig } = await readLocalConfigs();
    const info = readVersionInfo(appConfig);
    expect(info.versionCode).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(info.versionCode)).toBe(true);
  });

  it('keeps expo.android.versionCode monotonic and bumped with expo.version', async () => {
    const { appConfig } = await readLocalConfigs();
    const result = checkVersionCodeMonotonicity(
      appConfig,
      await readBaseAppConfig()
    );
    expect(result).toEqual({ ok: true });
  });

  describe('checkVersionCodeMonotonicity', () => {
    it('allows initial versionCode introduction when base has none', () => {
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.1.2', android: { versionCode: 1 } } },
          { expo: { version: '0.1.2', android: {} } }
        )
      ).toEqual({ ok: true });
    });

    it('rejects missing or non-integer versionCode', () => {
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.1.2', android: {} } },
          null
        ).ok
      ).toBe(false);
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.1.2', android: { versionCode: 1.5 } } },
          null
        ).ok
      ).toBe(false);
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.1.2', android: { versionCode: 0 } } },
          null
        ).ok
      ).toBe(false);
    });

    it('allows unchanged version and versionCode', () => {
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.1.2', android: { versionCode: 3 } } },
          { expo: { version: '0.1.2', android: { versionCode: 3 } } }
        )
      ).toEqual({ ok: true });
    });

    it('allows versionCode bump without version bump', () => {
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.1.2', android: { versionCode: 4 } } },
          { expo: { version: '0.1.2', android: { versionCode: 3 } } }
        )
      ).toEqual({ ok: true });
    });

    it('rejects versionCode regression', () => {
      const result = checkVersionCodeMonotonicity(
        { expo: { version: '0.1.2', android: { versionCode: 2 } } },
        { expo: { version: '0.1.2', android: { versionCode: 3 } } }
      );
      expect(result.ok).toBe(false);
    });

    it('rejects version bump without versionCode bump', () => {
      const result = checkVersionCodeMonotonicity(
        { expo: { version: '0.2.0', android: { versionCode: 3 } } },
        { expo: { version: '0.1.2', android: { versionCode: 3 } } }
      );
      expect(result.ok).toBe(false);
    });

    it('allows version bump when versionCode also bumps', () => {
      expect(
        checkVersionCodeMonotonicity(
          { expo: { version: '0.2.0', android: { versionCode: 4 } } },
          { expo: { version: '0.1.2', android: { versionCode: 3 } } }
        )
      ).toEqual({ ok: true });
    });
  });
});
