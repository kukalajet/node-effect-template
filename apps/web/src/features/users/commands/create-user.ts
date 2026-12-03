import { ApiClient, describeApiFailure } from "#/api";
import { ListUsers, PendingUser, type UserRow } from "#/features/users/queries";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { CreateUserSchema, UserSchema } from "@node-effect/domain";

class CreateUserFailed extends Schema.TaggedError<CreateUserFailed>()(
  "CreateUserFailed",
  { reason: Schema.String },
) {}

// A pending row for the same email goes: its create succeeded before the
// refetched list arrived.
const withPendingUser =
  (user: typeof CreateUserSchema.Type) => (rows: ReadonlyArray<UserRow>) => [
    PendingUser.make({ user }),
    ...rows.filter(
      (row) => row._tag !== "PendingUser" || row.user.email !== user.email,
    ),
  ];

// Fails on a refusal, so the pending row goes at once; a success keeps it
// until the refetch.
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
