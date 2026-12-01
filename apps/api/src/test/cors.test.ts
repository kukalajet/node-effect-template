import { assert, describe, it } from "@effect/vitest";
import { Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";

import { ApiRoutes, provideRequestServices } from "../app.ts";
import { apiCors } from "../cors.ts";

import { RequestServicesTest, webOrigin } from "./request-services.fixtures.ts";

const TestRoutes = Layer.mergeAll(
  ApiRoutes.pipe(provideRequestServices(RequestServicesTest)),
  apiCors(webOrigin),
).pipe(Layer.provide(HttpServer.layerServices));

const serve = () =>
  HttpRouter.toWebHandler(TestRoutes, { disableLogger: true });

const preflight = (origin: string) =>
  new Request("http://localhost/users", {
    method: "OPTIONS",
    headers: {
      origin,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type,traceparent,b3",
    },
  });

describe("apiCors", () => {
  it("allows the web app's origin, with credentials, on a preflight", async () => {
    const { dispose, handler } = serve();

    try {
      const response = await handler(preflight(webOrigin));

      assert.strictEqual(response.status, 204);

      assert.strictEqual(
        response.headers.get("access-control-allow-origin"),
        webOrigin,
      );

      assert.strictEqual(
        response.headers.get("access-control-allow-credentials"),
        "true",
      );

      assert.include(
        response.headers.get("access-control-allow-methods") ?? "",
        "POST",
      );

      assert.strictEqual(
        response.headers.get("access-control-allow-headers"),
        "content-type,traceparent,b3",
      );
    } finally {
      await dispose();
    }
  });

  it("allows the web app's origin on a request", async () => {
    const { dispose, handler } = serve();

    try {
      const response = await handler(
        new Request("http://localhost/users", {
          headers: { origin: webOrigin },
        }),
      );

      assert.strictEqual(response.status, 200);

      assert.strictEqual(
        response.headers.get("access-control-allow-origin"),
        webOrigin,
      );

      assert.include(response.headers.get("vary") ?? "", "Origin");
    } finally {
      await dispose();
    }
  });

  it("names only the web app's origin for any other origin", async () => {
    const { dispose, handler } = serve();

    try {
      const response = await handler(preflight("https://evil.example.com"));

      assert.strictEqual(
        response.headers.get("access-control-allow-origin"),
        webOrigin,
      );
    } finally {
      await dispose();
    }
  });
});
