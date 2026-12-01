import { assert, describe, it } from "@effect/vitest";
import { Duration, Effect, Layer, Option, Schema } from "effect";

import { Api } from "@node-effect/api-contract";
import {
  AuthPersistenceFailure,
  type Email,
  EmailSender,
  EmailSendFailed,
  IdentityStore,
  LoginLinkStore,
  type NewLoginLink,
  OrganizationStore,
  SessionStore,
  type StoredSession,
  UserRepository,
} from "@node-effect/application";
import {
  type Organization,
  OrganizationId,
  type User,
  UserId,
  UserNotFound,
} from "@node-effect/domain";

import { serveGroup } from "../../test/group-server.fixtures.ts";
import {
  AuthHttpTest,
  webOrigin,
} from "../../test/request-services.fixtures.ts";
import { AuthHandlers } from "../routes.ts";
import { sessionCookieLayer } from "../session-cookie.ts";

// Serves the auth routes, checking every response against their contract.
const serve = serveGroup(Api.groups.auth, AuthHandlers);

const createdAt = new Date("2026-08-09T12:00:00.000Z");

const user: User = {
  id: Schema.decodeUnknownSync(UserId)("d5b9d3de-fda5-4a78-b8a5-2f3b60634d95"),
  email: "ada@example.com",
  displayName: "ada",
  createdAt,
};

const organization: Organization = {
  id: Schema.decodeUnknownSync(OrganizationId)(
    "8c1f1f0e-2a53-4f0b-9d4b-6f6c3a1d2e77",
  ),
  name: "ada's organization",
  createdAt,
};

const storeFailure = (operation: AuthPersistenceFailure["operation"]) =>
  new AuthPersistenceFailure({
    operation,
    cause: new Error("Unreachable PostgreSQL"),
    diagnostics: { reason: "ConnectionError", code: "ECONNREFUSED" },
  });

type Overrides = {
  readonly send?: EmailSender["Service"]["send"];
  readonly find?: SessionStore["Service"]["find"];
  readonly findUser?: UserRepository["Service"]["findById"];
};

// The services the auth routes use, in memory: every identity is Ada's, an
// owner of her organization.
const authServices = (overrides: Overrides = {}) => {
  const sent: Array<Email> = [];
  const links: Array<NewLoginLink & { consumed?: boolean }> = [];
  const sessions = new Map<string, StoredSession>();

  const layer = Layer.mergeAll(
    AuthHttpTest,
    Layer.succeed(
      EmailSender,
      EmailSender.of({
        send:
          overrides.send ??
          ((email) =>
            Effect.sync(() => {
              sent.push(email);
            })),
      }),
    ),
    Layer.succeed(
      LoginLinkStore,
      LoginLinkStore.of({
        create: (link) =>
          Effect.sync(() => {
            links.push(link);
          }),
        countSince: () => Effect.succeed(0),
        consume: (tokenHash) =>
          Effect.sync(() => {
            const link = links.find(
              (candidate) =>
                candidate.tokenHash === tokenHash && !candidate.consumed,
            );

            if (link === undefined) return Option.none();

            link.consumed = true;

            return Option.some(link.email);
          }),
      }),
    ),
    Layer.succeed(
      IdentityStore,
      IdentityStore.of({ resolve: () => Effect.succeed(user.id) }),
    ),
    Layer.succeed(
      SessionStore,
      SessionStore.of({
        create: (session) =>
          Effect.sync(() => {
            sessions.set(session.tokenHash, {
              id: session.tokenHash,
              userId: session.userId,
              organizationId: organization.id,
              role: "owner",
              createdAt: session.createdAt,
              lastUsedAt: session.createdAt,
            });
          }),
        find:
          overrides.find ??
          ((tokenHash) =>
            Effect.sync(() => Option.fromNullishOr(sessions.get(tokenHash)))),
        touch: () => Effect.void,
        delete: (tokenHash) =>
          Effect.sync(() => {
            sessions.delete(tokenHash);
          }),
      }),
    ),
    Layer.mock(UserRepository, {
      findById: overrides.findUser ?? (() => Effect.succeed(user)),
    }),
    Layer.mock(OrganizationStore, {
      findById: () => Effect.succeed(organization),
    }),
  );

  return { layer, links, sent, sessions };
};

const url = (path: string) => `http://localhost${path}`;

const startLogin = (
  body: string,
  headers: Record<string, string> = { "content-type": "application/json" },
) => new Request(url("/auth/email/start"), { method: "POST", headers, body });

