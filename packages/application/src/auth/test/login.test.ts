import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { TestClock } from "effect/testing";

import {
  authenticate,
  logInWithLink,
  requestLoginLink,
} from "@node-effect/application";
import { Email } from "@node-effect/domain";

import {
  authStores,
  organizationId,
  sentToken,
  userId,
} from "./auth-stores.fixtures.ts";

const decodeEmail = Schema.decodeUnknownSync(Email);
const ada = decodeEmail("Ada@Example.com");

describe("requestLoginLink", () => {
  it.effect("emails a link whose token is stored only as a hash", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      yield* requestLoginLink(ada);

      const [email] = stores.sent;
      const [link] = stores.links;
      const token = sentToken(stores.sent);

      assert.strictEqual(email?.to, "ada@example.com");
      assert.include(email?.text, `https://api.example.com/login?token=`);
      assert.match(token, /^[0-9a-f]{64}$/);
      assert.strictEqual(link?.email, "ada@example.com");
      assert.notStrictEqual(link?.tokenHash, token);
      assert.match(link?.tokenHash ?? "", /^[0-9a-f]{64}$/);

      assert.strictEqual(
        (link?.expiresAt.getTime() ?? 0) - (link?.createdAt.getTime() ?? 0),
        15 * 60 * 1000,
      );
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect("sends one address three links in 15 minutes, then none", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      for (let request = 0; request < 5; request += 1) {
        yield* requestLoginLink(ada);
      }

      assert.lengthOf(stores.sent, 3);

      // Another address is not held back by the first.
      yield* requestLoginLink(decodeEmail("grace@example.com"));
      assert.lengthOf(stores.sent, 4);

      yield* TestClock.adjust("15 minutes");
      yield* requestLoginLink(ada);
      assert.lengthOf(stores.sent, 5);
    }).pipe(Effect.provide(stores.layer));
  });
});

describe("logInWithLink", () => {
  it.effect("logs in the address's user with a new session", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      yield* requestLoginLink(ada);
      const sessionToken = yield* logInWithLink(sentToken(stores.sent));

      assert.deepStrictEqual(stores.resolved, [
        {
          provider: "email",
          subject: "ada@example.com",
          email: "ada@example.com",
          displayName: "ada",
          organizationName: "ada's organization",
        },
      ]);

      assert.match(sessionToken, /^[0-9a-f]{64}$/);
      assert.isFalse(stores.sessions.has(sessionToken));

      assert.deepStrictEqual(yield* authenticate(sessionToken), {
        kind: "user",
        userId,
        organizationId,
        role: "owner",
      });
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect("refuses a link that was used, and creates no session", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      yield* requestLoginLink(ada);
      const token = sentToken(stores.sent);
      yield* logInWithLink(token);

      const error = yield* Effect.flip(logInWithLink(token));

      assert.strictEqual(error._tag, "InvalidLoginLink");
      assert.strictEqual(stores.sessions.size, 1);
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect("refuses a link after 15 minutes", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      yield* requestLoginLink(ada);
      yield* TestClock.adjust("15 minutes");

      const error = yield* Effect.flip(logInWithLink(sentToken(stores.sent)));

      assert.strictEqual(error._tag, "InvalidLoginLink");
      assert.lengthOf(stores.resolved, 0);
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect("refuses a token no link has", () => {
    const stores = authStores();

    return Effect.gen(function* () {
      const error = yield* Effect.flip(logInWithLink("not-a-token"));

      assert.strictEqual(error._tag, "InvalidLoginLink");
    }).pipe(Effect.provide(stores.layer));
  });

  it.effect(
    "names a new user after a long address's first 60 characters",
    () => {
      const stores = authStores();

      return Effect.gen(function* () {
        yield* requestLoginLink(decodeEmail(`${"a".repeat(200)}@example.com`));
        yield* logInWithLink(sentToken(stores.sent));

        assert.deepInclude(stores.resolved[0], {
          displayName: "a".repeat(60),
          organizationName: `${"a".repeat(60)}'s organization`,
        });
      }).pipe(Effect.provide(stores.layer));
    },
  );
});
