import { loadApiUrl } from "#src/api/index.ts";
import { BrowserRuntime } from "@effect/platform-browser";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { mountApp } from "./app.ts";

const rootElement = Effect.suspend(() => {
  const root = document.getElementById("root");

  if (root === null) {
    return Effect.die(new Error("index.html has no element with id root"));
  }

  return Effect.succeed(root);
});

const App = Layer.unwrap(
  Effect.gen(function* () {
    const root = yield* rootElement;
    const apiUrl = yield* loadApiUrl(window.location.origin);

    return mountApp(root, apiUrl);
  }),
).pipe(Layer.provide(FetchHttpClient.layer));

BrowserRuntime.runMain(Layer.launch(App));
