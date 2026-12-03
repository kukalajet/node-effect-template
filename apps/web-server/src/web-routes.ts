import { Effect, Layer } from "effect";
import {
  HttpEffect,
  HttpRouter,
  HttpServerResponse,
  HttpStaticServer,
} from "effect/http";

type WebRoutesOptions = {
  readonly root: string;
  readonly publicApiUrl: string;
};

// Vite names files under assets/ by a hash of their content, so they never
// change. Anything else, index.html above all, is checked on each load, so a
// release shows on the next one.
const immutable = "public, max-age=31536000, immutable";
const revalidate = "no-cache";

const contentSecurityPolicy = (apiOrigin: string) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin}`,
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

const securityHeaders = (apiOrigin: string) => ({
  "content-security-policy": contentSecurityPolicy(apiOrigin),
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
});

const cacheControlFor = (url: string) => {
  if (url.startsWith("/assets/")) return immutable;

  return revalidate;
};

const responseHeaders = (apiOrigin: string) =>
  HttpRouter.middleware(
    HttpEffect.withPreResponseHandler((request, response) => {
      const withSecurity = HttpServerResponse.setHeaders(
        response,
        securityHeaders(apiOrigin),
      );

      if (response.headers["cache-control"] !== undefined) {
        return Effect.succeed(withSecurity);
      }

      return Effect.succeed(
        HttpServerResponse.setHeader(
          withSecurity,
          "cache-control",
          cacheControlFor(request.url),
        ),
      );
    }),
    { global: true },
  );

// A dev server answers this path from apps/web/public instead.
const runtimeConfig = (publicApiUrl: string) =>
  HttpRouter.add(
    "GET",
    "/config.json",
    HttpServerResponse.jsonUnsafe(
      { apiUrl: publicApiUrl },
      { headers: { "cache-control": "no-store" } },
    ),
  );

const staticFiles = (root: string) =>
  HttpStaticServer.layer({ root, spa: true });

const WebRoutes = ({ root, publicApiUrl }: WebRoutesOptions) =>
  Layer.mergeAll(
    runtimeConfig(publicApiUrl),
    staticFiles(root),
    responseHeaders(new URL(publicApiUrl).origin),
  );

export { WebRoutes, type WebRoutesOptions };
