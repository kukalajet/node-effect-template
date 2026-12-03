import { Context, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

import { Api } from "@node-effect/api-contract";

class ApiClient extends Context.Service<
  ApiClient,
  HttpApiClient.ForApi<typeof Api>
>()("@node-effect/web/ApiClient") {
  static readonly layer = (baseUrl: URL) =>
    Layer.effect(ApiClient, HttpApiClient.make(Api, { baseUrl }));
}

export { ApiClient };
