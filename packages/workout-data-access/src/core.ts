/**
 * Metro-bundleable entry (`@monorepo/workout-data-access/core`): the full
 * driver-injected surface with zero Node built-in imports. React Native
 * apps import from here and supply their own SqliteDriver —
 * apps/workout-native wraps expo-sqlite. The node:sqlite driver stays
 * behind the package's main entry (`./index.ts`), which Metro must never
 * resolve: `node:` schemes have no Metro resolver (JEF-17's first EAS
 * build failed bundling on exactly that).
 */
export * from './contracts';
export * from './sqlite-database';
export * from './sqlite-exercise-repository';
export * from './sqlite-equipment-profile-repository';
export * from './sqlite-mesocycle-repository';
export * from './seed-example-mesocycle';
