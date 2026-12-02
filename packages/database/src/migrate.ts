import { join } from "node:path";

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Effect, Layer } from "effect";

import { reportFailure } from "@node-effect/application";
import { AppConfig, LoggingLive } from "@node-effect/config";

import { databaseFailureRedaction } from "./error-diagnostics.ts";
import { Database, DatabaseLive, MigrationPgClientLive } from "./postgres.ts";

const migrationsFolder = join(import.meta.dirname, "../../../drizzle");

// drizzle-kit's default journal location; drizzle.config.ts keeps it, so
// `drizzle-kit migrate` and this program each skip what the other applied.
const drizzleKitMigrationsSchema = "drizzle";
const migrationsTable = "__drizzle_migrations";

// Applies every migration in drizzle/ that the journal does not list yet, in
// one transaction.
const migrateDatabase = (migrationsSchema = drizzleKitMigrationsSchema) =>
  Database.use((database) =>
    migrate(database, { migrationsFolder, migrationsSchema, migrationsTable }),
  );

// Database causes can carry SQL and stored values, so they are reported by
// their safe diagnostics, also when one arrives as a defect because a
// finalizer died after the migration failed. Other failures, such as missing
// configuration, keep their details.
const reportMigrationFailure = reportFailure(
  "Database migration failed",
  databaseFailureRedaction,
);

const MigrationDatabaseLive = DatabaseLive.pipe(
  Layer.provideMerge(MigrationPgClientLive),
  Layer.provide(AppConfig.layer),
);

const migration = Effect.gen(function* () {
  yield* migrateDatabase();
  yield* Effect.logInfo("Database migrations applied");
}).pipe(
  Effect.provide(MigrationDatabaseLive),
  Effect.tapCause(reportMigrationFailure),
  Effect.provide(LoggingLive),
);

if (import.meta.main) {
  NodeRuntime.runMain(migration, { disableErrorReporting: true });
}

export { migrateDatabase, reportMigrationFailure };
