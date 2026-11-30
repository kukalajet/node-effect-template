import { Notice, Page } from "#src/ui/index.ts";
import { BrowserRuntime } from "@effect/platform-browser";
import { BrowserHost, type Html } from "@effect/ui/html";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

import { ApiClient } from "./api-client.ts";
import { loadApiUrl } from "./runtime-config.ts";
import { UsersPage } from "./users/users-page.ts";

// The element index.html gives the app to render into.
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

// The API's URL comes from /config.json before the page mounts: in
// production the web server writes it, and in development it is /api, which
// the dev server and `vp preview` forward to the API.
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
