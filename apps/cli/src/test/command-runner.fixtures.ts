import {
  Console,
  Effect,
  FileSystem,
  Layer,
  Path,
  Stdio,
  Terminal,
} from "effect";
import { CliOutput, Command } from "effect/cli";
import { ChildProcessSpawner } from "effect/process";
import { TestConsole } from "effect/testing";

import { CliConfigLive } from "../commands.ts";

// For commands that read no file, start no process and prompt for nothing.
// Without colors, what a command prints does not depend on the terminal.
const CliEnvironmentTest = Layer.mergeAll(
  FileSystem.layerNoop({}),
  Path.layer,
  Stdio.layerTest({}),
  Layer.succeed(
    Terminal.Terminal,
    Terminal.make({
      columns: Effect.succeed(80),
      rows: Effect.succeed(24),
      size: Effect.die("A command watched the terminal size"),
      readInput: Effect.die("A command read terminal input"),
      readLine: Effect.die("A command read terminal input"),
      display: () => Effect.void,
    }),
  ),
  Layer.succeed(
    ChildProcessSpawner.ChildProcessSpawner,
    ChildProcessSpawner.make(() => Effect.die("A command started a process")),
  ),
  CliOutput.layer(CliOutput.defaultFormatter({ colors: false })),
  CliConfigLive,
);

// What it printed has one entry per line a command printed, or per block of
// help or errors effect/cli printed.
const runCommand = <Name extends string, Input, ContextInput, E, R>(
  command: Command.Command<Name, Input, ContextInput, E, R>,
  args: ReadonlyArray<string>,
) =>
  Effect.gen(function* () {
    const testConsole = yield* TestConsole.make;

    const exit = yield* Command.runWith(command, { version: "0.0.0" })(
      args,
    ).pipe(
      Effect.provide(
        Layer.mergeAll(
          CliEnvironmentTest,
          Layer.succeed(Console.Console, testConsole),
        ),
      ),
      Effect.exit,
    );

    const output = yield* testConsole.logLines;
    const errors = yield* testConsole.errorLines;

    return { exit, output: output.map(String), errors: errors.map(String) };
  });

export { runCommand };
