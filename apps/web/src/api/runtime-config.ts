import { Effect, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

// The web server writes /config.json from PUBLIC_API_URL, so one build runs
// against any API; in development it is public/config.json.
const RuntimeConfig = Schema.Struct({ apiUrl: Schema.String });

const loadApiUrl = (origin: string) =>
  Effect.gen(function* () {
    const client = (yield* HttpClient.HttpClient).pipe(
      HttpClient.filterStatusOk,
    );

    const response = yield* client.get(new URL("/config.json", origin));

    const config =
      yield* HttpClientResponse.schemaBodyJson(RuntimeConfig)(response);

    return new URL(config.apiUrl, origin);
  });

export { loadApiUrl };
