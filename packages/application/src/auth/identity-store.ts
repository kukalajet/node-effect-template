import { Context, type Effect } from "effect";

import type {
  DisplayNameType,
  EmailType,
  OrganizationNameType,
  UserIdType,
} from "@node-effect/domain";

import type { AuthPersistenceFailure } from "./auth-persistence-failure.ts";

// A proof of who is logging in: `provider` vouches that `subject` is theirs
// and that `email` is their verified address. The names are for a user and an
// organization that do not exist yet.
type VerifiedIdentity = {
  readonly provider: "email";
  readonly subject: string;
  readonly email: EmailType;
  readonly displayName: DisplayNameType;
  readonly organizationName: OrganizationNameType;
};

// Which user each identity logs in as.
class IdentityStore extends Context.Service<
  IdentityStore,
  {
    // The user the identity logs in as: the one it is linked to, else the one
    // with its email, else a new user. All in one transaction, the identity is
    // linked to that user, and a user without an organization becomes the
    // owner of a new one.
    readonly resolve: (
      identity: VerifiedIdentity,
    ) => Effect.Effect<UserIdType, AuthPersistenceFailure>;
  }
>()("@node-effect/application/IdentityStore") {}

export { IdentityStore, type VerifiedIdentity };
