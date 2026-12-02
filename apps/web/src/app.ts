import { ApiClient } from "#src/api/index.ts";
import { UsersPage } from "#src/features/users/index.ts";
import { Notice, Page } from "#src/ui/index.ts";
import { Layer } from "effect";
import { BrowserHost, type Html } from "effect/ui/html";

// The page shows every failure a call can have in its place, so only a defect
// fails it as a whole. Its cause goes to the console; the reader gets this.
const mountOptions: BrowserHost.MountOptions<Html.Elements> = {
  fallback: (_failure, h) =>
    Page(h).children(
      Notice(h).children("Something went wrong. Reload the page to try again."),
    ),
};

// The app in `root`, its pages calling the API at `apiUrl`. Each page provides
// its own queries and Commands; the client they call is the app's.
const mountApp = (root: HTMLElement, apiUrl: URL) =>
  BrowserHost.mount(UsersPage, {}, root, mountOptions).pipe(
    Layer.provide(ApiClient.layer(apiUrl)),
  );

export { mountApp };
