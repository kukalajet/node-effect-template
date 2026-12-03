import { Button, Card, Notice, TextField, tw } from "#/ui";
import { Validation } from "effect/ui";
import { Html } from "effect/ui/html";

import { DisplayName, Email } from "@node-effect/domain";

// The API trims values, so spaces alone are empty.
const isBlank = (value: string) => value.trim() === "";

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

const NameInput = Html.ref("UsersPage.name", "input");
const EmailInput = Html.ref("UsersPage.email", "input");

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
            // A label's line height and the field's gap, to line up with inputs.
            Button(h, tw("mt-[calc(0.875rem*1.5+0.25rem)] max-narrow:mt-0"))
              .attr("type", "submit")
              .children(options.saving ? "Adding…" : "Add user"),
          ),
      ),
      // Always rendered: screen readers announce a change to a status already
      // on the page more reliably than a new status.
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
