import { Effect, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

// What /config.json holds. In production the web server writes it from
// PUBLIC_API_URL, so one build runs against any API. In development and
// `vp preview`, public/config.json names the /api path they forward.
const RuntimeConfig = Schema.Struct({ apiUrl: Schema.String });

// The API's URL, from the config the page's own origin serves. A relative
// apiUrl, such as /api, is taken against that origin.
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
