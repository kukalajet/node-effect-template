import { BrowserRuntime } from "@effect/platform-browser";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { mountApp } from "./app.ts";

// Caddy forwards /api to the API (apps/web/Caddyfile), as Vite does in
// development, so the page and the API share an origin.
const apiPath = "/api";

const rootElement = Effect.suspend(() => {
  const root = document.getElementById("root");

  if (root === null) {
    return Effect.die(new Error("index.html has no element with id root"));
  }

  return Effect.succeed(root);
});

const App = Layer.unwrap(
  Effect.map(rootElement, (root) =>
    mountApp(root, new URL(apiPath, window.location.origin)),
  ),
).pipe(Layer.provide(FetchHttpClient.layer));

BrowserRuntime.runMain(Layer.launch(App));
