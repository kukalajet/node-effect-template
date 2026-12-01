import { Config, Duration, Schema } from "effect";

import { isHttpUrl } from "./web-config.ts";

const isPositive = Schema.makeFilter((value: Duration.Duration) => {
  if (Duration.isFinite(value) && Duration.toMillis(value) > 0) return true;

  return "Expected a duration above zero, such as 24 hours";
});

const sessionTimeout = (name: string, fallback: Duration.Duration) =>
  Config.schema(Schema.DurationFromString.check(isPositive), name).pipe(
    Config.withDefault(fallback),
  );

// What login needs: where browsers reach the API, which an emailed login link
// points at, and how long a session lasts. Only the API reads them; they are
// not part of AppConfig, so the worker and the CLI need none.
const authConfig = Config.all({
  publicApiUrl: Config.schema(Schema.String.check(isHttpUrl), "PUBLIC_API_URL"),
  sessionIdleTimeout: sessionTimeout(
    "SESSION_IDLE_TIMEOUT",
    Duration.hours(24),
  ),
  sessionAbsoluteTimeout: sessionTimeout(
    "SESSION_ABSOLUTE_TIMEOUT",
    Duration.days(7),
  ),
});
type AuthConfig = Readonly<Config.Success<typeof authConfig>>;

export { type AuthConfig, authConfig };
