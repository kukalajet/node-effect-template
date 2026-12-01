import { Effect, Layer, Option } from "effect";

import {
  Authentication,
  UnauthorizedResponse,
} from "@node-effect/api-contract";
import {
  authenticate,
  type AuthSettings,
  type SessionStore,
} from "@node-effect/application";
import { CurrentUser } from "@node-effect/domain";

import { databaseFailure } from "../http-errors.ts";

import { readSessionToken, type SessionCookie } from "./session-cookie.ts";
import { requireWebOrigin, type WebOrigin } from "./web-origin.ts";

// The caller the request's session cookie belongs to. The origin is checked
// before the session is read, so a forged request costs no query.
const callerOfRequest = Effect.gen(function* () {
  const token = yield* readSessionToken;

  if (Option.isNone(token)) {
    return yield* Effect.fail(UnauthorizedResponse.body);
  }

  yield* requireWebOrigin;

  return yield* authenticate(token.value).pipe(
    Effect.catchTags({
      NotAuthenticated: () => Effect.fail(UnauthorizedResponse.body),
      AuthPersistenceFailure: databaseFailure,
    }),
  );
});

// HttpApi gives a middleware no services of its own, so this reads the ones
// it needs once, when the routes are built, and provides them to each
// request's check.
const AuthenticationLive = Layer.effect(
  Authentication,
  Effect.gen(function* () {
    const services = yield* Effect.context<
      AuthSettings | SessionCookie | SessionStore | WebOrigin
    >();

    return (httpEffect) =>
      callerOfRequest.pipe(
        Effect.provide(services),
        Effect.flatMap((caller) =>
          Effect.provideService(httpEffect, CurrentUser, caller),
        ),
      );
  }),
);

export { AuthenticationLive };
