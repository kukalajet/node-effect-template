import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Effect, Layer } from "effect";

import { AppConfig, LoggingLive } from "@node-effect/config";
import {
  DatabaseLive,
  PgClientLive,
  UserRepositoryLive,
} from "@node-effect/database";

import { reportWorkerFailure } from "./worker-errors.ts";

// provideMerge, so PgClientLive and the program share one AppConfig.
const WorkerServicesLive = UserRepositoryLive.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(PgClientLive),
  Layer.provideMerge(AppConfig.layer),
);

type WorkerRequirements = Layer.Success<typeof WorkerServicesLive>;

// Exits 0, 1, or 130 on SIGINT or SIGTERM. The runtime's reporting is off:
// reportWorkerFailure logs failures, and it would log the raw cause.
const runWorker = <E>(program: Effect.Effect<void, E, WorkerRequirements>) => {
  const worker = program.pipe(
    Effect.provide(WorkerServicesLive),
    Effect.tapCause(reportWorkerFailure),
    Effect.provide(LoggingLive),
  );

  NodeRuntime.runMain(worker, { disableErrorReporting: true });
};

export { runWorker };
