import { Duration, Effect, Layer, Option, Schema } from "effect";

import {
  AuthSettings,
  type Email,
  EmailSender,
  IdentityStore,
  LoginLinkStore,
  type NewLoginLink,
  SessionStore,
  type StoredSession,
} from "@node-effect/application";
import { type EmailType, OrganizationId, UserId } from "@node-effect/domain";

const userId = Schema.decodeUnknownSync(UserId)(
  "d5b9d3de-fda5-4a78-b8a5-2f3b60634d95",
);

const organizationId = Schema.decodeUnknownSync(OrganizationId)(
  "8c1f1f0e-2a53-4f0b-9d4b-6f6c3a1d2e77",
);

type StoredLoginLink = NewLoginLink & { consumedAt?: Date };

// The stores login uses, in memory, with what they hold for a test to read.
// Every identity resolves to one user, an owner of one organization.
const authStores = () => {
  const sent: Array<Email> = [];
  const links: Array<StoredLoginLink> = [];
  const resolved: Array<unknown> = [];
  const sessions = new Map<string, StoredSession>();
  const touched: Array<Date> = [];

  const layer = Layer.mergeAll(
    Layer.succeed(
      EmailSender,
      EmailSender.of({
        send: (email) =>
          Effect.sync(() => {
            sent.push(email);
          }),
      }),
    ),
    Layer.succeed(
      LoginLinkStore,
      LoginLinkStore.of({
        create: (link) =>
          Effect.sync(() => {
            links.push(link);
          }),
        countSince: (email: EmailType, since) =>
          Effect.sync(
            () =>
              links.filter(
                (link) => link.email === email && link.createdAt > since,
              ).length,
          ),
        consume: (tokenHash, now) =>
          Effect.sync(() => {
            const link = links.find(
              (candidate) =>
                candidate.tokenHash === tokenHash &&
                candidate.consumedAt === undefined &&
                candidate.expiresAt > now,
            );

            if (link === undefined) return Option.none();

            link.consumedAt = now;

            return Option.some(link.email);
          }),
      }),
    ),
    Layer.succeed(
      IdentityStore,
      IdentityStore.of({
        resolve: (identity) =>
          Effect.sync(() => {
            resolved.push(identity);

            return userId;
          }),
      }),
    ),
    Layer.succeed(
      SessionStore,
      SessionStore.of({
        create: (session) =>
          Effect.sync(() => {
            sessions.set(session.tokenHash, {
              id: session.tokenHash,
              userId: session.userId,
              organizationId,
              role: "owner",
              createdAt: session.createdAt,
              lastUsedAt: session.createdAt,
            });
          }),
        find: (tokenHash) =>
          Effect.sync(() => Option.fromNullishOr(sessions.get(tokenHash))),
        touch: (id, usedAt) =>
          Effect.sync(() => {
            const session = sessions.get(id);
            touched.push(usedAt);

            if (session !== undefined) {
              sessions.set(id, { ...session, lastUsedAt: usedAt });
            }
          }),
        delete: (tokenHash) =>
          Effect.sync(() => {
            sessions.delete(tokenHash);
          }),
      }),
    ),
    Layer.succeed(
      AuthSettings,
      AuthSettings.of({
        sessionIdleTimeout: Duration.hours(24),
        sessionAbsoluteTimeout: Duration.days(7),
        loginLinkUrl: (token) => `https://api.example.com/login?token=${token}`,
      }),
    ),
  );

  return { layer, links, resolved, sent, sessions, touched };
};

// The token in the link the last email carries.
const sentToken = (sent: ReadonlyArray<Email>) => {
  const token = sent.at(-1)?.text.match(/token=([0-9a-f]+)/)?.[1];

  if (token === undefined) throw new Error("No email with a login link");

  return token;
};

export { authStores, organizationId, sentToken, userId };
