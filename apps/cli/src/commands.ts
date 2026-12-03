import { usersCommand } from "#/users";
import { CliConfig, Command, GlobalFlag } from "effect/cli";

const cli = Command.make("node-effect").pipe(
  Command.withDescription("Manage node-effect from the command line"),
  Command.withSubcommands([usersCommand]),
);

// Only --help and --version. --log-level would miss the failure report, which
// LOG_LEVEL covers; no shell completes node-effect; and input comes as flags,
// not --wizard's prompts.
const CliConfigLive = CliConfig.layer({
  builtIns: [GlobalFlag.Help, GlobalFlag.Version],
});

export { cli, CliConfigLive };
