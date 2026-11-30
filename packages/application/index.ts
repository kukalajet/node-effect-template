export { DatabaseHealth, DatabaseHealthError } from "./src/database-health.ts";

export {
  type Email,
  EmailSender,
  EmailSendFailed,
} from "./src/email-sender.ts";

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
