import { ApiClient } from "#/api";
import { UsersPage } from "#/features/users";
import { Notice, Page } from "#/ui";
import { Layer } from "effect";
import { BrowserHost, type Html } from "effect/ui/html";

// Only a defect reaches this: the page shows every failed call in its place.
const mountOptions: BrowserHost.MountOptions<Html.Elements> = {
  fallback: (_failure, h) =>
    Page(h).children(
      Notice(h).children("Something went wrong. Reload the page to try again."),
    ),
};

const mountApp = (root: HTMLElement, apiUrl: URL) =>
  BrowserHost.mount(UsersPage, {}, root, mountOptions).pipe(
    Layer.provide(ApiClient.layer(apiUrl)),
  );

export { mountApp };
