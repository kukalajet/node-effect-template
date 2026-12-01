import { Context, type Effect, type Option } from "effect";

import type {
  OrganizationIdType,
  RoleType,
  UserIdType,
} from "@node-effect/domain";

import type { AuthPersistenceFailure } from "./auth-persistence-failure.ts";

// What kind of client holds the session. Only the web app logs in today; the
// kind is stored so that another client's sessions can have their own lifetime.
type ClientKind = "web" | "mobile";

type NewSession = {
  readonly tokenHash: string;
  readonly userId: UserIdType;
  readonly clientKind: ClientKind;
  readonly createdAt: Date;
};

// A stored session, with its user's organization and role.
type StoredSession = {
  readonly id: string;
  readonly userId: UserIdType;
  readonly organizationId: OrganizationIdType;
  readonly role: RoleType;
  readonly createdAt: Date;
  readonly lastUsedAt: Date;
};

// Sessions by the hash of their token; the token itself is never stored. The
// store knows nothing of cookies or of when a session expires.
class SessionStore extends Context.Service<
  SessionStore,
  {
    readonly create: (
      session: NewSession,
    ) => Effect.Effect<void, AuthPersistenceFailure>;
    // None for an unknown hash, and for a user who belongs to no organization.
    readonly find: (
      tokenHash: string,
    ) => Effect.Effect<Option.Option<StoredSession>, AuthPersistenceFailure>;
    readonly touch: (
      id: string,
      usedAt: Date,
    ) => Effect.Effect<void, AuthPersistenceFailure>;
    readonly delete: (
      tokenHash: string,
    ) => Effect.Effect<void, AuthPersistenceFailure>;
  }
>()("@node-effect/application/SessionStore") {}

export { type ClientKind, type NewSession, SessionStore, type StoredSession };
