import { Context, type Duration, Effect, Layer, Option } from "effect";
import {
  type Cookies,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import type { AppEnv } from "@node-effect/config";

// The cookie that carries a session's token, and how it is set.
class SessionCookie extends Context.Service<
  SessionCookie,
  {
    readonly name: string;
    readonly options: NonNullable<Cookies.Cookie["options"]>;
  }
>()("@node-effect/api/SessionCookie") {}

// Scripts cannot read the cookie (HttpOnly), and it has no Domain, so the
// browser sends it to the API's own host only. SameSite=Lax keeps it off
// requests other sites make, except when their link is followed, which the
// login link needs. In production the name's __Host- prefix makes a browser
// refuse the cookie unless it is Secure, host-only and for every path, so no
// other subdomain can set it. Development serves plain HTTP, where a browser
// may refuse a Secure cookie, so there it has neither.
const sessionCookieLayer = (appEnv: AppEnv, maxAge: Duration.Duration) => {
  const isProduction = appEnv === "production";

  return Layer.succeed(
    SessionCookie,
    SessionCookie.of({
      name: isProduction ? "__Host-session" : "session",
      options: {
        httpOnly: true,
        maxAge,
        path: "/",
        sameSite: "lax",
        secure: isProduction,
      },
    }),
  );
};

// The session token the request carries, if any.
const readSessionToken = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const cookie = yield* SessionCookie;

  return Option.fromNullishOr(request.cookies[cookie.name]).pipe(
    Option.filter((token) => token !== ""),
  );
});

// `response`, also setting the cookie to a new session's token.
const withSessionCookie = (
  response: HttpServerResponse.HttpServerResponse,
  token: string,
) =>
  Effect.map(SessionCookie, (cookie) =>
    HttpServerResponse.setCookieUnsafe(
      response,
      cookie.name,
      token,
      cookie.options,
    ),
  );

// `response`, also telling the browser to drop the cookie.
const withoutSessionCookie = (
  response: HttpServerResponse.HttpServerResponse,
) =>
  Effect.map(SessionCookie, ({ name, options }) => {
    const { maxAge: _maxAge, ...attributes } = options;

    return HttpServerResponse.expireCookieUnsafe(response, name, attributes);
  });

export {
  readSessionToken,
  SessionCookie,
  sessionCookieLayer,
  withoutSessionCookie,
  withSessionCookie,
};
