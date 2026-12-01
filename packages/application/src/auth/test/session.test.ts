import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { TestClock } from "effect/testing";

import {
  authenticate,
  logInWithLink,
  logOut,
  requestLoginLink,
} from "@node-effect/application";
import { Email } from "@node-effect/domain";

import { authStores, sentToken } from "./auth-stores.fixtures.ts";

const ada = Schema.decodeUnknownSync(Email)("ada@example.com");

// Logs in and returns the session's token.
const logIn = (stores: ReturnType<typeof authStores>) =>
  Effect.gen(function* () {
    yield* requestLoginLink(ada);

    return yield* logInWithLink(sentToken(stores.sent));
  });

describe("authenticate", () => {
  it.effect("refuses a token no session has", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      const error = yield* Effect.flip(authenticate("not-a-token"));

      assert.strictEqual(error._tag, "NotAuthenticated");
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect("records a session's use at most once a minute", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      const token = yield* logIn(stores);

      yield* authenticate(token);
      yield* TestClock.adjust("1 minute");
      yield* authenticate(token);
      assert.lengthOf(stores.touched, 0);

      yield* TestClock.adjust("1 second");
      yield* authenticate(token);
      yield* authenticate(token);
      assert.lengthOf(stores.touched, 1);
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect("ends a session left unused for 24 hours, and deletes it", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      const token = yield* logIn(stores);

      yield* TestClock.adjust("24 hours");
      yield* authenticate(token);

      yield* TestClock.adjust("24 hours");
      yield* TestClock.adjust("1 second");
      const error = yield* Effect.flip(authenticate(token));

      assert.strictEqual(error._tag, "NotAuthenticated");
      assert.strictEqual(stores.sessions.size, 0);
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect(
    "ends a session 7 days after login, however much it is used",
    () => {
      const stores = authStores();

      return Effect.gen(function* () {
        const token = yield* logIn(stores);

        for (let day = 0; day < 7; day += 1) {
          yield* authenticate(token);
          yield* TestClock.adjust("1 day");
        }

        yield* authenticate(token);
        yield* TestClock.adjust("1 second");
        const error = yield* Effect.flip(authenticate(token));

        assert.strictEqual(error._tag, "NotAuthenticated");
      }).pipe(Effect.provide(stores.layer));
    },
  );
});

describe("logOut", () => {
  it.effect("ends the session at once", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      const token = yield* logIn(stores);

      yield* logOut(token);
      const error = yield* Effect.flip(authenticate(token));

      assert.strictEqual(error._tag, "NotAuthenticated");

      // Logging out again, or with a token no session has, is not an error.
      yield* logOut(token);
    }).pipe(Effect.provide(stores.layer));
  });
});
