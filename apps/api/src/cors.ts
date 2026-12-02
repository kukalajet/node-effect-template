import { HttpRouter } from "effect/http";

// Credentials are allowed for the session cookie the API will set. Effect's
// HTTP client sends the caller's trace in `traceparent` and `b3`, which the API
// continues.
const apiCors = (webOrigin: string) =>
  HttpRouter.cors({
    allowedOrigins: [webOrigin],
    allowedHeaders: ["content-type", "traceparent", "b3"],
    credentials: true,
    maxAge: 600,
  });

export { apiCors };
