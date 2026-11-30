import { Effect, Layer } from "effect";

import { AppConfig, emailConfig } from "@node-effect/config";
import {
  DatabaseHealthLive,
  DatabaseLive,
  PgClientLive,
  UserRepositoryLive,
} from "@node-effect/database";

import { emailSenderLayer } from "./email/email-sender-live.ts";

// The email sender for APP_ENV and the SMTP settings (src/email).
const EmailSenderLive = Layer.unwrap(
  Effect.gen(function* () {
    const { appEnv } = yield* AppConfig;
    const smtp = yield* emailConfig;

    return emailSenderLayer(appEnv, smtp);
  }),
);

// The adapters behind the application ports the routes use: the repositories
// on one pool, and the email sender. Add a feature's repository here when its
// routes need it.
const RequestServicesLive = Layer.mergeAll(
  Layer.mergeAll(DatabaseHealthLive, UserRepositoryLive).pipe(
    Layer.provide(DatabaseLive),
    Layer.provide(PgClientLive),
  ),
  EmailSenderLive,
);

export { RequestServicesLive };
