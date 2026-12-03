import { HealthHandlers } from "#/health";
import { UserHandlers } from "#/users";
import { Effect, Layer } from "effect";
import { HttpEffect, HttpRouter, HttpServerResponse } from "effect/http";
import { HttpApiBuilder, HttpApiSwagger } from "effect/http-api";

import {
  Api,
  InternalErrorResponse,
  NotFoundResponse,
} from "@node-effect/api-contract";

// The router answers 404 and 500 itself, without a body; these put them in the
// public error envelope.
const serverErrorResponses = [NotFoundResponse, InternalErrorResponse].map(
  ({ status, body }) => HttpServerResponse.jsonUnsafe(body, { status }),
);

const inEnvelope = (response: HttpServerResponse.HttpServerResponse) => {
  if (response.body._tag !== "Empty") return response;

  return (
    serverErrorResponses.find(({ status }) => status === response.status) ??
    response
  );
};

// Replaces only the response: the request still fails with its cause, which
// the access log reads.
const ServerErrorEnvelope = HttpRouter.middleware(
  HttpEffect.withPreResponseHandler((_request, response) =>
    Effect.succeed(inEnvelope(response)),
  ),
  { global: true },
);

const ApiRoutes = Layer.mergeAll(
  HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
    Layer.provide(Layer.mergeAll(HealthHandlers, UserHandlers)),
  ),
  HttpApiSwagger.layer(Api, { path: "/docs" }),
  ServerErrorEnvelope,
);

export { ApiRoutes };
