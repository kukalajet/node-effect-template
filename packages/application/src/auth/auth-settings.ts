import { Context, type Duration } from "effect";

// What login needs to know about where it runs.
class AuthSettings extends Context.Service<
  AuthSettings,
  {
    // A session ends when it goes unused this long.
    readonly sessionIdleTimeout: Duration.Duration;
    // A session ends this long after login, however much it is used.
    readonly sessionAbsoluteTimeout: Duration.Duration;
    // The URL an emailed login link opens, for the link's token.
    readonly loginLinkUrl: (token: string) => string;
  }
>()("@node-effect/application/AuthSettings") {}

export { AuthSettings };
