import { HttpApiMiddleware } from "effect/http-api";

import type { CurrentUser } from "@node-effect/domain";

import {
  DatabaseErrorResponse,
  ForbiddenOriginResponse,
  UnauthorizedResponse,
} from "./api-schemas.ts";

// An endpoint or group behind this middleware needs a logged-in caller, whom
// its handler reads as CurrentUser. Without a valid session it answers
// 401 UNAUTHENTICATED, and a request that changes data from any origin but the
// web app's 403 FORBIDDEN_ORIGIN. The API implements it; a browser sends the
// session cookie by itself, so a client needs nothing.
class Authentication extends HttpApiMiddleware.Service<
  Authentication,
  { provides: CurrentUser }
>()("@node-effect/api-contract/Authentication", {
  error: [
    UnauthorizedResponse.schema,
    ForbiddenOriginResponse.schema,
    DatabaseErrorResponse.schema,
  ],
}) {}

export { Authentication };
