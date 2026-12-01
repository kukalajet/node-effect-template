import { Context, Schema } from "effect";

import { OrganizationId, Role } from "./organization.ts";
import { UserId } from "./user.ts";

// Who a request comes from: a logged-in user, with the organization they
// belong to and their role in it.
const CallerSchema = Schema.Struct({
  kind: Schema.Literal("user"),
  userId: UserId,
  organizationId: OrganizationId,
  role: Role,
});
type Caller = typeof CallerSchema.Type;

// The caller of the request being handled. The API's Authentication middleware
// provides it, so a handler or use case that reads it only runs for a caller
// who is logged in.
class CurrentUser extends Context.Service<CurrentUser, Caller>()(
  "@node-effect/domain/CurrentUser",
) {}

// No session: the request carries no token, or one that is unknown or expired.
class NotAuthenticated extends Schema.TaggedError<NotAuthenticated>()(
  "NotAuthenticated",
  {},
) {}

// The login link is unknown, expired or already used.
class InvalidLoginLink extends Schema.TaggedError<InvalidLoginLink>()(
  "InvalidLoginLink",
  {},
) {}

export {
  type Caller,
  CallerSchema,
  CurrentUser,
  InvalidLoginLink,
  NotAuthenticated,
};
