import { Effect, Layer } from "effect";

import { emailCallbackPath } from "@node-effect/api-contract";
import { AuthSettings } from "@node-effect/application";
import { AppConfig, authConfig, webOriginConfig } from "@node-effect/config";

import { sessionCookieLayer } from "./session-cookie.ts";
import { WebOrigin } from "./web-origin.ts";

// The URL of the login link for `token`, under `publicApiUrl`, which may have
// a path of its own when a proxy serves the API under one.
const loginLinkUrl = (publicApiUrl: string) => (token: string) => {
  const base = publicApiUrl.endsWith("/") ? publicApiUrl : `${publicApiUrl}/`;
  const url = new URL(emailCallbackPath.slice(1), base);
  url.searchParams.set("token", token);

  return url.toString();
};

// What login reads from the environment: the session's lifetime and cookie,
// where login links point (PUBLIC_API_URL), and the web app's origin
// (WEB_ORIGIN).
const AuthHttpLive = Layer.unwrap(
  Effect.gen(function* () {
    const { appEnv } = yield* AppConfig;
    const auth = yield* authConfig;
    const webOrigin = yield* webOriginConfig;

    return Layer.mergeAll(
      Layer.succeed(
        AuthSettings,
        AuthSettings.of({
          sessionIdleTimeout: auth.sessionIdleTimeout,
          sessionAbsoluteTimeout: auth.sessionAbsoluteTimeout,
          loginLinkUrl: loginLinkUrl(auth.publicApiUrl),
        }),
      ),
      sessionCookieLayer(appEnv, auth.sessionAbsoluteTimeout),
      Layer.succeed(WebOrigin, webOrigin),
    );
  }),
);

export { AuthHttpLive, loginLinkUrl };
