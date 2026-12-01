import { sql } from "drizzle-orm";
import { createSelectSchema } from "drizzle-orm/effect-schema";
import {
  check,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { OrganizationId, OrganizationName } from "@node-effect/domain";

import { users } from "../users/schema.ts";

const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
});

const OrganizationRowSchema = createSelectSchema(organizations, {
  id: OrganizationId,
  name: OrganizationName,
});

// Which organization a user belongs to, and their role in it. The unique
// constraint on the user is what keeps a user in one organization; a project
// that lets a user join several drops it.
const memberships = pgTable(
  "memberships",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    unique("memberships_user_id_key").on(table.userId),
    check(
      "memberships_role_check",
      sql`${table.role} in ('owner', 'admin', 'member')`,
    ),
    index("memberships_organization_id_idx").on(table.organizationId),
  ],
);

export { memberships, OrganizationRowSchema, organizations };
