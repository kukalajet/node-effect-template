import { Effect } from "effect";

import { UserRepository } from "@node-effect/application";

const sampleSize = 5;

// At Debug: a line every few seconds would bury the default Info log.
const sampleUsersPass = Effect.fn("Worker.sampleUsersPass")(function* () {
  const repository = yield* UserRepository;
  const users = yield* repository.list(sampleSize);

  yield* Effect.logDebug("Worker user sample loaded").pipe(
    Effect.annotateLogs({ service: "worker", userCount: users.length }),
  );
});

export { sampleUsersPass };
