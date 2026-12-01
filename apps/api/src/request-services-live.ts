import { Effect, Layer } from "effect";

import { AppConfig, emailConfig } from "@node-effect/config";
import {
  DatabaseHealthLive,
  DatabaseLive,
  IdentityStoreLive,
  LoginLinkStoreLive,
  OrganizationStoreLive,
  PgClientLive,
  SessionStoreLive,
  UserRepositoryLive,
} from "@node-effect/database";

import { AuthHttpLive } from "./auth/auth-http-live.ts";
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
// and stores on one pool, the email sender, and login's settings. Add a
// feature's repository here when its routes need it.
const RequestServicesLive = Layer.mergeAll(
  Layer.mergeAll(
    DatabaseHealthLive,
    IdentityStoreLive,
    LoginLinkStoreLive,
    OrganizationStoreLive,
    SessionStoreLive,
    UserRepositoryLive,
  ).pipe(Layer.provide(DatabaseLive), Layer.provide(PgClientLive)),
  EmailSenderLive,
  AuthHttpLive,
);

export { RequestServicesLive };
