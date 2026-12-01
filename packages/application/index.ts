export { AuthPersistenceFailure } from "./src/auth/auth-persistence-failure.ts";

export { AuthSettings } from "./src/auth/auth-settings.ts";

export {
  IdentityStore,
  type VerifiedIdentity,
} from "./src/auth/identity-store.ts";

export {
  LoginLinkStore,
  type NewLoginLink,
} from "./src/auth/login-link-store.ts";

export { logInWithLink, requestLoginLink } from "./src/auth/login.ts";

export {
  type ClientKind,
  type NewSession,
  SessionStore,
  type StoredSession,
} from "./src/auth/session-store.ts";

export { authenticate, logOut } from "./src/auth/session.ts";

export { hashToken } from "./src/auth/token.ts";

export { DatabaseHealth, DatabaseHealthError } from "./src/database-health.ts";

export {
  type Email,
  EmailSender,
  EmailSendFailed,
} from "./src/email-sender.ts";

export {
  OrganizationPersistenceFailure,
  OrganizationStore,
} from "./src/organizations/organization-store.ts";

export {
  isPersistenceFailure,
  type PersistenceFailure,
  persistenceFailureFields,
  persistenceFailureReport,
  redactPersistenceFailures,
  reportFailure,
} from "./src/persistence-failure.ts";

export {
  UserRepository,
  UserPersistenceFailure,
} from "./src/users/user-repository.ts";
