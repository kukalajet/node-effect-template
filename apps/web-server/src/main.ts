import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { LoggingLive, webServerConfig } from "@node-effect/config";

import { WebRoutes } from "./web-routes.ts";

// What `pnpm build:web` writes, which the image copies from its check stage.
const webAppRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));

// As in apps/api/src/main.ts: cloudflared keeps an idle connection for 90 s,
// so Node keeps it open longer and leaves closing it to cloudflared.
const keepAliveTimeoutMs = 95_000;

const createHttpServer = () =>
  createServer({ keepAliveTimeout: keepAliveTimeoutMs });

const ServerLive = Layer.unwrap(
  Effect.map(webServerConfig, (config) =>
    HttpRouter.serve(
      WebRoutes({ root: webAppRoot, publicApiUrl: config.publicApiUrl }),
      { disableLogger: true },
    ).pipe(
      Layer.provide(
        NodeHttpServer.layer(createHttpServer, {
          host: config.host,
          port: config.port,
          gracefulShutdownTimeout: "10 seconds",
        }),
      ),
    ),
  ),
);

// Logs a failure to start, such as a missing PUBLIC_API_URL, as JSON inside
// LoggingLive, rather than runMain's own text report.
const main = Layer.launch(ServerLive).pipe(
  Effect.tapCause((cause) => Effect.logError("Web server failed", cause)),
  Effect.provide(LoggingLive),
);

NodeRuntime.runMain(main, { disableErrorReporting: true });
