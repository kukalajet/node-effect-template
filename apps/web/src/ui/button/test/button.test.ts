import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";
import { HtmlLocator } from "effect/ui/html/testing";

import { viewScene } from "../../test/view-scene.fixtures.ts";
import { Button } from "../button.ts";

const addUser = HtmlLocator.role("button", { name: "Add user" });

describe("Button", () => {
  it.effect("is a button with the caller's type and label", () =>
    Effect.gen(function* () {
      const scene = yield* viewScene((h) =>
        Button(h).attr("type", "submit").children("Add user"),
      );

      scene.expect(addUser).toHaveAttribute("type", "submit");
    }),
  );

  it.effect("lets the caller's classes win over its own", () =>
    Effect.gen(function* () {
      const scene = yield* viewScene((h) =>
        Button(h, "mt-2 px-8").children("Add user"),
      );

      const classes = scene.get(addUser).attrs?.["class"]?.split(" ") ?? [];

      assert.includeMembers(classes, ["mt-2", "px-8"]);
      assert.notInclude(classes, "px-4");
    }),
  );
});
