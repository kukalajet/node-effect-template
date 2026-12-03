import { HttpApiMiddleware } from "effect/http-api";

import { BadRequestResponse } from "./api-schemas.ts";

// Answers a schema error in the path, query, headers or payload with 400
// INVALID_REQUEST, so every endpoint of the group declares it.
class RequestValidation extends HttpApiMiddleware.Service<RequestValidation>()(
  "@node-effect/api-contract/RequestValidation",
  { error: BadRequestResponse.schema },
) {}

export { RequestValidation };
