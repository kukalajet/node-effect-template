import { Context, Effect, Option, Schema, Stream } from "effect";
import { HttpServerRequest } from "effect/http";
import type { HttpApiEndpoint } from "effect/http-api";

import {
  BadRequestResponse,
  JsonBodyLimit,
  PayloadTooLargeResponse,
  UnsupportedMediaTypeResponse,
} from "@node-effect/api-contract";

type BodyEndpoint = HttpApiEndpoint.ConstraintRequest & {
  readonly payload: HttpApiEndpoint.PayloadMap;
  readonly annotations: Context.Context<never>;
};

type JsonPayload<Endpoint> =
  HttpApiEndpoint.Payload<Endpoint> extends infer S extends Schema.Top
    ? S
    : never;

// A Content-Type's media type ends where its parameters begin, such as
// "; charset=utf-8", and is not case-sensitive (RFC 9110, section 8.3.1).
const isJsonContentType = (contentType: string | undefined) =>
  contentType?.split(";", 1)[0]?.trim().toLowerCase() === "application/json";

// A page on another site can make a browser post text/plain, or a body with no
// content type, without a CORS preflight, and application/json only with one.
// Refusing the rest, before reading the body, keeps such a page from posting
// JSON with a user's cookies.
const requireJsonContentType = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;

  if (!isJsonContentType(request.headers["content-type"])) {
    return yield* Effect.fail(UnsupportedMediaTypeResponse.body);
  }
});

type CollectedBody = {
  readonly chunks: Array<Uint8Array>;
  readonly byteLength: number;
};

// Stops reading as soon as the body passes `maxBytes`, whatever the
// Content-Length header claims.
const collectBody = (maxBytes: number) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;

    return yield* request.stream.pipe(
      Stream.runFoldEffect(
        (): CollectedBody => ({ chunks: [], byteLength: 0 }),
        (body, chunk) => {
          const byteLength = body.byteLength + chunk.byteLength;
          if (byteLength > maxBytes) {
            return Effect.fail(PayloadTooLargeResponse.body);
          }

          body.chunks.push(chunk);

          return Effect.succeed({ chunks: body.chunks, byteLength });
        },
      ),
    );
  });

const joinBodyChunks = (body: CollectedBody): Uint8Array => {
  const bytes = new Uint8Array(body.byteLength);
  let offset = 0;

  for (const chunk of body.chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
};

// Invalid UTF-8 would be stored as U+FFFD, so it is refused here, for every
// string of every endpoint.
const textDecoder = new TextDecoder("utf-8", { fatal: true });

const decodeUtf8 = (bytes: Uint8Array) =>
  Effect.try({
    try: () => textDecoder.decode(bytes),
    catch: () => BadRequestResponse.body,
  });

// Valid UTF-8 can still escape a lone surrogate, such as "\ud800", in a string
// or a key.
const requireWellFormedStrings = (key: string, value: unknown) => {
  const isWellFormed =
    key.isWellFormed() && (typeof value !== "string" || value.isWellFormed());

  if (!isWellFormed) {
    throw new SyntaxError("A JSON string has a lone surrogate");
  }

  return value;
};

const jsonPayloadSchema = (endpoint: BodyEndpoint) => {
  for (const payload of endpoint.payload.values()) {
    if (payload.encoding._tag === "Json" && "schemas" in payload) {
      return payload.schemas[0];
    }
  }

  return undefined;
};

// A contract without a JSON payload or a limit is a bug, so this dies.
const jsonBody = <Endpoint extends BodyEndpoint>(endpoint: Endpoint) => {
  const schema = jsonPayloadSchema(endpoint);
  const maxBytes = Context.getOption(endpoint.annotations, JsonBodyLimit);

  if (schema === undefined) {
    return Effect.die(
      new Error(`Endpoint ${endpoint.identifier} declares no JSON payload`),
    );
  }

  if (Option.isNone(maxBytes)) {
    return Effect.die(
      new Error(`Endpoint ${endpoint.identifier} declares no JsonBodyLimit`),
    );
  }

  const decodeBody = Schema.decodeUnknownEffect(
    Schema.fromJsonString(schema, { reviver: requireWellFormedStrings }),
    { onExcessProperty: "error" },
  );

  // SAFETY: `schema` is the JSON payload `endpoint` declares, so it decodes to
  // that payload's type and needs its decoding services; the endpoint's
  // payload map only forgets which schema it holds.
  return requireJsonContentType.pipe(
    Effect.andThen(collectBody(maxBytes.value)),
    Effect.map(joinBodyChunks),
    Effect.flatMap(decodeUtf8),
    Effect.flatMap(decodeBody),
    Effect.catchTags({
      HttpServerError: () => Effect.fail(BadRequestResponse.body),
      SchemaError: () => Effect.fail(BadRequestResponse.body),
    }),
  ) as Effect.Effect<
    JsonPayload<Endpoint>["Type"],
    | typeof BadRequestResponse.body
    | typeof PayloadTooLargeResponse.body
    | typeof UnsupportedMediaTypeResponse.body,
    | HttpServerRequest.HttpServerRequest
    | JsonPayload<Endpoint>["DecodingServices"]
  >;
};

// What a raw handler receives for an endpoint with a JSON body. `handle` passes
// a decoded `payload`, which this type refuses.
type RawBodyRequest = {
  readonly endpoint: BodyEndpoint;
  readonly payload?: never;
};

// An endpoint without the 413, the 415 or RequestValidation does not compile,
// nor does `handle` in place of `handleRaw`: it reads the body with no limit.
const jsonBodyHandler =
  <Request extends RawBodyRequest, A, E, R>(
    handler: (
      body: JsonPayload<Request["endpoint"]>["Type"],
      request: Request,
    ) => Effect.Effect<A, E, R>,
  ) =>
  (request: Request) =>
    jsonBody<Request["endpoint"]>(request.endpoint).pipe(
      Effect.flatMap((body) => handler(body, request)),
    );

export { jsonBodyHandler };
