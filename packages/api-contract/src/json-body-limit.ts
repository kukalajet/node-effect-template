import { Context } from "effect";

// Read by the API's jsonBodyHandler (apps/api/src/request-body.ts).
class JsonBodyLimit extends Context.Service<JsonBodyLimit, number>()(
  "@node-effect/api-contract/JsonBodyLimit",
) {}

const withJsonBodyLimit =
  (maxBytes: number) =>
  <
    Endpoint extends {
      readonly annotate: (key: typeof JsonBodyLimit, value: number) => Endpoint;
    },
  >(
    endpoint: Endpoint,
  ) =>
    endpoint.annotate(JsonBodyLimit, maxBytes);

export { JsonBodyLimit, withJsonBodyLimit };
