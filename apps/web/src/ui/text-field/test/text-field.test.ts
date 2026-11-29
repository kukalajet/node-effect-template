import { UiSchema, Validation } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { TextField } from "../text-field.ts";

const EmailForm = Validation.make({
  email: { required: "Enter an email address.", rules: [] },
});

const EmailInput = Html.ref("TextFieldFixture.email", "input");

const FixtureMessage = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  Submitted: {},
});

// A form of one TextField, which shows the field's error once it is submitted.
const TextFieldFixture = Html.component({
  name: "TextFieldFixture",
  model: Schema.Struct({ form: EmailForm.State }),
  message: FixtureMessage,
}).make({
  init: () => ({ form: EmailForm.init({ email: "" }) }),
  update: {
    Typed: ($, { value }) =>
      $.evolve({ form: EmailForm.change("email", value) }),
    Submitted: ($) => $.evolve({ form: EmailForm.submit }),
  },
  view: (h, model) =>
    h.form
      .attr("novalidate", "")
      .on("submit", FixtureMessage.Submitted())
      .children(
        TextField(h, {
          label: "Email",
          name: "email",
          type: "email",
          autocomplete: "email",
          field: EmailForm.validate(model.form).fields.email,
          ref: EmailInput,
          onInput: (value) => FixtureMessage.Typed({ value }),
        }),
        h.button.attr("type", "submit").children("Save"),
      ),
});

const email = HtmlLocator.label("Email");
const alert = HtmlLocator.role("alert");

describe("TextField", () => {
  it.effect("labels its input, and sends what is typed", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(TextFieldFixture, {});

      scene
        .expect(email)
        .toHaveAttribute("type", "email")
        .expect(email)
        .toHaveAttribute("autocomplete", "email")
        .type(email, "ada@example.com")
        .expect(email)
        .toHaveValue("ada@example.com");
    }),
  );

  it.effect("shows no error before the form is submitted", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(TextFieldFixture, {});

      scene
        .expect(alert)
        .toBeAbsent()
        .expect(email)
        .toHaveAttribute("aria-invalid", "false")
        .expect(email)
        .toHaveAttribute("aria-describedby", false);
    }),
  );

  it.effect("shows the field's error as an alert the input points to", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(TextFieldFixture, {});

      scene
        .click(HtmlLocator.role("button", { name: "Save" }))
        .expect(alert)
        .toHaveText("Enter an email address.")
        .expect(email)
        .toHaveAttribute("aria-invalid", "true");

      const errorId = scene.get(alert).attrs?.["id"];

      assert.isDefined(errorId);
      assert.strictEqual(scene.get(email).attrs?.["aria-describedby"], errorId);
    }),
  );

  it.effect("drops the error once the field is filled in", () =>
    Effect.gen(function* () {
      const scene = yield* HtmlScene.make(TextFieldFixture, {});

      scene
        .click(HtmlLocator.role("button", { name: "Save" }))
        .expect(alert)
        .toExist()
        .type(email, "ada@example.com")
        .expect(alert)
        .toBeAbsent()
        .expect(email)
        .toHaveAttribute("aria-invalid", "false");
    }),
  );
});
