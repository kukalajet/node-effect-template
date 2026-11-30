import { fileURLToPath } from "node:url";

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { assert, describe, it } from "@effect/vitest";
import { Layer } from "effect";
import { HttpRouter } from "effect/http";

import { WebRoutes } from "../web-routes.ts";

// A stand-in for apps/web/dist: index.html and one hashed asset.
const root = fileURLToPath(new URL("site", import.meta.url));
const publicApiUrl = "https://api.example.com";

const serve = () =>
  HttpRouter.toWebHandler(
    WebRoutes({ root, publicApiUrl }).pipe(
      Layer.provide(NodeHttpServer.layerHttpServices),
    ),
    { disableLogger: true },
  );

const get = (path: string, accept = "text/html") =>
  new Request(`http://localhost${path}`, { headers: { accept } });

describe("WebRoutes", () => {
  it("hands the page the API URL, never cached", async () => {
    const { dispose, handler } = serve();

    try {
      const response = await handler(get("/config.json", "application/json"));

      assert.strictEqual(response.status, 200);
      assert.deepStrictEqual(await response.json(), { apiUrl: publicApiUrl });
      assert.strictEqual(response.headers.get("cache-control"), "no-store");
    } finally {
      await dispose();
    }
  });

  it("serves index.html for / and for any page of the app", async () => {
    const { dispose, handler } = serve();

    try {
      for (const path of ["/", "/users", "/users/42"]) {
        const response = await handler(get(path));

        assert.strictEqual(response.status, 200, path);
        assert.include(await response.text(), "Fixture page", path);
        assert.match(response.headers.get("content-type") ?? "", /^text\/html/);
        assert.strictEqual(response.headers.get("cache-control"), "no-cache");
      }
    } finally {
      await dispose();
    }
  });

  it("serves a hashed asset for a year", async () => {
    const { dispose, handler } = serve();

    try {
      const response = await handler(get("/assets/app-3f2a9c1e.js", "*/*"));

      assert.strictEqual(response.status, 200);
      assert.include(await response.text(), "fixture");

      assert.strictEqual(
        response.headers.get("cache-control"),
        "public, max-age=31536000, immutable",
      );
    } finally {
      await dispose();
    }
  });

  it("answers 404 for a missing file, not index.html", async () => {
    const { dispose, handler } = serve();

    try {
      for (const path of ["/assets/missing.js", "/favicon.ico"]) {
        const response = await handler(get(path, "*/*"));

        assert.strictEqual(response.status, 404, path);
      }
    } finally {
      await dispose();
    }
  });

  it("serves nothing outside the built files", async () => {
    const { dispose, handler } = serve();

    try {
      for (const path of [
        "/../web-routes.test.ts",
        "/%2e%2e/web-routes.test.ts",
      ]) {
        const response = await handler(get(path, "*/*"));

        assert.strictEqual(response.status, 404, path);
        assert.notInclude(await response.text(), "WebRoutes", path);
      }
    } finally {
      await dispose();
    }
  });

  it("sets the security headers on every response", async () => {
    const { dispose, handler } = serve();

    try {
      for (const request of [
        get("/"),
        get("/config.json", "application/json"),
        get("/assets/missing.js", "*/*"),
      ]) {
        const response = await handler(request);
        const csp = response.headers.get("content-security-policy") ?? "";

        assert.include(csp, "default-src 'none'");
        assert.include(csp, "connect-src 'self' https://api.example.com");
        assert.include(csp, "frame-ancestors 'none'");
        assert.strictEqual(response.headers.get("x-frame-options"), "DENY");

        assert.strictEqual(
          response.headers.get("x-content-type-options"),
          "nosniff",
        );

        assert.strictEqual(
          response.headers.get("referrer-policy"),
          "strict-origin-when-cross-origin",
        );
      }
    } finally {
      await dispose();
    }
  });
});
