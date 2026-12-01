import { Clock, Duration, Effect, Option, Schema } from "effect";

import {
  DisplayName,
  Email,
  type EmailType,
  InvalidLoginLink,
  OrganizationName,
} from "@node-effect/domain";

import { EmailSender } from "../email-sender.ts";

import { AuthSettings } from "./auth-settings.ts";
import { IdentityStore } from "./identity-store.ts";
import { LoginLinkStore } from "./login-link-store.ts";
import { SessionStore } from "./session-store.ts";
import { generateToken, hashToken } from "./token.ts";

const loginLinkLifetime = Duration.minutes(15);

// How many links one address can be sent within a link's lifetime. Past it a
// request sends nothing, so nobody can fill someone else's inbox.
const maxLinksPerAddress = 3;

// A name's longest part taken from an email address, which leaves room in a
// 100-character name for the words around it.
const maxNameFromEmail = 60;

const decodeEmail = Schema.decodeSync(Email);
const decodeDisplayName = Schema.decodeSync(DisplayName);
const decodeOrganizationName = Schema.decodeSync(OrganizationName);

// Addresses differ only by case for login, so that Ada@example.com and
// ada@example.com are one account.
const normalizeEmail = (email: EmailType) => decodeEmail(email.toLowerCase());

// A new user's name and organization, from the part of their address before
// the "@". They can change both later.
const namesFromEmail = (email: EmailType) => {
  const localPart = email.slice(0, email.indexOf("@"));
  const name = localPart.slice(0, maxNameFromEmail);

  return {
    displayName: decodeDisplayName(name),
    organizationName: decodeOrganizationName(`${name}'s organization`),
  };
};

const linkEmail = (url: string) =>
  [
    "Open this link to log in:",
    "",
    url,
    "",
    `It works once, for ${Duration.toMinutes(loginLinkLifetime)} minutes. If you did not ask for it, ignore this email.`,
  ].join("\n");

// Emails `email` a link that logs its holder in. It answers the same whether
// or not the address has an account, and when the address has been sent too
// many links, so a caller learns nothing about an address from asking.
const requestLoginLink = Effect.fn("Auth.requestLoginLink")(function* (
  requested: EmailType,
) {
  const links = yield* LoginLinkStore;
  const settings = yield* AuthSettings;
  const sender = yield* EmailSender;
  const email = normalizeEmail(requested);
  const now = yield* Clock.currentTimeMillis;
  const windowStart = new Date(now - Duration.toMillis(loginLinkLifetime));
  const recent = yield* links.countSince(email, windowStart);

  if (recent >= maxLinksPerAddress) {
    yield* Effect.logWarning("Login link not sent: too many for one address");

    return;
  }

  const token = yield* generateToken;

  yield* links.create({
    tokenHash: yield* hashToken(token),
    email,
    createdAt: new Date(now),
    expiresAt: new Date(now + Duration.toMillis(loginLinkLifetime)),
  });

  yield* sender.send({
    to: email,
    subject: "Your login link",
    text: linkEmail(settings.loginLinkUrl(token)),
  });
});

// Logs in the holder of a login link's token and returns their new session's
// token. The link proves the address is theirs: its user is the one who owns
// it, or a new user with an organization of their own.
const logInWithLink = Effect.fn("Auth.logInWithLink")(function* (
  linkToken: string,
) {
  const links = yield* LoginLinkStore;
  const identities = yield* IdentityStore;
  const sessions = yield* SessionStore;
  const now = new Date(yield* Clock.currentTimeMillis);
  const email = yield* links.consume(yield* hashToken(linkToken), now);

  if (Option.isNone(email)) return yield* new InvalidLoginLink();

  const userId = yield* identities.resolve({
    provider: "email",
    subject: email.value,
    email: email.value,
    ...namesFromEmail(email.value),
  });

  const sessionToken = yield* generateToken;

  yield* sessions.create({
    tokenHash: yield* hashToken(sessionToken),
    userId,
    clientKind: "web",
    createdAt: now,
  });

  return sessionToken;
});

export { logInWithLink, requestLoginLink };
