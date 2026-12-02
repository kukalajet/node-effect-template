import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator } from "effect/ui/html/testing";
import { Locator } from "effect/ui/testing";

import { viewScene } from "../../test/view-scene.fixtures.ts";
import { Page, PageHeader } from "../page.ts";

describe("Page", () => {
  it.effect("is the main landmark, holding the caller's children", () =>
    Effect.gen(function* () {
      const scene = yield* viewScene((h) =>
        Page(h).children(h.p.children("The content")),
      );

      scene
        .expect(
          Locator.inside(HtmlLocator.role("main"), Locator.text("The content")),
        )
        .toExist();
    }),
  );
});

describe("PageHeader", () => {
  it.effect(
    "shows the title as the page's heading, and the lede under it",
    () =>
      Effect.gen(function* () {
        const scene = yield* viewScene((h) =>
          PageHeader(h, { title: "Users", lede: "Everyone who can sign in." }),
        );

        scene
          .expect(HtmlLocator.role("heading", { name: "Users", level: 1 }))
          .toExist()
          .expect(Locator.tag("p"))
          .toHaveText("Everyone who can sign in.");
      }),
  );
});
