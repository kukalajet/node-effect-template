import { Context, Effect } from "effect";
import { HttpServerRequest } from "effect/http";

import { ForbiddenOriginResponse } from "@node-effect/api-contract";

// The origin browsers load the web app from (WEB_ORIGIN).
class WebOrigin extends Context.Service<WebOrigin, string>()(
  "@node-effect/api/WebOrigin",
) {}

// Methods that only read, which a browser may send from anywhere.
const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

// Refuses a request that changes data unless it comes from the web app's
// origin. SameSite=Lax does not: it sends the session cookie with a POST from
// any subdomain of the same site, so a page on a sibling subdomain could act
// as the user. A browser sets Origin on such a request, and a page cannot
// change it.
const requireWebOrigin = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const webOrigin = yield* WebOrigin;

  if (safeMethods.has(request.method)) return;

  if (request.headers["origin"] !== webOrigin) {
    return yield* Effect.fail(ForbiddenOriginResponse.body);
  }
});

export { requireWebOrigin, WebOrigin };
