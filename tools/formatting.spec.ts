import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const workspaceRoot = resolve(import.meta.dirname, '..');

describe('Prettier Formatting & Enforcement Layers (JEF-11)', () => {
  it('configures Prettier at the workspace root with .prettierrc and .prettierignore covering build outputs, Nx cache, SQLite databases, and package manager artifacts', () => {
    const prettierrcPath = resolve(workspaceRoot, '.prettierrc');
    expect(existsSync(prettierrcPath)).toBe(true);

    const prettierrc = JSON.parse(
      readFileSync(prettierrcPath, 'utf8')
    ) as Record<string, unknown>;
    expect(prettierrc.singleQuote).toBe(true);
    expect(prettierrc.semi).toBe(true);
    expect(prettierrc.tabWidth).toBe(2);

    const prettierignorePath = resolve(workspaceRoot, '.prettierignore');
    expect(existsSync(prettierignorePath)).toBe(true);

    const ignoreLines = readFileSync(prettierignorePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

    expect(ignoreLines).toContain('dist');
    expect(ignoreLines).toContain('coverage');
    expect(ignoreLines).toContain('.nx');
    expect(ignoreLines).toContain('node_modules');
    expect(ignoreLines).toContain('pnpm-lock.yaml');
    expect(ignoreLines.some((line) => line.includes('.sqlite'))).toBe(true);
  });

  it('commits shared editor settings (.editorconfig, .vscode/settings.json, and .vscode/extensions.json) for automatic Prettier format-on-save', () => {
    const editorconfigPath = resolve(workspaceRoot, '.editorconfig');
    expect(existsSync(editorconfigPath)).toBe(true);
    const editorconfig = readFileSync(editorconfigPath, 'utf8');
    expect(editorconfig).toMatch(/root\s*=\s*true/);
    expect(editorconfig).toMatch(/indent_style\s*=\s*space/);
    expect(editorconfig).toMatch(/indent_size\s*=\s*2/);
    expect(editorconfig).toMatch(/charset\s*=\s*utf-8/);
    expect(editorconfig).toMatch(/insert_final_newline\s*=\s*true/);

    const vscodeSettingsPath = resolve(workspaceRoot, '.vscode/settings.json');
    expect(existsSync(vscodeSettingsPath)).toBe(true);
    const vscodeSettings = JSON.parse(
      readFileSync(vscodeSettingsPath, 'utf8')
    ) as Record<string, unknown>;
    expect(vscodeSettings['editor.formatOnSave']).toBe(true);
    expect(vscodeSettings['editor.defaultFormatter']).toBe(
      'esbenp.prettier-vscode'
    );

    const vscodeExtensionsPath = resolve(
      workspaceRoot,
      '.vscode/extensions.json'
    );
    expect(existsSync(vscodeExtensionsPath)).toBe(true);
    const vscodeExtensions = JSON.parse(
      readFileSync(vscodeExtensionsPath, 'utf8')
    ) as { recommendations?: string[] };
    expect(vscodeExtensions.recommendations).toContain(
      'esbenp.prettier-vscode'
    );
  });

  it('configures a pre-commit hook via husky and lint-staged to format staged files with Prettier automatically on git commit', () => {
    const pkgJsonPath = resolve(workspaceRoot, 'package.json');
    const pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf8')) as {
      scripts?: Record<string, string>;
      devDependencies?: Record<string, string>;
      'lint-staged'?: Record<string, string | string[]>;
    };

    expect(pkgJson.devDependencies?.prettier).toBeDefined();
    expect(pkgJson.devDependencies?.husky).toBeDefined();
    expect(pkgJson.devDependencies?.['lint-staged']).toBeDefined();
    expect(pkgJson.scripts?.prepare).toContain('husky');

    const lintStagedConfig = pkgJson['lint-staged'];
    expect(lintStagedConfig).toBeDefined();
    const lintStagedCommands = Object.values(lintStagedConfig ?? {}).flat();
    expect(
      lintStagedCommands.some((cmd) => cmd.includes('prettier --write'))
    ).toBe(true);

    const preCommitHookPath = resolve(workspaceRoot, '.husky/pre-commit');
    expect(existsSync(preCommitHookPath)).toBe(true);
    const preCommitHook = readFileSync(preCommitHookPath, 'utf8');
    expect(preCommitHook).toContain('lint-staged');
  });

  it('verifies all tracked workspace files conform to Prettier formatting via nx format:check', () => {
    expect(() =>
      execSync('pnpm nx format:check --all', {
        cwd: workspaceRoot,
        stdio: 'pipe',
      })
    ).not.toThrow();
  });
});
