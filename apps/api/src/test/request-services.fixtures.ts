import { Duration, Effect, Layer } from "effect";

import {
  AuthSettings,
  DatabaseHealth,
  EmailSender,
  IdentityStore,
  LoginLinkStore,
  OrganizationStore,
  SessionStore,
  UserRepository,
} from "@node-effect/application";

import { loginLinkUrl } from "../auth/auth-http-live.ts";
import { sessionCookieLayer } from "../auth/session-cookie.ts";
import { WebOrigin } from "../auth/web-origin.ts";

const webOrigin = "https://app.example.com";
const publicApiUrl = "https://api.example.com";

// Login's settings as development has them, for the two origins above.
const AuthHttpTest = Layer.mergeAll(
  Layer.succeed(
    AuthSettings,
    AuthSettings.of({
      sessionIdleTimeout: Duration.hours(24),
      sessionAbsoluteTimeout: Duration.days(7),
      loginLinkUrl: loginLinkUrl(publicApiUrl),
    }),
  ),
  sessionCookieLayer("development", Duration.days(7)),
  Layer.succeed(WebOrigin, webOrigin),
);

// Every service the whole API's routes need, for a test of how they are put
// together: a healthy database, no users, and stores that die when used.
const RequestServicesTest = Layer.mergeAll(
  Layer.mock(DatabaseHealth, { check: Effect.void }),
  Layer.mock(UserRepository, { list: () => Effect.succeed([]) }),
  Layer.mock(EmailSender, {}),
  Layer.mock(IdentityStore, {}),
  Layer.mock(LoginLinkStore, {}),
  Layer.mock(OrganizationStore, {}),
  Layer.mock(SessionStore, {}),
  AuthHttpTest,
);

export { AuthHttpTest, publicApiUrl, RequestServicesTest, webOrigin };
