import { resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const workspaceRoot = resolve(import.meta.dirname, '../..');
const sqliteFilePath = resolve(
  workspaceRoot,
  'apps/workout-mobile/.workout-local.sqlite'
);
const dataAccessEntryPath = resolve(
  workspaceRoot,
  'packages/workout-data-access/src/index.ts'
);

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolveBody(text ? JSON.parse(text) : {});
      } catch (err) {
        rejectBody(err);
      }
    });
    req.on('error', rejectBody);
  });
}

export default {
  root: resolve(workspaceRoot, 'apps/workout-mobile'),
  server: {
    host: '127.0.0.1',
    port: 4200,
    strictPort: true,
  },
  resolve: {
    alias: {
      '@monorepo/workout-domain': resolve(
        workspaceRoot,
        'packages/workout-domain/src/index.ts'
      ),
      '@monorepo/workout-data-access': dataAccessEntryPath,
    },
  },
  plugins: [
    {
      name: 'workout-sqlite-rpc',
      configureServer(server: {
        ssrLoadModule: (url: string) => Promise<Record<string, unknown>>;
        middlewares: {
          use: (
            route: string,
            handler: (
              req: IncomingMessage,
              res: ServerResponse,
              next: () => void
            ) => void
          ) => void;
        };
      }) {
        let reposPromise: Promise<{
          exercise: Record<string, (...args: unknown[]) => Promise<unknown>>;
          equipmentProfile: Record<
            string,
            (...args: unknown[]) => Promise<unknown>
          >;
          mesocycle: Record<string, (...args: unknown[]) => Promise<unknown>>;
        }> | null = null;

        const getRepos = () => {
          if (!reposPromise) {
            reposPromise = (async () => {
              const mod = (await server.ssrLoadModule(dataAccessEntryPath)) as {
                createSqliteWorkoutDatabase: (
                  filename: string
                ) => Promise<unknown>;
                SqliteExerciseRepository: new (
                  db: unknown
                ) => Record<string, (...args: unknown[]) => Promise<unknown>>;
                SqliteEquipmentProfileRepository: new (
                  db: unknown
                ) => Record<string, (...args: unknown[]) => Promise<unknown>>;
                SqliteMesocycleRepository: new (
                  db: unknown
                ) => Record<string, (...args: unknown[]) => Promise<unknown>>;
              };

              const db = await mod.createSqliteWorkoutDatabase(sqliteFilePath);
              return {
                exercise: new mod.SqliteExerciseRepository(db),
                equipmentProfile: new mod.SqliteEquipmentProfileRepository(db),
                mesocycle: new mod.SqliteMesocycleRepository(db),
              };
            })();
          }
          return reposPromise;
        };

        server.middlewares.use('/api/rpc', async (req, res, next) => {
          if (req.method !== 'POST') {
            next();
            return;
          }

          try {
            const body = (await readJsonBody(req)) as {
              repository?: 'exercise' | 'equipmentProfile' | 'mesocycle';
              method?: string;
              args?: unknown[];
            };

            const repos = await getRepos();
            const repoName = body.repository;
            const methodName = body.method;
            const args = Array.isArray(body.args) ? body.args : [];

            if (!repoName || !(repoName in repos)) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: `Unknown repository: ${String(repoName)}`,
                })
              );
              return;
            }

            const targetRepo = repos[repoName];
            const fn = methodName ? targetRepo[methodName] : undefined;

            if (typeof fn !== 'function') {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: `Unknown method: ${String(repoName)}.${String(methodName)}`,
                })
              );
              return;
            }

            const result = await fn.apply(targetRepo, args);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ result }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : String(err),
              })
            );
          }
        });
      },
    },
  ],
};
