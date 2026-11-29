import type { View } from "@effect/ui";
import { Html } from "@effect/ui/html";
import { HtmlScene } from "@effect/ui/html/testing";
import { Schema } from "effect";

// A scene of a view function that sends no messages, rendered as the whole view
// of a component that does nothing else.
const viewScene = (view: (h: Html.H<never>) => View.Content<never, never>) => {
  const ViewFixture = Html.component({
    name: "ViewFixture",
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => view(h),
  });

  return HtmlScene.make(ViewFixture, {});
};

export { viewScene };
