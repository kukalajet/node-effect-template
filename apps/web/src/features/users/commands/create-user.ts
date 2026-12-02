import { ApiClient, describeApiFailure } from "#src/api/index.ts";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { CreateUserSchema, UserSchema } from "@node-effect/domain";

import { ListUsers, PendingUser, type UserRow } from "../queries/list-users.ts";

class CreateUserFailed extends Schema.TaggedError<CreateUserFailed>()(
  "CreateUserFailed",
  { reason: Schema.String },
) {}

// The list with `user` pending at its top, where the API's newest-first order
// puts a new user. A pending row for the same email goes: its create succeeded,
// but the list fetched after it has not arrived (see `createUser` in
// users-page.ts).
const withPendingUser =
  (user: typeof CreateUserSchema.Type) => (rows: ReadonlyArray<UserRow>) => [
    PendingUser.make({ user }),
    ...rows.filter(
      (row) => row._tag !== "PendingUser" || row.user.email !== user.email,
    ),
  ];

// The body fails when the API refuses, rather than turning the refusal into a
// message itself: a run that fails takes its patch off the list at once, while
// one that succeeds keeps it until the list is fetched again.
class CreateUser extends Command.Service<CreateUser>()("users/CreateUser", {
  args: { user: CreateUserSchema },
  success: UserSchema,
  error: CreateUserFailed,
  optimistic: ({ user }) => [ListUsers.patch({}, withPendingUser(user))],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;

      return ({ user }) =>
        api.users
          .create({ payload: user })
          .pipe(
            Effect.mapError(
              (failure) =>
                new CreateUserFailed({ reason: describeApiFailure(failure) }),
            ),
          );
    }),
  );
}

export { CreateUser, CreateUserFailed };
