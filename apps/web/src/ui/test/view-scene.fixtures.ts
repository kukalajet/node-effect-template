import { Schema } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { HtmlScene } from "effect/ui/html/testing";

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
