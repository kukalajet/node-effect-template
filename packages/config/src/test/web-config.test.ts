import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Effect, Exit } from "effect";

import { webOriginConfig, webServerConfig } from "@node-effect/config";

const environment = (env: Record<string, string>) =>
  ConfigProvider.fromEnv({ env });

describe("webOriginConfig", () => {
  for (const origin of [
    "https://app.example.com",
    "http://localhost:5173",
    "http://127.0.0.1:8080",
  ]) {
    it.effect(`accepts ${origin}`, () =>
      Effect.gen(function* () {
        const value = yield* webOriginConfig.parse(
          environment({ WEB_ORIGIN: origin }),
        );

        assert.strictEqual(value, origin);
      }),
    );
  }

  for (const origin of [
    "",
    "app.example.com",
    "https://app.example.com/",
    "https://app.example.com/app",
    "ftp://app.example.com",
    "https://APP.example.com",
  ]) {
    it.effect(`rejects ${JSON.stringify(origin)}`, () =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          webOriginConfig.parse(environment({ WEB_ORIGIN: origin })),
        );

        assert.isTrue(Exit.isFailure(exit));
      }),
    );
  }

  it.effect("fails when WEB_ORIGIN is missing", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(webOriginConfig.parse(environment({})));

      assert.isTrue(Exit.isFailure(exit));
    }),
  );
});

describe("webServerConfig", () => {
  it.effect("applies the host and port defaults", () =>
    Effect.gen(function* () {
      const config = yield* webServerConfig.parse(
        environment({ PUBLIC_API_URL: "https://api.example.com" }),
      );

      assert.deepStrictEqual(config, {
        host: "127.0.0.1",
        port: 8080,
        publicApiUrl: "https://api.example.com",
      });
    }),
  );

  it.effect("reads overrides from the environment", () =>
    Effect.gen(function* () {
      const config = yield* webServerConfig.parse(
        environment({
          WEB_HOST: "0.0.0.0",
          WEB_PORT: "9090",
          PUBLIC_API_URL: "http://127.0.0.1:8000",
        }),
      );

      assert.deepStrictEqual(config, {
        host: "0.0.0.0",
        port: 9090,
        publicApiUrl: "http://127.0.0.1:8000",
      });
    }),
  );

  for (const env of [
    {},
    { PUBLIC_API_URL: "/api" },
    { PUBLIC_API_URL: "javascript:alert(1)" },
  ]) {
    it.effect(`rejects PUBLIC_API_URL ${JSON.stringify(env)}`, () =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          webServerConfig.parse(environment(env)),
        );

        assert.isTrue(Exit.isFailure(exit));
      }),
    );
  }
});
