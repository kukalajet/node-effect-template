import { ApiClient, describeApiFailure } from "#/api";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

import { CreateUserSchema, UserSchema } from "@node-effect/domain";

const SavedUser = Schema.TaggedStruct("SavedUser", { user: UserSchema });

const PendingUser = Schema.TaggedStruct("PendingUser", {
  user: CreateUserSchema,
});

const UserRow = Schema.Union([SavedUser, PendingUser]);
type UserRow = typeof UserRow.Type;

// The API's default page size: it has no cursor, so the page shows the newest.
const listedUsers = 50;

class ListUsers extends Query.Service<ListUsers>()("users/ListUsers", {
  args: {},
  success: Schema.Array(UserRow),
  error: Schema.String,
  staleTime: "30 seconds",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* ApiClient;

      return () =>
        api.users.list({ query: { limit: listedUsers } }).pipe(
          Effect.map(({ users }) =>
            users.map((user) => SavedUser.make({ user })),
          ),
          Effect.mapError(describeApiFailure),
        );
    }),
  );
}

export { ListUsers, PendingUser, SavedUser, UserRow };