const startAda = () => startLogin(JSON.stringify({ email: "Ada@example.com" }));

// The callback URL's path and query, from the link in the last email.
const linkPath = (sent: ReadonlyArray<Email>) => {
  const link = sent.at(-1)?.text.match(/https:\/\/\S+/)?.[0];

  if (link === undefined) throw new Error("No email with a login link");

  const { pathname, search } = new URL(link);

  return `${pathname}${search}`;
};

// The cookie a response sets, as a request sends it back.
const cookieOf = (response: Response) => {
  const [cookie] = response.headers.getSetCookie();

  if (cookie === undefined) throw new Error("The response sets no cookie");

  return cookie.split(";", 1)[0] ?? "";
};

type Server = ReturnType<typeof serve>;

// Logs Ada in and returns her session cookie.
const logIn = async (server: Server, sent: ReadonlyArray<Email>) => {
  await server.fetch(startAda());
  const response = await server.fetch(new Request(url(linkPath(sent))));

  return cookieOf(response);
};

const me = (cookie?: string) =>
  new Request(url("/auth/me"), {
    headers: cookie === undefined ? {} : { cookie },
  });

const logOut = (headers: Record<string, string>) =>
  new Request(url("/auth/logout"), { method: "POST", headers });

const unauthenticated = {
  error: { code: "UNAUTHENTICATED", message: "Log in to continue" },
};

describe("POST /auth/email/start", () => {
  it("emails a link to the API's callback and answers 202", async () => {
    const services = authServices();
    const server = serve(services.layer);
    const response = await server.fetch(startAda());

    assert.strictEqual(response.status, 202);
    assert.strictEqual(await response.text(), "");
    assert.strictEqual(services.sent[0]?.to, "ada@example.com");

    assert.match(
      services.sent[0]?.text ?? "",
      /https:\/\/api\.example\.com\/auth\/email\/callback\?token=[0-9a-f]{64}\n/,
    );
  });

  it("answers 503 without the reason when the email cannot be sent", async () => {
    const server = serve(
      authServices({
        send: () =>
          Effect.fail(new EmailSendFailed({ reason: "smtp.internal refused" })),
      }).layer,
    );

    const response = await server.fetch(startAda());

    assert.strictEqual(response.status, 503);

    assert.deepStrictEqual(await response.json(), {
      error: {
        code: "EMAIL_UNAVAILABLE",
        message: "The login email could not be sent",
      },
    });
  });

  for (const { name, body } of [
    { name: "an invalid email", body: JSON.stringify({ email: "ada" }) },
    { name: "no email", body: "{}" },
    {
      name: "an unknown field",
      body: JSON.stringify({ email: "ada@example.com", role: "owner" }),
    },
  ]) {
    it(`answers 400 for ${name} and sends nothing`, async () => {
      const services = authServices();
      const response = await serve(services.layer).fetch(startLogin(body));

      assert.strictEqual(response.status, 400);
      assert.lengthOf(services.sent, 0);
    });
  }

  it("answers 415 for a body that is not sent as JSON", async () => {
    const services = authServices();

    const response = await serve(services.layer).fetch(
      startLogin(JSON.stringify({ email: "ada@example.com" }), {
        "content-type": "text/plain",
      }),
    );

    assert.strictEqual(response.status, 415);
    assert.lengthOf(services.sent, 0);
  });

  it("answers 413 for a body over the limit", async () => {
    const response = await serve(authServices().layer).fetch(
      startLogin(JSON.stringify({ email: `${"a".repeat(4096)}@example.com` })),
    );

    assert.strictEqual(response.status, 413);
  });
});

describe("GET /auth/email/callback", () => {
  it("sets the session cookie and sends the browser to the web app", async () => {
    const services = authServices();
    const server = serve(services.layer);

    await server.fetch(startAda());

    const response = await server.fetch(
      new Request(url(linkPath(services.sent))),
    );

    assert.strictEqual(response.status, 302);
    assert.strictEqual(response.headers.get("location"), `${webOrigin}/`);

    assert.match(
      response.headers.getSetCookie()[0] ?? "",
      /^session=[0-9a-f]{64}; Max-Age=604800; Path=\/; HttpOnly; SameSite=Lax$/,
    );

    assert.strictEqual(services.sessions.size, 1);
  });

  it("sends a used or unknown link to the web app without a cookie", async () => {
    const services = authServices();
    const server = serve(services.layer);

    await logIn(server, services.sent);

    for (const path of [
      linkPath(services.sent),
      "/auth/email/callback?token=unknown",
    ]) {
      const response = await server.fetch(new Request(url(path)));

      assert.strictEqual(response.status, 302);

      assert.strictEqual(
        response.headers.get("location"),
        `${webOrigin}/?login=invalid-link`,
      );

      assert.deepStrictEqual(response.headers.getSetCookie(), []);
    }

    assert.strictEqual(services.sessions.size, 1);
  });

  it("answers 400 without a token", async () => {
    const response = await serve(authServices().layer).fetch(
      new Request(url("/auth/email/callback")),
    );

    assert.strictEqual(response.status, 400);
  });
});

