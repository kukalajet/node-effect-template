import { Page, PageHeader } from "#src/ui/index.ts";
import { Command, Component, type Renderer, UiSchema } from "@effect/ui";
import { Html, HtmlCommand } from "@effect/ui/html";
import { Effect, Layer, Option, Schema } from "effect";

import { CreateUserSchema, UserSchema } from "@node-effect/domain";

import { ApiClient, describeApiFailure } from "../api-client.ts";

import { ListUsers, PendingUser, type UserRow } from "./list-users.ts";
import {
  EmailInput,
  NameInput,
  NewUserForm,
  NewUserFormView,
} from "./new-user-form.ts";
import { UserList } from "./user-list.ts";

const emptyForm = NewUserForm.init({ displayName: "", email: "" });

// A valid form's values as the API stores them: decoding trims them.
const decodeNewUser = Schema.decodeOption(CreateUserSchema);

const UsersPageModel = Schema.Struct({
  form: NewUserForm.State,
  // A create is running: the form takes no other submit until it ends.
  saving: Schema.Boolean,
  // Why the last create failed, until the form is submitted again.
  failure: Schema.NullOr(Schema.String),
  // The name of the user the last create saved, until the form is submitted
  // again. The form says it, since the list misses that user when fetching it
  // again fails.
  added: Schema.NullOr(Schema.String),
});
type UsersPageModel = typeof UsersPageModel.Type;

const UsersPageMessage = UiSchema.TaggedEnum({
  UpdatedDisplayName: { value: Schema.String },
  UpdatedEmail: { value: Schema.String },
  SubmittedNewUser: {},
  SucceededCreateUser: { user: UserSchema },
  FailedCreateUser: { reason: Schema.String },
});
type UsersPageMessage = typeof UsersPageMessage.Type;

// The API did not create the user, for `reason`.
class CreateUserFailed extends Schema.TaggedError<CreateUserFailed>()(
  "CreateUserFailed",
  { reason: Schema.String },
) {}

// The list with `user` pending at its top, where the API's newest-first order
// puts a new user. A pending row for the same email goes: its create succeeded,
// but the list fetched after it has not arrived (see `createUser`).
const withPendingUser =
  (user: typeof CreateUserSchema.Type) => (rows: ReadonlyArray<UserRow>) => [
    PendingUser.make({ user }),
    ...rows.filter(
      (row) => row._tag !== "PendingUser" || row.user.email !== user.email,
    ),
  ];

// Asks the API to create a user, which a list that has loaded shows as pending
// from the submit.
//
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

// The success waits for the list to be fetched again, so the saved user
// replaces the pending one in the render that empties the form. The budget only
// bounds that wait: a refetch takes a fraction of a second. One that takes
// longer gets the form back sooner, and its pending row stays until the list
// arrives or fails.
const createUser = (user: typeof CreateUserSchema.Type) =>
  CreateUser.make({ user }).pipe(
    Command.match({
      onSuccess: (created) =>
        UsersPageMessage.SucceededCreateUser({ user: created }),
      onFailure: ({ reason }) => UsersPageMessage.FailedCreateUser({ reason }),
    }),
    Command.afterRefetch("5 seconds"),
  );

// Disabling the form while a create runs takes focus from the field or button
// the user was on, so its end gives focus back: to the empty Name field after a
// success, and to the Email field after a failure, since a refusal is most
// often for an email in use, and Enter there sends the form again.
const focusInput = (input: Renderer.Ref<HTMLInputElement>) =>
  HtmlCommand.focus(input, () => Component.noop);

const UsersPageDef = Html.component({
  name: "UsersPage",
  model: UsersPageModel,
  message: UsersPageMessage,
  queries: {
    users: { query: ListUsers, args: () => ({}) },
  },
});

// A valid form asks the API to create the user, unless a create is already
// running. An invalid one only shows each field's error.
const submittedNewUser = UsersPageDef.update("SubmittedNewUser", ($) => {
  if ($.model.saving) return $.model;

  const form = NewUserForm.submit($.model.form);
  const user = Option.flatMap(NewUserForm.validate(form).value, decodeNewUser);

  if (Option.isNone(user)) {
    return $.evolve({ form, failure: null, added: null });
  }

  return $.evolve({ form, saving: true, failure: null, added: null }).run(
    createUser(user.value),
  );
});

const UsersPageNoDeps = UsersPageDef.make({
  init: () => ({ form: emptyForm, saving: false, failure: null, added: null }),
  update: {
    UpdatedDisplayName: ($, { value }) =>
      $.evolve({ form: NewUserForm.change("displayName", value) }),
    UpdatedEmail: ($, { value }) =>
      $.evolve({ form: NewUserForm.change("email", value) }),
    SubmittedNewUser: submittedNewUser,
    SucceededCreateUser: ($, { user }) =>
      $.evolve({
        form: emptyForm,
        saving: false,
        added: user.displayName,
      }).run(focusInput(NameInput)),
    FailedCreateUser: ($, { reason }) =>
      $.evolve({ saving: false, failure: reason }).run(focusInput(EmailInput)),
  },
  view: (h, model) =>
    Page(h).children(
      PageHeader(h, {
        title: "Users",
        lede: "The list comes from the API. A user you add shows at once, and stays if the API saves it.",
      }),
      NewUserFormView(h, {
        form: model.form,
        saving: model.saving,
        added: model.added,
        failure: model.failure,
        onSubmit: UsersPageMessage.SubmittedNewUser(),
        onDisplayNameInput: (value) =>
          UsersPageMessage.UpdatedDisplayName({ value }),
        onEmailInput: (value) => UsersPageMessage.UpdatedEmail({ value }),
      }),
      UserList(h, h.queries.users),
    ),
});

// The page with the Layers of its query and Command, which need an ApiClient.
const UsersPage = UsersPageNoDeps.pipe(
  Component.provide(Layer.mergeAll(ListUsers.layer, CreateUser.layer)),
);

export {
  CreateUser,
  CreateUserFailed,
  UsersPage,
  UsersPageMessage,
  UsersPageModel,
  UsersPageNoDeps,
};
