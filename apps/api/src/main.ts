import { createServer } from "node:http";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { reportFailure } from "@node-effect/application";
import { AppConfig, LoggingLive, webOriginConfig } from "@node-effect/config";
import { databaseFailureRedaction } from "@node-effect/database";

import { accessLog } from "./access-log.ts";
import { ApiRoutes } from "./app.ts";
import { apiCors } from "./cors.ts";
import { RequestServicesLive } from "./request-services-live.ts";

// cloudflared keeps idle connections for 90 s. Node's 5 s default would close
// sockets cloudflared still sends on, which it answers with a 502.
const cloudflaredIdleSocketMs = 90_000;
const keepAliveTimeoutMs = cloudflaredIdleSocketMs + 5_000;

const createHttpServer = () =>
  createServer({ keepAliveTimeout: keepAliveTimeoutMs });

const HttpServerLive = Layer.unwrap(
  AppConfig.pipe(
    Effect.map((config) =>
      NodeHttpServer.layer(createHttpServer, {
        host: config.apiHost,
        port: config.apiPort,
        gracefulShutdownTimeout: "10 seconds",
      }),
    ),
  ),
);

const CorsLive = Layer.unwrap(Effect.map(webOriginConfig, apiCors));

// accessLog replaces Effect's logger; test/main.test.ts checks it stays off.
const ServerLive = HttpRouter.serve(
  Layer.mergeAll(
    ApiRoutes.pipe(HttpRouter.provideRequest(RequestServicesLive)),
    CorsLive,
  ),
  { disableLogger: true, middleware: accessLog },
).pipe(Layer.provide(HttpServerLive), Layer.provide(AppConfig.layer));

// runMain's reporting is off: it would log the raw cause again, as text.
// reportFailure logs it as JSON, with a database error reduced to diagnostics.
const main = Layer.launch(ServerLive).pipe(
  Effect.tapCause(reportFailure("API failed", databaseFailureRedaction)),
  Effect.provide(LoggingLive),
);

NodeRuntime.runMain(main, { disableErrorReporting: true });