describe("GET /auth/me", () => {
  it("returns the user, their organization and their role", async () => {
    const services = authServices();
    const server = serve(services.layer);
    const cookie = await logIn(server, services.sent);
    const response = await server.fetch(me(cookie));

    assert.strictEqual(response.status, 200);

    assert.deepStrictEqual(await response.json(), {
      user: { ...user, createdAt: createdAt.toISOString() },
      organization: { ...organization, createdAt: createdAt.toISOString() },
      role: "owner",
    });
  });

  for (const { name, cookie } of [
    { name: "without a cookie", cookie: undefined },
    { name: "with an empty cookie", cookie: "session=" },
    { name: "with a token no session has", cookie: "session=unknown" },
    {
      name: "with the production cookie's name",
      cookie: "__Host-session=unknown",
    },
  ]) {
    it(`answers 401 ${name}`, async () => {
      const response = await serve(authServices().layer).fetch(me(cookie));

      assert.strictEqual(response.status, 401);
      assert.deepStrictEqual(await response.json(), unauthenticated);
    });
  }

  it("answers 401 when the session's user is gone", async () => {
    const services = authServices({
      findUser: (id) => Effect.fail(new UserNotFound({ id })),
    });

    const server = serve(services.layer);
    const cookie = await logIn(server, services.sent);
    const response = await server.fetch(me(cookie));

    assert.strictEqual(response.status, 401);
  });

  it("answers 500 without details when the session cannot be read", async () => {
    const server = serve(
      authServices({ find: () => Effect.fail(storeFailure("session.find")) })
        .layer,
    );

    const response = await server.fetch(me("session=any"));

    assert.strictEqual(response.status, 500);

    assert.deepStrictEqual(await response.json(), {
      error: {
        code: "DATABASE_ERROR",
        message: "The database operation could not be completed",
      },
    });
  });
});

describe("the session cookie in production", () => {
  it("is Secure and named with the __Host- prefix", async () => {
    const services = authServices();

    const server = serve(
      Layer.mergeAll(
        services.layer,
        sessionCookieLayer("production", Duration.days(7)),
      ),
    );

    await server.fetch(startAda());

    const response = await server.fetch(
      new Request(url(linkPath(services.sent))),
    );

    assert.match(
      response.headers.getSetCookie()[0] ?? "",
      /^__Host-session=[0-9a-f]{64}; Max-Age=604800; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    );
  });
});

describe("POST /auth/logout", () => {
  it("ends the session and clears the cookie", async () => {
    const services = authServices();
    const server = serve(services.layer);
    const cookie = await logIn(server, services.sent);

    const response = await server.fetch(logOut({ cookie, origin: webOrigin }));

    assert.strictEqual(response.status, 204);

    assert.match(
      response.headers.getSetCookie()[0] ?? "",
      /^session=; Max-Age=0; Path=\/; Expires=[^;]+; HttpOnly; SameSite=Lax$/,
    );

    assert.strictEqual(services.sessions.size, 0);
    assert.strictEqual((await server.fetch(me(cookie))).status, 401);
  });

  it("answers 204 without a session", async () => {
    const response = await serve(authServices().layer).fetch(
      logOut({ origin: webOrigin }),
    );

    assert.strictEqual(response.status, 204);
  });

  for (const { name, origin } of [
    { name: "another subdomain", origin: "https://blog.example.com" },
    { name: "no origin", origin: undefined },
  ]) {
    it(`answers 403 from ${name} and keeps the session`, async () => {
      const services = authServices();
      const server = serve(services.layer);
      const cookie = await logIn(server, services.sent);

      const response = await server.fetch(
        logOut(origin === undefined ? { cookie } : { cookie, origin }),
      );

      assert.strictEqual(response.status, 403);

      assert.deepStrictEqual(await response.json(), {
        error: {
          code: "FORBIDDEN_ORIGIN",
          message: "The request comes from another site",
        },
      });

      assert.strictEqual(services.sessions.size, 1);
    });
  }
});
