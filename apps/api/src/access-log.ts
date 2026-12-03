import { type Cause, Clock, Effect, Exit, Option } from "effect";
import {
  HttpMiddleware,
  HttpServerError,
  HttpServerRequest,
  type HttpServerResponse,
} from "effect/http";

import { redactPersistenceFailures } from "@node-effect/application";

// Polled every few seconds: only a failing probe is worth a line.
const healthProbePaths = new Set(["/health/live", "/health/ready"]);

const isServerError = (status: number) => status >= 500;

const isPassingHealthProbe = (path: string, status: number) =>
  healthProbePaths.has(path) && status < 400;

// Cloudflare's request id, such as 8f1d2c3b4a5e6f70-FRA. Any client can send
// one, with bytes such as 0x85 or 0x9b that some log readers take for a line
// break or a terminal command, so only a short, plain value is logged.
const cfRayPattern = /^[0-9A-Za-z-]{1,64}$/;

const cfRayOf = (request: HttpServerRequest.HttpServerRequest) => {
  const cfRay = request.headers["cf-ray"];

  if (cfRay === undefined || !cfRayPattern.test(cfRay)) return undefined;

  return cfRay;
};

const pathEnd = /[?#]/;

// The query string can carry tokens or personal data, so only the path is
// logged.
const pathOf = (url: string) => {
  const end = url.search(pathEnd);

  return end === -1 ? url : url.slice(0, end);
};

type Outcome = {
  readonly response: HttpServerResponse.HttpServerResponse;
  readonly cause: Option.Option<Cause.Cause<unknown>>;
};

const outcomeOf = <E>(
  exit: Exit.Exit<HttpServerResponse.HttpServerResponse, E>,
): Outcome => {
  if (Exit.isSuccess(exit)) {
    return { response: exit.value, cause: Option.none() };
  }

  const [response, cause] = HttpServerError.causeResponseStripped(exit.cause);

  return { response, cause };
};

// Redacted, since a persistence failure carries SQL and stored values. A 4xx
// is the client's doing, so only server errors log their cause.
const serverErrorCause = (outcome: Outcome) => {
  if (!isServerError(outcome.response.status)) return [];

  return Option.match(outcome.cause, {
    onNone: () => [],
    onSome: (cause) => [redactPersistenceFailures(cause)],
  });
};

// Replaces Effect's built-in logger, which logs every request at Info with the
// raw cause.
const accessLog = HttpMiddleware.make((app) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const startedAt = yield* Clock.currentTimeMillis;
    const exit = yield* Effect.exit(app);
    const durationMs = (yield* Clock.currentTimeMillis) - startedAt;
    const outcome = outcomeOf(exit);
    const path = pathOf(request.url);
    const status = outcome.response.status;

    if (isPassingHealthProbe(path, status)) return yield* exit;

    const level = isServerError(status) ? "Error" : "Info";
    const cfRay = cfRayOf(request);

    yield* Effect.logWithLevel(level)(
      "Sent HTTP response",
      ...serverErrorCause(outcome),
    ).pipe(
      Effect.annotateLogs({
        method: request.method,
        path,
        status,
        durationMs,
        ...(cfRay === undefined ? {} : { cfRay }),
      }),
    );

    return yield* exit;
  }),
);

export { accessLog };
