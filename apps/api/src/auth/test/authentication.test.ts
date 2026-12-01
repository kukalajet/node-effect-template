import { assert, describe, it } from "@effect/vitest";
import { Duration, Effect, Layer, Option, Schema } from "effect";
import {
  HttpApi,
  HttpApiBuilder,
  HttpApiEndpoint,
  HttpApiGroup,
} from "effect/http-api";

import { Api, Authentication } from "@node-effect/api-contract";
import {
  AuthSettings,
  hashToken,
  SessionStore,
  type StoredSession,
} from "@node-effect/application";
import {
  CallerSchema,
  CurrentUser,
  OrganizationId,
  UserId,
} from "@node-effect/domain";

import { serveGroup } from "../../test/group-server.fixtures.ts";
import { webOrigin } from "../../test/request-services.fixtures.ts";
import { loginLinkUrl } from "../auth-http-live.ts";
import { AuthenticationLive } from "../authentication-live.ts";
import { sessionCookieLayer } from "../session-cookie.ts";
import { WebOrigin } from "../web-origin.ts";

// A group of the test's own behind Authentication, so these tests do not
// depend on a feature's routes: one endpoint reads and one changes, and both
// answer with the caller.
const ProbeGroup = HttpApiGroup.make("probes")
  .add(
    HttpApiEndpoint.get("read", "/probe", { success: CallerSchema }),
    HttpApiEndpoint.post("change", "/probe", { success: CallerSchema }),
  )
  .middleware(Authentication);

const ProbeHandlers = HttpApiBuilder.group(
  HttpApi.make(Api.identifier).add(ProbeGroup),
  "probes",
  (handlers) =>
    handlers
      .handle("read", () => CurrentUser.use(Effect.succeed))
      .handle("change", () => CurrentUser.use(Effect.succeed)),
).pipe(Layer.provide(AuthenticationLive));

const serve = serveGroup(ProbeGroup, ProbeHandlers);

const caller = {
  kind: "user" as const,
  userId: Schema.decodeUnknownSync(UserId)(
    "d5b9d3de-fda5-4a78-b8a5-2f3b60634d95",
  ),
  organizationId: Schema.decodeUnknownSync(OrganizationId)(
    "8c1f1f0e-2a53-4f0b-9d4b-6f6c3a1d2e77",
  ),
  role: "admin" as const,
};

const sessionToken = "session-token";

// One session, for `sessionToken`, and how often it was looked for.
const services = (appEnv: "development" | "production" = "development") => {
  const lookups: Array<string> = [];
  const now = new Date();

  const session: StoredSession = {
    id: "5b1f0d0c-6f0e-4d51-8a39-0f7b1f6f2c11",
    userId: caller.userId,
    organizationId: caller.organizationId,
    role: caller.role,
    createdAt: now,
    lastUsedAt: now,
  };

  const layer = Layer.mergeAll(
    Layer.mock(SessionStore, {
      find: (tokenHash) =>
        Effect.gen(function* () {
          lookups.push(tokenHash);
          const known = yield* hashToken(sessionToken);

          return tokenHash === known ? Option.some(session) : Option.none();
        }),
    }),
    Layer.succeed(
      AuthSettings,
      AuthSettings.of({
        sessionIdleTimeout: Duration.hours(24),
        sessionAbsoluteTimeout: Duration.days(7),
        loginLinkUrl: loginLinkUrl("https://api.example.com"),
      }),
    ),
    sessionCookieLayer(appEnv, Duration.days(7)),
    Layer.succeed(WebOrigin, webOrigin),
  );

  return { layer, lookups };
};

const probe = (method: "GET" | "POST", headers: Record<string, string>) =>
  new Request("http://localhost/probe", { method, headers });

const cookie = `session=${sessionToken}`;

describe("AuthenticationLive", () => {
  it("gives the handler the session's caller", async () => {
    const response = await serve(services().layer).fetch(
      probe("GET", { cookie }),
    );

    assert.strictEqual(response.status, 200);
    assert.deepStrictEqual(await response.json(), caller);
  });

  it("lets a request from the web app's origin change data", async () => {
    const response = await serve(services().layer).fetch(
      probe("POST", { cookie, origin: webOrigin }),
    );

    assert.strictEqual(response.status, 200);
  });

  for (const { name, headers } of [
    {
      name: "a sibling subdomain",
      headers: { origin: "https://x.example.com" },
    },
    {
      name: "the same host over http",
      headers: { origin: "http://app.example.com" },
    },
    { name: "no origin", headers: {} },
  ]) {
    it(`answers 403 to a change from ${name}, before reading the session`, async () => {
      const { layer, lookups } = services();

      const response = await serve(layer).fetch(
        probe("POST", { cookie, ...headers }),
      );

      assert.strictEqual(response.status, 403);
      assert.lengthOf(lookups, 0);
    });
  }

  it("answers 401 without a cookie, whatever the origin", async () => {
    const response = await serve(services().layer).fetch(
      probe("POST", { origin: "https://x.example.com" }),
    );

    assert.strictEqual(response.status, 401);
  });

  it("reads only the __Host- cookie in production", async () => {
    const server = serve(services("production").layer);

    const plain = await server.fetch(probe("GET", { cookie }));
    assert.strictEqual(plain.status, 401);

    const prefixed = await server.fetch(
      probe("GET", { cookie: `__Host-session=${sessionToken}` }),
    );

    assert.strictEqual(prefixed.status, 200);
  });
});

describe("loginLinkUrl", () => {
  for (const { base, expected } of [
    {
      base: "https://api.example.com",
      expected: "https://api.example.com/auth/email/callback?token=abc",
    },
    {
      base: "https://example.com/api",
      expected: "https://example.com/api/auth/email/callback?token=abc",
    },
    {
      base: "https://example.com/api/",
      expected: "https://example.com/api/auth/email/callback?token=abc",
    },
  ]) {
    it(`points under ${base}`, () => {
      assert.strictEqual(loginLinkUrl(base)("abc"), expected);
    });
  }
});
