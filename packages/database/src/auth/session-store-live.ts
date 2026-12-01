import { eq } from "drizzle-orm";
import { Array, Effect, Layer, Schema } from "effect";

import {
  AuthPersistenceFailure,
  type NewSession,
  SessionStore,
} from "@node-effect/application";
import { OrganizationId, Role, UserId } from "@node-effect/domain";

import { repositoryCalls } from "../database-call.ts";
import { memberships } from "../organizations/schema.ts";
import { Database } from "../postgres.ts";

import { sessions } from "./schema.ts";

// A session joined with its user's membership.
const StoredSessionRowSchema = Schema.Struct({
  id: Schema.String,
  userId: UserId,
  organizationId: OrganizationId,
  role: Role,
  createdAt: Schema.Date,
  lastUsedAt: Schema.Date,
});

const makeSessionStore = Effect.gen(function* () {
  const database = yield* Database;
  const calls = yield* repositoryCalls(AuthPersistenceFailure);

  const create = Effect.fn("SessionStore.create")(function* (
    session: NewSession,
  ) {
    yield* calls.run(
      "session.create",
      database
        .insert(sessions)
        .values({ ...session, lastUsedAt: session.createdAt }),
    );
  });

  // The inner join leaves out a user who belongs to no organization, who
  // could be given no role.
  const find = Effect.fn("SessionStore.find")(function* (tokenHash: string) {
    const rows = yield* calls.many(
      "session.find",
      database
        .select({
          id: sessions.id,
          userId: sessions.userId,
          organizationId: memberships.organizationId,
          role: memberships.role,
          createdAt: sessions.createdAt,
          lastUsedAt: sessions.lastUsedAt,
        })
        .from(sessions)
        .innerJoin(memberships, eq(memberships.userId, sessions.userId))
        .where(eq(sessions.tokenHash, tokenHash))
        .limit(1),
      StoredSessionRowSchema,
    );

    return Array.head(rows);
  });

  const touch = Effect.fn("SessionStore.touch")(function* (
    id: string,
    usedAt: Date,
  ) {
    yield* calls.run(
      "session.touch",
      database
        .update(sessions)
        .set({ lastUsedAt: usedAt })
        .where(eq(sessions.id, id)),
    );
  });

  const deleteSession = Effect.fn("SessionStore.delete")(function* (
    tokenHash: string,
  ) {
    yield* calls.run(
      "session.delete",
      database.delete(sessions).where(eq(sessions.tokenHash, tokenHash)),
    );
  });

  return SessionStore.of({ create, find, touch, delete: deleteSession });
});

const SessionStoreLive = Layer.effect(SessionStore, makeSessionStore);

export { SessionStoreLive };
