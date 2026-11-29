import { Button, Card, Notice, TextField, tw } from "#src/ui/index.ts";
import { Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";

import { DisplayName, Email } from "@node-effect/domain";

// A value of spaces alone is empty: the API would trim it to nothing.
const isBlank = (value: string) => value.trim() === "";

// The form that adds a user. Each field is checked with the schema the API
// decodes it with, so the form refuses what the API would refuse.
const NewUserForm = Validation.make({
  displayName: {
    required: "Enter a name.",
    isEmpty: isBlank,
    rules: [
      Validation.Rule.fromSchema(
        DisplayName,
        "Use at most 100 characters, and no control characters.",
      ),
    ],
  },
  email: {
    required: "Enter an email address.",
    isEmpty: isBlank,
    rules: [
      Validation.Rule.fromSchema(
        Email,
        "Enter an email address such as ada@example.com.",
      ),
    ],
  },
});

// The form's inputs, which the end of a create focuses.
const NameInput = Html.ref("UsersPage.name", "input");
const EmailInput = Html.ref("UsersPage.email", "input");

// The form that adds a user, as `form` holds it. While `saving`, its fields and
// button are disabled. `added` names the user the last create saved, and
// `failure` says why the last create failed.
const NewUserFormView = <M>(
  h: Html.H<M>,
  options: {
    readonly form: typeof NewUserForm.State.Type;
    readonly saving: boolean;
    readonly added: string | null;
    readonly failure: string | null;
    readonly onSubmit: M;
    readonly onDisplayNameInput: (value: string) => M;
    readonly onEmailInput: (value: string) => M;
  },
) => {
  const { fields } = NewUserForm.validate(options.form);

  return h.form
    .class(tw("grid"))
    .attrs({ novalidate: "", "aria-label": "Add a user" })
    .on("submit", options.onSubmit)
    .children(
      Card(h).children(
        h.fieldset
          .class(
            tw(
              "grid min-w-0 grid-cols-[1fr_1fr_auto] items-start gap-3 p-4 max-narrow:grid-cols-1",
            ),
          )
          .disabled(options.saving)
          .children(
            TextField(h, {
              label: "Name",
              name: "displayName",
              type: "text",
              autocomplete: "name",
              field: fields.displayName,
              ref: NameInput,
              onInput: options.onDisplayNameInput,
            }),
            TextField(h, {
              label: "Email",
              name: "email",
              type: "email",
              autocomplete: "email",
              field: fields.email,
              ref: EmailInput,
              onInput: options.onEmailInput,
            }),
            // The margin lines the button up with the inputs, under the
            // fields' labels: a label's line height and the field's gap.
            Button(h, tw("mt-[calc(0.875rem*1.5+0.25rem)] max-narrow:mt-0"))
              .attr("type", "submit")
              .children(options.saving ? "Adding…" : "Add user"),
          ),
      ),
      // Always in the form, even empty: screen readers announce text put in a
      // status already on the page more reliably than a new status. It takes
      // space only once it has text, and a name with no spaces breaks anywhere
      // rather than overflowing.
      h.p
        .class(tw("text-sm wrap-anywhere not-empty:mt-2"))
        .attr("role", "status")
        .children(options.added !== null && `Added ${options.added}.`),
      options.failure !== null &&
        Notice(h, tw("mt-2")).children(
          `Could not add the user. ${options.failure}.`,
        ),
    );
};

export { EmailInput, NameInput, NewUserForm, NewUserFormView };
