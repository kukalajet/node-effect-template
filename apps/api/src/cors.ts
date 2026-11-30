import { HttpRouter } from "effect/http";

// Lets the web app, served from `webOrigin` (WEB_ORIGIN), call the API from
// the browser, and no other origin. Credentials are allowed for the session
// cookie the API will set. Effect's HTTP client sends the caller's trace in
// `traceparent` and `b3`, which the API continues. A browser caches a preflight
// for 10 minutes.
const apiCors = (webOrigin: string) =>
  HttpRouter.cors({
    allowedOrigins: [webOrigin],
    allowedHeaders: ["content-type", "traceparent", "b3"],
    credentials: true,
    maxAge: 600,
  });

export { apiCors };
