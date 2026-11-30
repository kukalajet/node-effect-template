import { Effect, Layer } from "effect";
import {
  HttpEffect,
  HttpRouter,
  HttpServerResponse,
  HttpStaticServer,
} from "effect/http";

type WebRoutesOptions = {
  // The built web app: apps/web/dist.
  readonly root: string;
  // The API URL the page calls, from PUBLIC_API_URL.
  readonly publicApiUrl: string;
};

// Vite names every file under assets/ by a hash of its content, so a file
// there never changes and browsers keep it for a year. Every other file, and
// index.html above all, is checked again on each load, so a release reaches
// the next page load.
const immutable = "public, max-age=31536000, immutable";
const revalidate = "no-cache";

// The page loads only its own scripts, styles and images, and calls only its
// own origin, for /config.json, and the API. No other site may frame it.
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

// Sets the security headers on every response, the 404s included, and the
// cache policy on every response that has none.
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

// The settings the page reads before it mounts, so one build runs against any
// API. A dev server answers this path from apps/web/public instead.
const runtimeConfig = (publicApiUrl: string) =>
  HttpRouter.add(
    "GET",
    "/config.json",
    HttpServerResponse.jsonUnsafe(
      { apiUrl: publicApiUrl },
      { headers: { "cache-control": "no-store" } },
    ),
  );

// The built files. A path with no file extension that accepts HTML gets
// index.html, so a link to any page of the app loads it.
const staticFiles = (root: string) =>
  HttpStaticServer.layer({ root, spa: true });

// The web app's routes: its runtime config, its files and the headers on every
// response.
const WebRoutes = ({ root, publicApiUrl }: WebRoutesOptions) =>
  Layer.mergeAll(
    runtimeConfig(publicApiUrl),
    staticFiles(root),
    responseHeaders(new URL(publicApiUrl).origin),
  );

export { WebRoutes, type WebRoutesOptions };
