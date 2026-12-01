import { Clock, Duration, Effect, Option } from "effect";

import { type Caller, NotAuthenticated } from "@node-effect/domain";

import { AuthSettings } from "./auth-settings.ts";
import { SessionStore, type StoredSession } from "./session-store.ts";
import { hashToken } from "./token.ts";

// A session's last use is written at most this often, so that a page's burst
// of requests costs one write.
const touchInterval = Duration.minutes(1);

const isExpired = (
  session: StoredSession,
  now: number,
  settings: AuthSettings["Service"],
) => {
  const idle = now - session.lastUsedAt.getTime();
  const age = now - session.createdAt.getTime();

  return (
    idle > Duration.toMillis(settings.sessionIdleTimeout) ||
    age > Duration.toMillis(settings.sessionAbsoluteTimeout)
  );
};

// The caller a session token belongs to. It is read from the store on every
// request, so logging out or removing a user takes effect on the next one.
const authenticate = Effect.fn("Auth.authenticate")(function* (token: string) {
  const sessions = yield* SessionStore;
  const settings = yield* AuthSettings;
  const tokenHash = yield* hashToken(token);
  const session = yield* sessions.find(tokenHash);

  if (Option.isNone(session)) return yield* new NotAuthenticated();

  const now = yield* Clock.currentTimeMillis;

  if (isExpired(session.value, now, settings)) {
    yield* sessions.delete(tokenHash);

    return yield* new NotAuthenticated();
  }

  const sinceTouch = now - session.value.lastUsedAt.getTime();

  if (sinceTouch > Duration.toMillis(touchInterval)) {
    yield* sessions.touch(session.value.id, new Date(now));
  }

  const caller: Caller = {
    kind: "user",
    userId: session.value.userId,
    organizationId: session.value.organizationId,
    role: session.value.role,
  };

  return caller;
});

// Ends the session a token belongs to. An unknown token is already logged out.
const logOut = Effect.fn("Auth.logOut")(function* (token: string) {
  const sessions = yield* SessionStore;

  yield* sessions.delete(yield* hashToken(token));
});

export { authenticate, logOut };
