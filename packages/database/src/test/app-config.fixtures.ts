import { ConfigProvider, type Context, Effect, Layer } from "effect";

import { AppConfig, appConfig } from "@node-effect/config";

// Never reads the process environment, so `.env` changes no test.
const testAppConfig = (
  overrides: Partial<Context.Service.Shape<typeof AppConfig>> = {},
) =>
  Layer.effect(
    AppConfig,
    Effect.map(appConfig, (defaults) =>
      AppConfig.of({ ...defaults, ...overrides }),
    ),
  ).pipe(
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromEnv({
          env: { DATABASE_URL: "postgresql://unused" },
        }),
      ),
    ),
  );

export { testAppConfig };
