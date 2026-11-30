import { assert, describe, it } from "@effect/vitest";
import { Effect, Exit, Layer } from "effect";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import { loadApiUrl } from "../runtime-config.ts";

const origin = "https://app.example.com";

// The page's origin answers /config.json with `body` and `status`, and records
// the URL it was asked for.
const serving = (status: number, body: string, asked: Array<string>) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request: HttpClientRequest.HttpClientRequest) => {
      asked.push(request.url);

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(body, {
            status,
            headers: { "content-type": "application/json" },
          }),
        ),
      );
    }),
  );

describe("loadApiUrl", () => {
  it.effect("reads an absolute API URL from the page's own origin", () =>
    Effect.gen(function* () {
      const asked: Array<string> = [];

      const url = yield* loadApiUrl(origin).pipe(
        Effect.provide(
          serving(200, '{"apiUrl":"https://api.example.com"}', asked),
        ),
      );

      assert.strictEqual(url.href, "https://api.example.com/");
      assert.deepStrictEqual(asked, ["https://app.example.com/config.json"]);
    }),
  );

  it.effect("takes a relative API URL against the page's origin", () =>
    Effect.gen(function* () {
      const url = yield* loadApiUrl(origin).pipe(
        Effect.provide(serving(200, '{"apiUrl":"/api"}', [])),
      );

      assert.strictEqual(url.href, "https://app.example.com/api");
    }),
  );

  for (const [name, status, body] of [
    ["an error status", 404, '{"apiUrl":"/api"}'],
    ["a body without apiUrl", 200, "{}"],
    ["a body that is not JSON", 200, "<!doctype html>"],
  ] as const) {
    it.effect(`fails on ${name}`, () =>
      Effect.gen(function* () {
        const exit = yield* Effect.exit(
          loadApiUrl(origin).pipe(Effect.provide(serving(status, body, []))),
        );

        assert.isTrue(Exit.isFailure(exit));
      }),
    );
  }
});
