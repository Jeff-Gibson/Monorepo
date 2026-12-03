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

    // One-shot statements: every call compiles, executes, and finalizes
    // deterministically rather than relying on garbage-collection finalizers
    // on the device. Every repository call site prepares and uses a
    // statement once, so this matches actual usage.
    prepare: (sql): SqliteStatement => {
      const executeOnce = (
        params: unknown[]
      ): SQLite.SQLiteExecuteSyncResult<unknown> => {
        const statement = db.prepareSync(sql);
        try {
          // The port carries unknown[]; the repositories only ever pass
          // string / number / null / boolean values, which SQLiteBindValue
          // accepts.
          return params.length === 0
            ? statement.executeSync()
            : statement.executeSync(params as SQLite.SQLiteBindValue[]);
        } finally {
          statement.finalizeSync();
        }
      };

      return {
        all: (...params) => executeOnce(params).getAllSync(),
        get: (...params) => executeOnce(params).getFirstSync(),
        run: (...params) => {
          executeOnce(params);
        },
      };
    },

    close: () => db.closeSync(),
  };
}
