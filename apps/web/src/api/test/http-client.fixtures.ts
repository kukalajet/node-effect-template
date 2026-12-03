import { Layer } from "effect";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import { ApiClient } from "../api-client.ts";

const textResponse = (
  request: HttpClientRequest.HttpClientRequest,
  status: number,
  body: string,
  contentType: string,
) =>
  HttpClientResponse.fromWeb(
    request,
    new Response(body, { status, headers: { "content-type": contentType } }),
  );

const jsonResponse = (
  request: HttpClientRequest.HttpClientRequest,
  status: number,
  body: unknown,
) => textResponse(request, status, JSON.stringify(body), "application/json");

const apiClientOver = (client: HttpClient.HttpClient) =>
  ApiClient.layer(new URL("http://api.test")).pipe(
    Layer.provide(Layer.succeed(HttpClient.HttpClient, client)),
  );

export { apiClientOver, jsonResponse, textResponse };
