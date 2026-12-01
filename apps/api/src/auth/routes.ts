import { Effect, Layer, Option } from "effect";
import { HttpServerResponse } from "effect/http";
import { HttpApiBuilder } from "effect/http-api";

import {
  Api,
  type EmailCallbackQuery,
  EmailUnavailableResponse,
  type StartEmailLoginSchema,
  UnauthorizedResponse,
} from "@node-effect/api-contract";
import {
  logInWithLink,
  logOut,
  OrganizationStore,
  requestLoginLink,
  UserRepository,
} from "@node-effect/application";
import { CurrentUser } from "@node-effect/domain";

import { RequestValidationLive } from "../api-middleware.ts";
import { databaseFailure } from "../http-errors.ts";
import { jsonBodyHandler } from "../request-body.ts";

import { AuthenticationLive } from "./authentication-live.ts";
import {
  readSessionToken,
  withoutSessionCookie,
  withSessionCookie,
} from "./session-cookie.ts";
import { requireWebOrigin, WebOrigin } from "./web-origin.ts";

// The reason reaches the log, not the caller: it can name the mail server.
const emailFailure = (error: { readonly reason: string }) =>
  Effect.logError("Login email not sent").pipe(
    Effect.annotateLogs({ reason: error.reason }),
    Effect.andThen(Effect.fail(EmailUnavailableResponse.body)),
  );

const startEmailLogin = ({ email }: typeof StartEmailLoginSchema.Type) =>
  requestLoginLink(email).pipe(
    Effect.catchTags({
      EmailSendFailed: emailFailure,
      AuthPersistenceFailure: databaseFailure,
    }),
  );

// The web app, which the browser is sent back to: logged in, or told why not.
const webAppUrl = (webOrigin: string, loginError?: string) => {
  const url = new URL("/", webOrigin);
  if (loginError !== undefined) url.searchParams.set("login", loginError);

  return url;
};

// A person opens this in the browser, so every outcome they can cause sends
// them on to the web app instead of answering with JSON.
const emailCallback = ({ token }: typeof EmailCallbackQuery.Type) =>
  Effect.gen(function* () {
    const webOrigin = yield* WebOrigin;
    const sessionToken = yield* logInWithLink(token);

    return yield* withSessionCookie(
      HttpServerResponse.redirect(webAppUrl(webOrigin)),
      sessionToken,
    );
  }).pipe(
    Effect.catchTags({
      InvalidLoginLink: () =>
        Effect.map(WebOrigin, (webOrigin) =>
          HttpServerResponse.redirect(webAppUrl(webOrigin, "invalid-link")),
        ),
      AuthPersistenceFailure: databaseFailure,
    }),
  );

// Not behind Authentication: logging out must work with a session that has
// already expired, and then only clears the cookie.
const logOutRequest = Effect.gen(function* () {
  yield* requireWebOrigin;
  const token = yield* readSessionToken;

  if (Option.isSome(token)) {
    yield* logOut(token.value).pipe(
      Effect.catchTag("AuthPersistenceFailure", databaseFailure),
    );
  }

  return yield* withoutSessionCookie(HttpServerResponse.empty());
});

// A session whose user or organization is gone is no session.
const unauthenticated = () => Effect.fail(UnauthorizedResponse.body);

const me = Effect.gen(function* () {
  const caller = yield* CurrentUser;
  const users = yield* UserRepository;
  const organizations = yield* OrganizationStore;
  const user = yield* users.findById(caller.userId);
  const organization = yield* organizations.findById(caller.organizationId);

  return { user, organization, role: caller.role };
}).pipe(
  Effect.catchTags({
    UserNotFound: unauthenticated,
    OrganizationNotFound: unauthenticated,
    UserPersistenceFailure: databaseFailure,
    OrganizationPersistenceFailure: databaseFailure,
  }),
);

const AuthHandlers = HttpApiBuilder.group(Api, "auth", (handlers) =>
  handlers
    // Raw, so HttpApi leaves the body for jsonBodyHandler to read within its
    // limit.
    .handleRaw("startEmailLogin", jsonBodyHandler(startEmailLogin))
    .handle("emailCallback", ({ query }) => emailCallback(query))
    .handle("logOut", () => logOutRequest)
    .handle("me", () => me),
).pipe(Layer.provide([RequestValidationLive, AuthenticationLive]));

export { AuthHandlers };
