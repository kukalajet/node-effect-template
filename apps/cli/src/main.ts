import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, Layer } from "effect";
import { Command } from "effect/cli";

import { StderrLoggingLive } from "@node-effect/config";

import packageJson from "../package.json" with { type: "json" };

import { cliTeardown, reportCliFailure } from "./cli-errors.ts";
import { CommandServicesLive } from "./command-services-live.ts";
import { cli, CliConfigLive } from "./commands.ts";

// Services are built after effect/cli parses the input, so --help, --version
// and invalid input need no configuration or database. runMain's reporting is
// off: reportCliFailure already logs the cause, as JSON. test/main.test.ts
// runs this file to check both.
const main = cli.pipe(
  Command.provide(CommandServicesLive),
  Command.run({ version: packageJson.version }),
  Effect.provide(Layer.mergeAll(NodeServices.layer, CliConfigLive)),
  Effect.tapCause(reportCliFailure),
  Effect.provide(StderrLoggingLive),
);

NodeRuntime.runMain(main, {
  disableErrorReporting: true,
  teardown: cliTeardown,
});
