import { Notice, Page } from "#src/ui/index.ts";
import { BrowserRuntime } from "@effect/platform-browser";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { BrowserHost, type Html } from "effect/ui/html";

import { ApiClient } from "./api-client.ts";
import { loadApiUrl } from "./runtime-config.ts";
import { UsersPage } from "./users/users-page.ts";

const rootElement = Effect.suspend(() => {
  const root = document.getElementById("root");

  if (root === null) {
    return Effect.die(new Error("index.html has no element with id root"));
  }

  return Effect.succeed(root);
});

// The page shows every failure a call can have in its place, so only a defect
// fails it as a whole. Its cause goes to the console; the reader gets this.
const mountOptions: BrowserHost.MountOptions<Html.Elements> = {
  fallback: (_failure, h) =>
    Page(h).children(
      Notice(h).children("Something went wrong. Reload the page to try again."),
    ),
};

const App = Layer.unwrap(
  Effect.gen(function* () {
    const root = yield* rootElement;
    const apiUrl = yield* loadApiUrl(window.location.origin);

    return BrowserHost.mount(UsersPage, {}, root, mountOptions).pipe(
      Layer.provide(ApiClient.layer(apiUrl)),
    );
  }),
).pipe(Layer.provide(FetchHttpClient.layer));

BrowserRuntime.runMain(Layer.launch(App));
