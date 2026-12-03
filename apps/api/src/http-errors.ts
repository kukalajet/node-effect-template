import { Effect } from "effect";

import {
  DatabaseErrorResponse,
  DatabaseUnavailableResponse,
} from "@node-effect/api-contract";
import {
  type PersistenceFailure,
  persistenceFailureReport,
} from "@node-effect/application";

// The cause carries SQL and stored values: only the safe report is logged, and
// the response says nothing.
const logPersistenceFailure = (message: string, error: PersistenceFailure) =>
  Effect.logError(message).pipe(
    Effect.annotateLogs(persistenceFailureReport(error)),
  );

const databaseFailure = (error: PersistenceFailure) =>
  logPersistenceFailure("Database operation failed", error).pipe(
    Effect.andThen(Effect.fail(DatabaseErrorResponse.body)),
  );

const healthFailure = (error: PersistenceFailure) =>
  logPersistenceFailure("Database health check failed", error).pipe(
    Effect.andThen(Effect.fail(DatabaseUnavailableResponse.body)),
  );

export { databaseFailure, healthFailure };
