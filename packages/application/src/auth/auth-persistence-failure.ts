import { Schema } from "effect";

import { persistenceFailureFields } from "../persistence-failure.ts";

const authOperations = [
  "session.create",
  "session.find",
  "session.touch",
  "session.delete",
  "loginLink.create",
  "loginLink.countSince",
  "loginLink.consume",
  "identity.resolve",
] as const;

// The persistence failure of the three stores that login uses: sessions, login
// links and identities.
class AuthPersistenceFailure extends Schema.TaggedError<AuthPersistenceFailure>()(
  "AuthPersistenceFailure",
  persistenceFailureFields(authOperations),
) {}

export { AuthPersistenceFailure };
