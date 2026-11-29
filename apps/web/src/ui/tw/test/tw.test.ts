import { assert, describe, it } from "@effect/vitest";

import { tw, withClasses } from "../tw.ts";

describe("tw", () => {
  it("returns the classes as they are", () => {
    assert.strictEqual(tw("grid gap-3"), "grid gap-3");
  });
});

describe("withClasses", () => {
  it("is the component's own classes when the caller adds none", () => {
    assert.strictEqual(
      withClasses("rounded-lg px-4", undefined),
      "rounded-lg px-4",
    );
  });

  it("adds the caller's classes to the component's own", () => {
    assert.strictEqual(
      withClasses("rounded-lg px-4", "mt-2"),
      "rounded-lg px-4 mt-2",
    );
  });

  it("lets the caller's class win where both set the same property", () => {
    assert.strictEqual(
      withClasses("rounded-lg px-4", "px-8"),
      "rounded-lg px-8",
    );
  });

  it("tells the theme's text colors from text sizes", () => {
    assert.strictEqual(
      withClasses("text-sm text-danger", "text-muted"),
      "text-sm text-muted",
    );
  });

  it("keeps a class for another width apart", () => {
    assert.strictEqual(
      withClasses("mt-6", "max-narrow:mt-0"),
      "mt-6 max-narrow:mt-0",
    );
  });
});
