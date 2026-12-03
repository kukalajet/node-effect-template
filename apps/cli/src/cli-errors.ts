import { Cause, Effect, Exit, Runtime } from "effect";
import { CliError } from "effect/cli";

import { reportFailure } from "@node-effect/application";
import { databaseFailureRedaction } from "@node-effect/database";

// effect/cli prints the message on standard error and exits 1; the domain
// error, its cause, is never printed.
const userError = (message: string) => (cause: unknown) =>
  Effect.fail(new CliError.UserError({ cause, userMessage: message }));

// effect/cli sets Runtime.errorReported to false on the help and UserErrors it
// printed. A defect in cleanup turns a failure into a defect, so both are read.
const isHandledByCli = (reason: Cause.Reason<unknown>) => {
  if (Cause.isFailReason(reason)) {
    return !Runtime.getErrorReported(reason.error);
  }

  if (Cause.isDieReason(reason)) {
    return !Runtime.getErrorReported(reason.defect);
  }

  return false;
};

const reportCliFailure = (cause: Cause.Cause<unknown>) => {
  const unhandled = cause.reasons.filter((reason) => !isHandledByCli(reason));

  if (unhandled.length === 0) return Effect.void;

  return reportFailure(
    "CLI failed",
    databaseFailureRedaction,
  )(Cause.fromReasons(unhandled)).pipe(Effect.annotateLogs({ service: "cli" }));
};

// A defect in cleanup turns a group's request for help into a defect, and
// that request, first in the cause, would make runMain's default exit 0.
const cliTeardown: Runtime.Teardown = (exit, onExit) =>
  Runtime.defaultTeardown(exit, (code) => {
    const isDefect = Exit.isFailure(exit) && Cause.hasDies(exit.cause);

    onExit(code === 0 && isDefect ? 1 : code);
  });

export { cliTeardown, reportCliFailure, userError };
