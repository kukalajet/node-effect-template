import { workerJobs } from "#/jobs";
import { Effect } from "effect";

import { AppConfig } from "@node-effect/config";

import { runJobsOnce } from "./job-runner.ts";
import { runWorker } from "./worker-runtime.ts";

const pass = AppConfig.pipe(
  Effect.flatMap((config) =>
    runJobsOnce(workerJobs, config.workerPassTimeoutMs),
  ),
);

runWorker(pass);
