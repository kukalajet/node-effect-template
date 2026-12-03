import { CreateUser } from "#/features/users/commands";
import { ListUsers } from "#/features/users/queries";
import {
  EmailInput,
  NameInput,
  NewUserForm,
  NewUserFormView,
  UserList,
} from "#/features/users/views";
import { Page, PageHeader } from "#/ui";
import { Layer, Option, Schema } from "effect";
import { Command, Component, type Renderer, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

import { CreateUserSchema, UserSchema } from "@node-effect/domain";

const emptyForm = NewUserForm.init({ displayName: "", email: "" });

// Decoding trims the values, as the API does.
const decodeNewUser = Schema.decodeOption(CreateUserSchema);

const UsersPageModel = Schema.Struct({
  form: NewUserForm.State,
  saving: Schema.Boolean,
  failure: Schema.NullOr(Schema.String),
  // The form names the user it added, since a failed refetch leaves them out
  // of the list.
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

// Waits for the refetch, so the saved user replaces its pending row in the
// render that clears the form. The budget only bounds a slow refetch.
const createUser = (user: typeof CreateUserSchema.Type) =>
  CreateUser.make({ user }).pipe(
    Command.match({
      onSuccess: (created) =>
        UsersPageMessage.SucceededCreateUser({ user: created }),
      onFailure: ({ reason }) => UsersPageMessage.FailedCreateUser({ reason }),
    }),
    Command.afterRefetch("5 seconds"),
  );

// Disabling the form drops focus, so give it back: to Name after a success,
// and to Email after a failure, most often an email already in use.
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

const UsersPage = UsersPageNoDeps.pipe(
  Component.provide(Layer.mergeAll(ListUsers.layer, CreateUser.layer)),
);

export { UsersPage, UsersPageMessage, UsersPageModel, UsersPageNoDeps };
