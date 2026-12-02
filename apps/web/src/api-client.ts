import { Context, Layer, Schema } from "effect";
import { HttpClientError } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { Api, PublicErrorEnvelope } from "@node-effect/api-contract";

class ApiClient extends Context.Service<
  ApiClient,
  HttpApiClient.ForApi<typeof Api>
>()("@node-effect/web/ApiClient") {
  static readonly layer = (baseUrl: URL) =>
    Layer.effect(ApiClient, HttpApiClient.make(Api, { baseUrl }));
}

const isPublicError = Schema.is(PublicErrorEnvelope);

// From 502 up, the answer comes from a proxy in front of the API that could not
// reach it: the dev server's proxy answers 502, and Cloudflare 52x or 530. No
// route the page calls declares a status that high.
const firstUnreachableStatus = 502;

// A call that got no answer the contract describes: no answer at all, an error
// status the contract does not declare for the call, or a body that is not
// what the contract says it is.
const describeHttpFailure = (failure: HttpClientError.HttpClientError) => {
  const status = failure.response?.status;

  if (status === undefined || status >= firstUnreachableStatus) {
    return "The API could not be reached";
  }

  if (status >= 400) return `The API answered with status ${status}`;

  return "The API sent an answer this page could not read";
};

// The page's messages for a failed call end without a full stop, like the
// API's own.
const describeApiFailure = (failure: unknown): string => {
  if (isPublicError(failure)) return failure.error.message;

  if (HttpClientError.isHttpClientError(failure)) {
    return describeHttpFailure(failure);
  }

  return "The API sent an answer this page could not read";
};

export { ApiClient, describeApiFailure };
