import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { Locator } from "effect/ui/testing";

import { viewScene } from "../../test/view-scene.fixtures.ts";
import { Card } from "../card.ts";

describe("Card", () => {
  it.effect("holds the caller's children", () =>
    Effect.gen(function* () {
      const scene = yield* viewScene((h) =>
        Card(h).children(h.p.children("Inside the card")),
      );

      scene
        .expect(
          Locator.inside(Locator.tag("div"), Locator.text("Inside the card")),
        )
        .toExist();
    }),
  );
});
