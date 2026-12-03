import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator } from "effect/ui/html/testing";

import { viewScene } from "../../test/view-scene.fixtures.ts";
import { Notice } from "../notice.ts";

describe("Notice", () => {
  it.effect("is an alert, so a screen reader reads it out", () =>
    Effect.gen(function* () {
      const scene = yield* viewScene((h) =>
        Notice(h).children("Could not load users."),
      );

      scene
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Could not load users.");
    }),
  );
});
