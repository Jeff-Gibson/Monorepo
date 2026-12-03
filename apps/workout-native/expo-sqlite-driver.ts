import * as SQLite from 'expo-sqlite';
import {
  SqliteDriver,
  SqliteStatement,
} from '@monorepo/workout-data-access/core';

/**
 * Adapts expo-sqlite's synchronous API to the repository seam's SqliteDriver
 * port (per ADR 0001's adapter swap and ADR 0002's phone-first foundation).
 * The port's sync prepare/exec semantics keep the tested repository layer
 * unchanged from the node:sqlite default driver; on-device catalog queries
 * are small and bounded, so JavaScript-thread cost stays negligible.
 */
export function createExpoSqliteDriver(databaseName: string): SqliteDriver {
  const db = SQLite.openDatabaseSync(databaseName);

  return {
    exec: (sql) => db.execSync(sql),

    // One-shot statements: every call compiles, executes, consumes the
    // result, and finalizes deterministically rather than relying on
    // garbage-collection finalizers on the device. Every repository call
    // site prepares and uses a statement once, so this matches actual
    // usage.
    //
    // Consuming the result inside the try — BEFORE finalizeSync — is the
    // load-bearing detail: expo-sqlite's execute result borrows the
    // statement's cursor, so reading it after finalization throws
    // "Access to closed resource" (the 0.1.1 on-device boot failure: the
    // 90 seeded insert runs were fine, but the first read — the Equipment
    // Profile ensure-by-id SELECT — died and the app booted to
    // "Storage unavailable").
    prepare: (sql): SqliteStatement => {
      const consumeOnce = <T>(
        params: unknown[],
        consume: (result: SQLite.SQLiteExecuteSyncResult<unknown>) => T
      ): T => {
        const statement = db.prepareSync(sql);
        try {
          // The port carries unknown[]; the repositories only ever pass
          // string / number / null / boolean values, which SQLiteBindValue
          // accepts.
          const result =
            params.length === 0
              ? statement.executeSync()
              : statement.executeSync(params as SQLite.SQLiteBindValue[]);
          return consume(result);
        } finally {
          statement.finalizeSync();
        }
      };

      return {
        all: (...params) =>
          consumeOnce(params, (result) => result.getAllSync()),
        get: (...params) =>
          consumeOnce(params, (result) => result.getFirstSync()),
        run: (...params) => {
          consumeOnce(params, () => undefined);
        },
      };
    },

    close: () => db.closeSync(),
  };
}
