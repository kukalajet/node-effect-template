import { and, count, eq, gt, isNull } from "drizzle-orm";
import { Array, Effect, Layer, Option, Schema } from "effect";

import {
  AuthPersistenceFailure,
  LoginLinkStore,
  type NewLoginLink,
} from "@node-effect/application";
import { Email, type EmailType } from "@node-effect/domain";

import { repositoryCalls } from "../database-call.ts";
import { Database } from "../postgres.ts";

import { loginLinks } from "./schema.ts";

const CountRowSchema = Schema.Struct({ count: Schema.Number });
const ConsumedRowSchema = Schema.Struct({ email: Email });

const makeLoginLinkStore = Effect.gen(function* () {
  const database = yield* Database;
  const calls = yield* repositoryCalls(AuthPersistenceFailure);

  const create = Effect.fn("LoginLinkStore.create")(function* (
    link: NewLoginLink,
  ) {
    yield* calls.run(
      "loginLink.create",
      database.insert(loginLinks).values(link),
    );
  });

  const countSince = Effect.fn("LoginLinkStore.countSince")(function* (
    email: EmailType,
    since: Date,
  ) {
    const row = yield* calls.one(
      "loginLink.countSince",
      database
        .select({ count: count() })
        .from(loginLinks)
        .where(
          and(eq(loginLinks.email, email), gt(loginLinks.createdAt, since)),
        ),
      CountRowSchema,
    );

    return row.count;
  });

  // One UPDATE, so of two requests with the same token only one gets a row.
  const consume = Effect.fn("LoginLinkStore.consume")(function* (
    tokenHash: string,
    now: Date,
  ) {
    const rows = yield* calls.many(
      "loginLink.consume",
      database
        .update(loginLinks)
        .set({ consumedAt: now })
        .where(
          and(
            eq(loginLinks.tokenHash, tokenHash),
            isNull(loginLinks.consumedAt),
            gt(loginLinks.expiresAt, now),
          ),
        )
        .returning({ email: loginLinks.email }),
      ConsumedRowSchema,
    );

    return Option.map(Array.head(rows), (row) => row.email);
  });

  return LoginLinkStore.of({ create, countSince, consume });
});

const LoginLinkStoreLive = Layer.effect(LoginLinkStore, makeLoginLinkStore);

export { LoginLinkStoreLive };
