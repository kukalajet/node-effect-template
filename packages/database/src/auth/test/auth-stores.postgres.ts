import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Option, Schema } from "effect";
import { SqlClient } from "effect/sql";

import {
  IdentityStore,
  LoginLinkStore,
  OrganizationStore,
  SessionStore,
  type VerifiedIdentity,
} from "@node-effect/application";
import {
  DisplayName,
  Email,
  OrganizationId,
  OrganizationName,
} from "@node-effect/domain";

import { OrganizationStoreLive } from "../../organizations/organization-store-live.ts";
import { withMigratedDatabase } from "../../test/migrated-database.fixtures.ts";
import { IdentityStoreLive } from "../identity-store-live.ts";
import { LoginLinkStoreLive } from "../login-link-store-live.ts";
import { SessionStoreLive } from "../session-store-live.ts";

const withAuthDatabase = withMigratedDatabase(
  Layer.mergeAll(
    IdentityStoreLive,
    LoginLinkStoreLive,
    OrganizationStoreLive,
    SessionStoreLive,
  ),
);

const decodeEmail = Schema.decodeUnknownSync(Email);

const identityOf = (address: string, name: string): VerifiedIdentity => ({
  provider: "email",
  subject: address,
  email: decodeEmail(address),
  displayName: Schema.decodeUnknownSync(DisplayName)(name),
  organizationName: Schema.decodeUnknownSync(OrganizationName)(
    `${name}'s organization`,
  ),
});

const ada = identityOf("ada@example.com", "ada");
const grace = identityOf("grace@example.com", "grace");

const noon = new Date("2026-08-09T12:00:00.000Z");

const minutesAfterNoon = (minutes: number) =>
  new Date(noon.getTime() + minutes * 60_000);

const countRows = (table: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;

    const rows = yield* sql.unsafe<{ count: number }>(
      `select count(*)::int as count from ${table}`,
    );

    return rows[0]?.count;
  });

describe("IdentityStoreLive on PostgreSQL", () => {
  it.live("creates a user who owns a new organization, once", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sql = yield* SqlClient.SqlClient;

      const userId = yield* identities.resolve(ada);

      assert.deepStrictEqual(
        yield* sql`select u.email, u.display_name, o.name, m.role
          from users u
          join memberships m on m.user_id = u.id
          join organizations o on o.id = m.organization_id
          where u.id = ${userId}`,
        [
          {
            email: "ada@example.com",
            display_name: "ada",
            name: "ada's organization",
            role: "owner",
          },
        ],
      );

      // Logging in again is the same user, with nothing new.
      assert.strictEqual(yield* identities.resolve(ada), userId);

      for (const table of ["users", "organizations", "identities"]) {
        assert.strictEqual(yield* countRows(table), 1, table);
      }
    }).pipe(withAuthDatabase),
  );

  it.live("gives each new user an organization of their own", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;

      const first = yield* identities.resolve(ada);
      const second = yield* identities.resolve(grace);

      assert.notStrictEqual(first, second);
      assert.strictEqual(yield* countRows("organizations"), 2);
    }).pipe(withAuthDatabase),
  );

  it.live("links a user who has the email and no organization yet", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sql = yield* SqlClient.SqlClient;

      yield* sql`insert into users (email, display_name)
        values (${ada.email}, 'Ada Lovelace')`;

      const userId = yield* identities.resolve(ada);

      assert.deepStrictEqual(
        yield* sql`select u.display_name, m.role from users u
          join memberships m on m.user_id = u.id where u.id = ${userId}`,
        [{ display_name: "Ada Lovelace", role: "owner" }],
      );

      assert.strictEqual(yield* countRows("users"), 1);
    }).pipe(withAuthDatabase),
  );

  it.live("keeps a user who has the email in their organization", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sql = yield* SqlClient.SqlClient;

      // Grace is a member of Ada's organization and has never logged in.
      yield* identities.resolve(ada);

      yield* sql`with member as (
          insert into users (email, display_name)
          values (${grace.email}, 'Grace Hopper') returning id
        )
        insert into memberships (organization_id, user_id, role)
        select o.id, member.id, 'member' from organizations o, member`;

      const userId = yield* identities.resolve(grace);

      assert.deepStrictEqual(
        yield* sql`select role from memberships where user_id = ${userId}`,
        [{ role: "member" }],
      );

      assert.strictEqual(yield* countRows("organizations"), 1);
    }).pipe(withAuthDatabase),
  );

  it.live("creates nothing when a step fails", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sql = yield* SqlClient.SqlClient;

      yield* sql.unsafe(
        `alter table memberships add constraint no_owners check (role <> 'owner')`,
      );

      const error = yield* Effect.flip(identities.resolve(ada));

      assert.strictEqual(error._tag, "AuthPersistenceFailure");
      assert.strictEqual(error.operation, "identity.resolve");

      for (const table of ["users", "organizations", "identities"]) {
        assert.strictEqual(yield* countRows(table), 0, table);
      }
    }).pipe(withAuthDatabase),
  );
});

