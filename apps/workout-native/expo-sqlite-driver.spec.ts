import { describe, expect, it, vi } from 'vitest';
import { createSqliteWorkoutDatabaseFromDriver } from '@monorepo/workout-data-access/core';
import { createExpoSqliteDriver } from './expo-sqlite-driver';

// expo-sqlite's native module only runs on a device, so CI verifies the
// adapter through a fake that reproduces the semantics that matter: the
// execute result borrows the statement's cursor, so consuming it after
// finalizeSync throws "Access to closed resource" — exactly the 0.1.1
// on-device boot failure. vitest replaces the real module entirely, so
// nothing here needs React Native or a device.
const fake = vi.hoisted(() => ({
  openedNames: [] as string[],
  execSql: [] as string[],
  preparedSql: [] as string[],
  prepareCount: 0,
  executeCount: 0,
  finalizeCount: 0,
  closed: false,
  cannedRows: [{ id: 'canned-row' }] as unknown[],
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseSync: (name: string) => {
    fake.openedNames.push(name);

    return {
      execSync: (sql: string) => {
        fake.execSql.push(sql);
      },
      prepareSync: (sql: string) => {
        fake.prepareCount += 1;
        fake.preparedSql.push(sql);
        const statement = {
          finalized: false,
          executeSync: (params: unknown[] = []) => {
            if (statement.finalized) {
              throw new Error('Access to closed resource');
            }
            void params;
            fake.executeCount += 1;
            return {
              getAllSync: () => {
                if (statement.finalized) {
                  throw new Error('Access to closed resource');
                }
                return fake.cannedRows;
              },
              getFirstSync: () => {
                if (statement.finalized) {
                  throw new Error('Access to closed resource');
                }
                return fake.cannedRows[0] ?? null;
              },
            };
          },
          finalizeSync: () => {
            statement.finalized = true;
            fake.finalizeCount += 1;
          },
        };
        return statement;
      },
      closeSync: () => {
        fake.closed = true;
      },
    };
  },
}));

describe('expo-sqlite driver adapter (on-device statement lifecycle)', () => {
  it('reads the execute result before finalizing — the ordering whose absence booted 0.1.1 to "Storage unavailable"', () => {
    const driver = createExpoSqliteDriver('workout.sqlite');
    driver.exec('CREATE TABLE t (id TEXT NOT NULL)');

    const insert = driver.prepare('INSERT OR IGNORE INTO t (id) VALUES (?)');
    insert.run('a');
    insert.run('b');

    // With the pre-fix adapter these two reads consumed a finalized
    // statement's result and threw "Access to closed resource".
    const read = driver.prepare('SELECT id FROM t WHERE id = ?');
    expect(read.get('a')).toEqual({ id: 'canned-row' });
    expect(read.all('a')).toEqual([{ id: 'canned-row' }]);

    driver.close();
    expect(fake.closed).toBe(true);
  });

  it('is one-shot: every call compiles, executes, and finalizes its own statement (no garbage-collection reliance)', () => {
    const driver = createExpoSqliteDriver('workout.sqlite');
    const before = {
      prepare: fake.prepareCount,
      execute: fake.executeCount,
      finalize: fake.finalizeCount,
    };
    const stmt = driver.prepare('SELECT id FROM t WHERE id = ?');

    stmt.get('x');
    stmt.get('y');
    stmt.all('z');
    stmt.run('w');

    expect(fake.prepareCount).toBe(before.prepare + 4);
    expect(fake.executeCount).toBe(before.execute + 4);
    expect(fake.finalizeCount).toBe(before.finalize + 4);
  });

  it('boots the real data-access database: schema exec, idempotent seed writes, then the Equipment Profile read — the exact call sequence that threw on device', async () => {
    const before = {
      exec: fake.execSql.length,
      prepare: fake.prepareCount,
      execute: fake.executeCount,
      finalize: fake.finalizeCount,
    };
    const driver = createExpoSqliteDriver('workout.sqlite');
    const db = await createSqliteWorkoutDatabaseFromDriver(driver);

    // Boot shape: schema + BEGIN + COMMIT = 3 exec calls; the 90 seeded
    // inserts and the Equipment Profile ensure-by-id SELECT are one-shot
    // statements = 91 each. The canned SELECT row means the ensure-insert
    // never runs.
    expect(fake.execSql.length).toBe(before.exec + 3);
    expect(fake.prepareCount).toBe(before.prepare + 91);
    expect(fake.executeCount).toBe(before.execute + 91);
    expect(fake.finalizeCount).toBe(before.finalize + 91);
    expect(fake.execSql[before.exec]).toContain(
      'CREATE TABLE IF NOT EXISTS exercises'
    );
    expect(fake.preparedSql).toContain(
      'SELECT id FROM equipment_profiles WHERE id = ?'
    );

    await db.close();
    expect(fake.closed).toBe(true);
  });
});
