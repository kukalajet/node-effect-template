import { HttpRouter } from "effect/http";

// Credentials for the session cookie the API will set; `traceparent` and `b3`
// carry the caller's trace.
const apiCors = (webOrigin: string) =>
  HttpRouter.cors({
    allowedOrigins: [webOrigin],
    allowedHeaders: ["content-type", "traceparent", "b3"],
    credentials: true,
    maxAge: 600,
  });

export { apiCors };
