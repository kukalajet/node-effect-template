import { PgClient } from "@effect/sql-pg";
import * as PgDrizzle from "drizzle-orm/effect-postgres";
import { Context, Duration, Effect, Layer } from "effect";

import { AppConfig } from "@node-effect/config";

const applicationName = "node-effect-template";
const connectTimeout = "5 seconds";

// A query waits this long for a busy pool, then fails, rather than queueing
// without bound. The pool counts opening a connection as part of the wait.
const acquireTimeoutMs = 5_000;

// The previous release serves while `migrate` runs, and an ALTER TABLE waiting
// for its lock holds up every later query on that table, so the release fails
// after this wait instead (see deploy/vps/bin/release).
const migrationLockTimeoutMs = 5_000;

// Longer than the migration's lock wait, so a query queued behind a migration
// that gives up still succeeds. Shorter than the default statement timeout, so
// a query stuck behind a lock fails with SQLSTATE 55P03 (lock timeout) rather
// than 57014 (statement timeout), which reads as slow SQL.
const lockTimeoutMs = 8_000;

// Only a transaction a fiber abandoned idles this long. Ending it releases the
// locks that would block migrations and vacuum; its next statement fails with
// SQLSTATE 25P03, an ordinary persistence failure.
const idleInTransactionSessionTimeoutMs = 30_000;

// PostgreSQL's limits cannot fire when the server stops answering, so each call
// is bounded by the pool wait and the statement timeout plus this margin, which
// lets the server's own error arrive first. Interrupted, the driver waits up to
// 5 s for the cancel.
const callMarginMs = 2_000;

const databaseCallTimeout = (statementTimeoutMs: number) =>
  Duration.millis(acquireTimeoutMs + statementTimeoutMs + callMarginMs);

const PgClientLive = PgClient.layerFrom(
  Effect.gen(function* () {
    const config = yield* AppConfig;

    // The pool opens connections on demand, so liveness does not depend on the
    // database being available during application startup.
    return yield* PgClient.make({
      url: config.databaseUrl,
      applicationName,
      connectTimeout,
      acquireTimeout: Duration.millis(acquireTimeoutMs),
      maxConnections: 10,
      minConnections: 0,
      startupParameters: {
        statement_timeout: String(config.databaseStatementTimeoutMs),
        lock_timeout: String(lockTimeoutMs),
        idle_in_transaction_session_timeout: String(
          idleInTransactionSessionTimeoutMs,
        ),
      },
    });
  }),
);

// The migrator runs one statement at a time, so one connection is enough.
// Building an index on a large table can take minutes, so statements have no
// time limit; setting it to 0 also overrides a default set on the role or the
// database.
const MigrationPgClientLive = PgClient.layerFrom(
  Effect.gen(function* () {
    const config = yield* AppConfig;

    return yield* PgClient.make({
      url: config.databaseUrl,
      applicationName: `${applicationName}-migrate`,
      connectTimeout,
      maxConnections: 1,
      minConnections: 0,
      startupParameters: {
        statement_timeout: "0",
        lock_timeout: String(migrationLockTimeoutMs),
      },
    });
  }),
);

const databaseEffect = PgDrizzle.makeWithDefaults();

class Database extends Context.Service<
  Database,
  Effect.Success<typeof databaseEffect>
>()("@node-effect/database/Database") {}

type DatabaseTransaction = Parameters<
  Parameters<Database["Service"]["transaction"]>[0]
>[0];

const DatabaseLive = Layer.effect(Database, databaseEffect);

export {
  Database,
  databaseCallTimeout,
  DatabaseLive,
  type DatabaseTransaction,
  MigrationPgClientLive,
  PgClientLive,
};
