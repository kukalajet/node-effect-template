import type { Cause } from "effect";
import { Effect } from "effect";

import { reportFailure } from "@node-effect/application";
import { databaseFailureRedaction } from "@node-effect/database";

const reportWorkerFailure = (cause: Cause.Cause<unknown>) =>
  reportFailure(
    "Worker failed",
    databaseFailureRedaction,
  )(cause).pipe(Effect.annotateLogs({ service: "worker" }));

export { reportWorkerFailure };
