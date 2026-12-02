import { resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createWorkoutSqliteRpcManager,
  resolveDefaultWorkoutSqlitePath,
  resolveWorkoutSqlitePath,
  WorkoutRpcBadRequestError,
  type RuntimeDataAccessModule,
  type WorkoutRpcPayload,
} from './src/sqlite-rpc-server.ts';

const workspaceRoot = resolve(import.meta.dirname, '../..');
const defaultSqliteFilePath = resolveDefaultWorkoutSqlitePath(workspaceRoot);
const sqliteFilePath = resolveWorkoutSqlitePath(workspaceRoot, process.env);
const resetOnBoot = process.env.WORKOUT_E2E_RESET_ON_BOOT === '1';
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
        const rpcManager = createWorkoutSqliteRpcManager({
          sqliteFilePath,
          defaultSqliteFilePath,
          resetOnBoot,
          loadDataAccessModule: async () => {
            const mod = await server.ssrLoadModule(dataAccessEntryPath);
            return mod as unknown as RuntimeDataAccessModule;
          },
        });

        server.middlewares.use('/api/rpc', async (req, res, next) => {
          if (req.method !== 'POST') {
            next();
            return;
          }

          try {
            const body = (await readJsonBody(req)) as WorkoutRpcPayload;
            const result = await rpcManager.dispatch(body);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ result }));
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            res.statusCode =
              err instanceof WorkoutRpcBadRequestError ? err.statusCode : 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: message,
              })
            );
          }
        });
      },
    },
  ],
};
