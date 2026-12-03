import { Schema } from "effect";
import { HttpClientError } from "effect/http";

import { PublicErrorEnvelope } from "@node-effect/api-contract";

const isPublicError = Schema.is(PublicErrorEnvelope);

// From 502 up, a proxy that could not reach the API answers: the dev server
// 502, Cloudflare 52x and 530. No route declares a status that high.
const firstUnreachableStatus = 502;

const describeHttpFailure = (failure: HttpClientError.HttpClientError) => {
  const status = failure.response?.status;

  if (status === undefined || status >= firstUnreachableStatus) {
    return "The API could not be reached";
  }

  if (status >= 400) return `The API answered with status ${status}`;

  return "The API sent an answer this page could not read";
};

// Without a full stop, like the API's messages: callers add one.
const describeApiFailure = (failure: unknown): string => {
  if (isPublicError(failure)) return failure.error.message;

  if (HttpClientError.isHttpClientError(failure)) {
    return describeHttpFailure(failure);
  }

  return "The API sent an answer this page could not read";
};

export { describeApiFailure };