describe("LoginLinkStoreLive on PostgreSQL", () => {
  const link = (tokenHash: string, createdAt: Date) => ({
    tokenHash,
    email: ada.email,
    createdAt,
    expiresAt: new Date(createdAt.getTime() + 15 * 60_000),
  });

  it.live("gives a link's email once, and only before it expires", () =>
    Effect.gen(function* () {
      const links = yield* LoginLinkStore;

      yield* links.create(link("used", noon));
      yield* links.create(link("late", noon));

      assert.deepStrictEqual(
        yield* links.consume("used", minutesAfterNoon(14)),
        Option.some(ada.email),
      );

      for (const [tokenHash, minutes] of [
        ["used", 14],
        ["late", 15],
        ["unknown", 0],
      ] as const) {
        assert.deepStrictEqual(
          yield* links.consume(tokenHash, minutesAfterNoon(minutes)),
          Option.none(),
          tokenHash,
        );
      }
    }).pipe(withAuthDatabase),
  );

  it.live("gives a link to one of two requests at the same time", () =>
    Effect.gen(function* () {
      const links = yield* LoginLinkStore;

      yield* links.create(link("raced", noon));

      const results = yield* Effect.all(
        [links.consume("raced", noon), links.consume("raced", noon)],
        { concurrency: 2 },
      );

      assert.lengthOf(results.filter(Option.isSome), 1);
    }).pipe(withAuthDatabase),
  );

  it.live("counts an address's links created after a time", () =>
    Effect.gen(function* () {
      const links = yield* LoginLinkStore;

      yield* links.create(link("first", noon));
      yield* links.create(link("second", minutesAfterNoon(5)));

      yield* links.create({
        ...link("other", minutesAfterNoon(5)),
        email: grace.email,
      });

      assert.strictEqual(yield* links.countSince(ada.email, noon), 1);

      assert.strictEqual(
        yield* links.countSince(ada.email, minutesAfterNoon(-1)),
        2,
      );

      assert.strictEqual(
        yield* links.countSince(ada.email, minutesAfterNoon(5)),
        0,
      );
    }).pipe(withAuthDatabase),
  );
});

describe("SessionStoreLive on PostgreSQL", () => {
  it.live("finds a session with its user's organization and role", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sessions = yield* SessionStore;
      const sql = yield* SqlClient.SqlClient;
      const userId = yield* identities.resolve(ada);

      yield* sessions.create({
        tokenHash: "hash",
        userId,
        clientKind: "web",
        createdAt: noon,
      });

      const session = Option.getOrThrow(yield* sessions.find("hash"));

      const memberships = yield* sql<{ organizationId: string }>`
        select organization_id as "organizationId" from memberships`;

      assert.deepStrictEqual(
        memberships.map((membership) => membership.organizationId),
        [session.organizationId],
      );

      assert.deepInclude(session, {
        userId,
        role: "owner",
        createdAt: noon,
        lastUsedAt: noon,
      });

      yield* sessions.touch(session.id, minutesAfterNoon(5));

      assert.deepStrictEqual(
        Option.getOrThrow(yield* sessions.find("hash")).lastUsedAt,
        minutesAfterNoon(5),
      );

      assert.deepStrictEqual(yield* sessions.find("unknown"), Option.none());
    }).pipe(withAuthDatabase),
  );

  it.live("deletes one session and leaves the user's others", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sessions = yield* SessionStore;
      const userId = yield* identities.resolve(ada);

      for (const tokenHash of ["laptop", "phone"]) {
        yield* sessions.create({
          tokenHash,
          userId,
          clientKind: "web",
          createdAt: noon,
        });
      }

      yield* sessions.delete("laptop");
      yield* sessions.delete("unknown");

      assert.isTrue(Option.isNone(yield* sessions.find("laptop")));
      assert.isTrue(Option.isSome(yield* sessions.find("phone")));
    }).pipe(withAuthDatabase),
  );

  it.live("finds no session once its user leaves or is deleted", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const sessions = yield* SessionStore;
      const sql = yield* SqlClient.SqlClient;
      const adaId = yield* identities.resolve(ada);
      const graceId = yield* identities.resolve(grace);

      for (const [tokenHash, userId] of [
        ["ada", adaId],
        ["grace", graceId],
      ] as const) {
        yield* sessions.create({
          tokenHash,
          userId,
          clientKind: "web",
          createdAt: noon,
        });
      }

      yield* sql`delete from memberships where user_id = ${adaId}`;
      yield* sql`delete from users where id = ${graceId}`;

      assert.isTrue(Option.isNone(yield* sessions.find("ada")));
      assert.isTrue(Option.isNone(yield* sessions.find("grace")));
      assert.strictEqual(yield* countRows("sessions"), 1);
      assert.strictEqual(yield* countRows("identities"), 1);
    }).pipe(withAuthDatabase),
  );
});

describe("OrganizationStoreLive on PostgreSQL", () => {
  it.live("finds an organization, and reports a missing one", () =>
    Effect.gen(function* () {
      const identities = yield* IdentityStore;
      const organizations = yield* OrganizationStore;
      const sql = yield* SqlClient.SqlClient;

      yield* identities.resolve(ada);

      const [row] = yield* sql<{ id: string }>`select id from organizations`;
      const id = Schema.decodeUnknownSync(OrganizationId)(row?.id);
      const organization = yield* organizations.findById(id);

      assert.strictEqual(organization.name, "ada's organization");
      assert.instanceOf(organization.createdAt, Date);

      const unknown = Schema.decodeUnknownSync(OrganizationId)(
        "70ded4af-dcb4-4148-9e0d-a6bd38192a39",
      );

      const error = yield* Effect.flip(organizations.findById(unknown));

      assert.strictEqual(error._tag, "OrganizationNotFound");
    }).pipe(withAuthDatabase),
  );
});
