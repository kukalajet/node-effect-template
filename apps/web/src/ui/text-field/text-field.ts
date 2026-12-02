import type { Renderer, Validation } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Notice } from "../notice/notice.ts";
import { tw } from "../tw/tw.ts";

// The first error of a field whose mode lets it show one.
const shownError = (field: Validation.Field<string>): string | undefined => {
  if (field._tag !== "Invalid") return undefined;

  return field.errors[0];
};

// A labelled input for one field of a `Validation` form, with the field's
// error under it.
const TextField = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly label: string;
    readonly name: string;
    readonly type: "email" | "text";
    readonly autocomplete: string;
    readonly field: Validation.Field<string>;
    readonly ref: Renderer.Ref<HTMLInputElement>;
    readonly onInput: (value: string) => Msg;
  },
) => {
  const inputId = h.id(options.name);
  const errorId = h.id(`${options.name}-error`);
  const error = shownError(options.field);

  return h.div.class(tw("grid gap-1")).children(
    h.label
      .class(tw("text-sm font-semibold"))
      .attr("for", inputId)
      .children(options.label),
    h.input
      .ref(options.ref)
      .id(inputId)
      .class(
        tw(
          "min-w-0 rounded-lg border border-line bg-transparent px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent aria-invalid:border-danger aria-invalid:focus-visible:outline-danger",
        ),
      )
      .attrs({
        type: options.type,
        name: options.name,
        autocomplete: options.autocomplete,
        "aria-invalid": error === undefined ? "false" : "true",
        "aria-describedby": error === undefined ? undefined : errorId,
      })
      .value(options.field.value)
      .on("input", ({ value }) => options.onInput(value)),
    // An alert, so a screen reader reads the error out wherever focus is: a
    // submit the form refuses leaves focus where it was.
    error !== undefined && Notice(h).id(errorId).children(error),
  );
};

export { TextField };
