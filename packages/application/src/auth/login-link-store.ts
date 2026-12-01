import { Context, type Effect, type Option } from "effect";

import type { EmailType } from "@node-effect/domain";

import type { AuthPersistenceFailure } from "./auth-persistence-failure.ts";

type NewLoginLink = {
  readonly tokenHash: string;
  readonly email: EmailType;
  readonly createdAt: Date;
  readonly expiresAt: Date;
};

// Emailed login links by the hash of their token.
class LoginLinkStore extends Context.Service<
  LoginLinkStore,
  {
    readonly create: (
      link: NewLoginLink,
    ) => Effect.Effect<void, AuthPersistenceFailure>;
    // How many links were created for `email` after `since`.
    readonly countSince: (
      email: EmailType,
      since: Date,
    ) => Effect.Effect<number, AuthPersistenceFailure>;
    // Marks the link used and returns its email, in one step, so that a link
    // works once. None when it is unknown, used, or expired at `now`.
    readonly consume: (
      tokenHash: string,
      now: Date,
    ) => Effect.Effect<Option.Option<EmailType>, AuthPersistenceFailure>;
  }
>()("@node-effect/application/LoginLinkStore") {}

export { LoginLinkStore, type NewLoginLink };
