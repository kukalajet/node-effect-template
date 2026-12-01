import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";

import {
  AuthPersistenceFailure,
  IdentityStore,
  type VerifiedIdentity,
} from "@node-effect/application";
import { OrganizationId, UserId } from "@node-effect/domain";

import { repositoryCalls } from "../database-call.ts";
import { memberships, organizations } from "../organizations/schema.ts";
import { Database, type DatabaseTransaction } from "../postgres.ts";
import { users } from "../users/schema.ts";

import { identities } from "./schema.ts";

// Rows read inside the transaction are decoded like any other: a failure
// rolls it back and is reported as the call's persistence failure.
const decodeUserIds = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ userId: UserId })),
);

const decodeOrganizationIds = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ organizationId: OrganizationId })),
);

// The user the identity is linked to, if any.
const linkedUser = (tx: DatabaseTransaction, identity: VerifiedIdentity) =>
  tx
    .select({ userId: identities.userId })
    .from(identities)
    .where(
      and(
        eq(identities.provider, identity.provider),
        eq(identities.subject, identity.subject),
      ),
    )
    .limit(1)
    .pipe(Effect.flatMap(decodeUserIds));

const userWithEmail = (tx: DatabaseTransaction, identity: VerifiedIdentity) =>
  tx
    .select({ userId: users.id })
    .from(users)
    .where(eq(users.email, identity.email))
    .limit(1)
    .pipe(Effect.flatMap(decodeUserIds));

const insertUser = (tx: DatabaseTransaction, identity: VerifiedIdentity) =>
  tx
    .insert(users)
    .values({ email: identity.email, displayName: identity.displayName })
    .returning({ userId: users.id })
    .pipe(Effect.flatMap(decodeUserIds));

// Links the identity to the user with its email, or to a new user.
const linkIdentity = Effect.fn(function* (
  tx: DatabaseTransaction,
  identity: VerifiedIdentity,
) {
  const [existing] = yield* userWithEmail(tx, identity);
  const [user] = existing ? [existing] : yield* insertUser(tx, identity);

  if (user === undefined) {
    return yield* Effect.die(new Error("Inserting a user returned no row"));
  }

  yield* tx.insert(identities).values({
    userId: user.userId,
    provider: identity.provider,
    subject: identity.subject,
  });

  return user.userId;
});

// Makes a user who belongs to no organization the owner of a new one: a new
// user, or one created before organizations existed.
const ensureOrganization = Effect.fn(function* (
  tx: DatabaseTransaction,
  userId: UserId,
  identity: VerifiedIdentity,
) {
  const [membership] = yield* tx
    .select({ organizationId: memberships.organizationId })
    .from(memberships)
    .where(eq(memberships.userId, userId))
    .limit(1)
    .pipe(Effect.flatMap(decodeOrganizationIds));

  if (membership !== undefined) return;

  const [organization] = yield* tx
    .insert(organizations)
    .values({ name: identity.organizationName })
    .returning({ organizationId: organizations.id })
    .pipe(Effect.flatMap(decodeOrganizationIds));

  if (organization === undefined) {
    return yield* Effect.die(
      new Error("Inserting an organization returned no row"),
    );
  }

  yield* tx.insert(memberships).values({
    organizationId: organization.organizationId,
    userId,
    role: "owner",
  });
});

const makeIdentityStore = Effect.gen(function* () {
  const database = yield* Database;
  const calls = yield* repositoryCalls(AuthPersistenceFailure);

  const resolve = Effect.fn("IdentityStore.resolve")(function* (
    identity: VerifiedIdentity,
  ) {
    return yield* calls.run(
      "identity.resolve",
      database.transaction((tx) =>
        Effect.gen(function* () {
          const [linked] = yield* linkedUser(tx, identity);
          const userId = linked?.userId ?? (yield* linkIdentity(tx, identity));

          yield* ensureOrganization(tx, userId, identity);

          return userId;
        }),
      ),
    );
  });

  return IdentityStore.of({ resolve });
});

const IdentityStoreLive = Layer.effect(IdentityStore, makeIdentityStore);

export { IdentityStoreLive };
