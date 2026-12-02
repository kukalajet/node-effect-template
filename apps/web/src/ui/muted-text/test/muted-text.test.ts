import { describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { Locator } from "effect/ui/testing";

import { viewScene } from "../../test/view-scene.fixtures.ts";
import { MutedText } from "../muted-text.ts";

describe("MutedText", () => {
  it.effect("is a paragraph of the caller's text", () =>
    Effect.gen(function* () {
      const scene = yield* viewScene((h) =>
        MutedText(h).children("Loading users…"),
      );

      scene.expect(Locator.tag("p")).toHaveText("Loading users…");
    }),
  );
});
