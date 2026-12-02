import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface ProjectMeta {
  readonly name: string;
  readonly packageName: string;
  readonly root: string;
  readonly sourceRoot: string;
  readonly tags: readonly string[];
  readonly scopeTag: string | null;
  readonly typeTag: string | null;
}

const ALLOWED_TYPE_DEPENDENCIES: Readonly<Record<string, readonly string[]>> = {
  'type:domain': ['type:domain'],
  'type:data-access': ['type:domain', 'type:data-access'],
  'type:app': ['type:domain', 'type:data-access', 'type:app'],
  'type:e2e': ['type:domain', 'type:data-access', 'type:app', 'type:e2e'],
};

const FORBIDDEN_DOMAIN_IMPORTS = [
  'react',
  'react-dom',
  'react-native',
  'expo',
  'node:sqlite',
  'better-sqlite3',
  'sqlite3',
];

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

function extractImports(content: string): string[] {
  const imports: string[] = [];
  const regex =
    /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const specifier = match[1] ?? match[2];
    if (specifier) {
      imports.push(specifier);
    }
  }
  return imports;
}

function loadWorkspaceProjects(workspaceRoot: string): ProjectMeta[] {
  const projectDirs = [
    'packages/workout-domain',
    'packages/workout-data-access',
    'apps/workout-mobile',
    'apps/workout-mobile-e2e',
  ];

  return projectDirs.map((relDir) => {
    const absDir = resolve(workspaceRoot, relDir);
    const projectJson = JSON.parse(
      readFileSync(join(absDir, 'project.json'), 'utf8')
    ) as { name: string; sourceRoot: string; tags?: string[] };
    const packageJson = JSON.parse(
      readFileSync(join(absDir, 'package.json'), 'utf8')
    ) as { name: string };
    const tags = projectJson.tags ?? [];
    const scopeTag = tags.find((t) => t.startsWith('scope:')) ?? null;
    const typeTag = tags.find((t) => t.startsWith('type:')) ?? null;

    return {
      name: projectJson.name,
      packageName: packageJson.name,
      root: absDir,
      sourceRoot: resolve(workspaceRoot, projectJson.sourceRoot),
      tags,
      scopeTag,
      typeTag,
    };
  });
}

export function checkModuleBoundaries(
  workspaceRoot: string,
  targetProjectName?: string
): {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly checkedProjects: readonly string[];
} {
  const projects = loadWorkspaceProjects(workspaceRoot);
  const projectByPackageName = new Map<string, ProjectMeta>();
  for (const p of projects) {
    projectByPackageName.set(p.packageName, p);
  }

  const projectsToCheck = targetProjectName
    ? projects.filter((p) => p.name === targetProjectName)
    : projects;

  const errors: string[] = [];

  if (targetProjectName && projectsToCheck.length === 0) {
    errors.push(`Unknown workspace project "${targetProjectName}".`);
  }

  for (const project of projectsToCheck) {
    if (!project.scopeTag || !project.typeTag) {
      errors.push(
        `Project "${project.name}" is missing required scope:* or type:* tags in project.json.`
      );
      continue;
    }

    const allowedTargetTypes = ALLOWED_TYPE_DEPENDENCIES[project.typeTag] ?? [];
    const files = collectSourceFiles(project.sourceRoot);

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      const specifiers = extractImports(content);

      for (const specifier of specifiers) {
        if (
          project.typeTag === 'type:domain' &&
          FORBIDDEN_DOMAIN_IMPORTS.some(
            (forbidden) =>
              specifier === forbidden || specifier.startsWith(`${forbidden}/`)
          )
        ) {
          errors.push(
            `[${project.name}] Forbidden framework/database import "${specifier}" in domain file ${file}. type:domain must remain pure TypeScript.`
          );
        }

        for (const [pkgName, depProject] of projectByPackageName.entries()) {
          if (
            specifier === pkgName ||
            specifier.startsWith(`${pkgName}/`)
          ) {
            if (depProject.scopeTag !== project.scopeTag) {
              errors.push(
                `[${project.name}] Scope boundary violation in ${file}: "${project.scopeTag}" cannot depend on "${depProject.scopeTag}" (${pkgName}).`
              );
            }
            if (
              depProject.typeTag &&
              !allowedTargetTypes.includes(depProject.typeTag)
            ) {
              errors.push(
                `[${project.name}] Module type boundary violation in ${file}: "${project.typeTag}" cannot depend on "${depProject.typeTag}" (${pkgName}).`
              );
            }
          }
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    checkedProjects: projectsToCheck.map((p) => p.name),
  };
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]).endsWith('check-module-boundaries.mts');

if (isMain) {
  const targetProject = process.argv[2];
  const result = checkModuleBoundaries(process.cwd(), targetProject);
  if (!result.valid) {
    for (const err of result.errors) {
      console.error(err);
    }
    process.exit(1);
  }
  console.log(
    `Module boundaries verified (${targetProject ?? 'all projects'}).`
  );
}
