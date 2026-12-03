import { Effect } from "effect";
import { type HttpApiError, HttpApiMiddleware } from "effect/http-api";

import {
  BadRequestResponse,
  RequestValidation,
} from "@node-effect/api-contract";

// The other kinds fail to encode the server's own response: internal errors.
const clientInputKinds = new Set<HttpApiError.HttpApiSchemaError["kind"]>([
  "Params",
  "Query",
  "Headers",
  "Payload",
]);

const RequestValidationLive = HttpApiMiddleware.layerSchemaErrorTransform(
  RequestValidation,
  (error) => {
    if (clientInputKinds.has(error.kind)) {
      return Effect.fail(BadRequestResponse.body);
    }

    return Effect.fail(error);
  },
);

export { RequestValidationLive };
