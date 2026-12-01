import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Duration, Effect, Exit } from "effect";

import { authConfig } from "@node-effect/config";

const parse = (env: Record<string, string>) =>
  authConfig.parse(ConfigProvider.fromEnv({ env }));

const publicApiUrl = "https://api.example.com";

describe("authConfig", () => {
  it.effect("defaults a session to 24 hours idle and 7 days in all", () =>
    Effect.gen(function* () {
      const config = yield* parse({ PUBLIC_API_URL: publicApiUrl });

      assert.strictEqual(config.publicApiUrl, publicApiUrl);
      assert.strictEqual(Duration.toHours(config.sessionIdleTimeout), 24);
      assert.strictEqual(Duration.toDays(config.sessionAbsoluteTimeout), 7);
    }),
  );

  it.effect("reads the session's timeouts as durations", () =>
    Effect.gen(function* () {
      const config = yield* parse({
        PUBLIC_API_URL: publicApiUrl,
        SESSION_IDLE_TIMEOUT: "30 minutes",
        SESSION_ABSOLUTE_TIMEOUT: "12 hours",
      });

      assert.strictEqual(Duration.toMinutes(config.sessionIdleTimeout), 30);
      assert.strictEqual(Duration.toHours(config.sessionAbsoluteTimeout), 12);
    }),
  );

  for (const { name, env } of [
    { name: "no PUBLIC_API_URL", env: {} },
    { name: "a relative PUBLIC_API_URL", env: { PUBLIC_API_URL: "/api" } },
    {
      name: "a timeout that is not a duration",
      env: { PUBLIC_API_URL: publicApiUrl, SESSION_IDLE_TIMEOUT: "soon" },
    },
    {
      name: "a timeout of zero",
      env: { PUBLIC_API_URL: publicApiUrl, SESSION_ABSOLUTE_TIMEOUT: "0 days" },
    },
    {
      name: "a timeout without end",
      env: { PUBLIC_API_URL: publicApiUrl, SESSION_IDLE_TIMEOUT: "Infinity" },
    },
  ]) {
    it.effect(`rejects ${name}`, () =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(parse(env));

        assert.isTrue(Exit.isFailure(exit));
      }),
    );
  }
});
