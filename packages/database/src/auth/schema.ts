import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "../users/schema.ts";

const timestamptz = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

// A way a user logs in: `subject` is who they are to `provider`, such as
// their address for "email".
const identities = pgTable(
  "identities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    subject: text("subject").notNull(),
    createdAt: timestamptz("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("identities_provider_subject_key").on(table.provider, table.subject),
    index("identities_user_id_idx").on(table.userId),
  ],
);

// A login. Only the hash of its token is stored, so a copy of this table logs
// nobody in.
const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tokenHash: text("token_hash").notNull().unique("sessions_token_hash_key"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    clientKind: text("client_kind").notNull(),
    createdAt: timestamptz("created_at").notNull(),
    lastUsedAt: timestamptz("last_used_at").notNull(),
  },
  (table) => [
    check(
      "sessions_client_kind_check",
      sql`${table.clientKind} in ('web', 'mobile')`,
    ),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

// An emailed login link, by the hash of its token. It works until it expires
// or is used, whichever comes first.
const loginLinks = pgTable(
  "login_links",
  {
    tokenHash: text("token_hash").primaryKey(),
    email: text("email").notNull(),
    createdAt: timestamptz("created_at").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    consumedAt: timestamptz("consumed_at"),
  },
  (table) => [
    index("login_links_email_created_at_idx").on(table.email, table.createdAt),
  ],
);

export { identities, loginLinks, sessions };
