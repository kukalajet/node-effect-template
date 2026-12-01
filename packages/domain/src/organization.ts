import { Schema } from "effect";

const noControlCharactersPattern = /^\P{Cc}*$/u;

const OrganizationId = Schema.String.check(Schema.isUUID());
type OrganizationId = typeof OrganizationId.Type;

const OrganizationName = Schema.Trim.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(100),
  Schema.isPattern(noControlCharactersPattern),
);
type OrganizationName = typeof OrganizationName.Type;

// What a member may do in their organization, highest first.
const Role = Schema.Literals(["owner", "admin", "member"]);
type Role = typeof Role.Type;

// Data belongs to an organization, and every user belongs to exactly one.
const OrganizationSchema = Schema.Struct({
  id: OrganizationId,
  name: OrganizationName,
  createdAt: Schema.Date,
});
type Organization = typeof OrganizationSchema.Type;

class OrganizationNotFound extends Schema.TaggedError<OrganizationNotFound>()(
  "OrganizationNotFound",
  { id: OrganizationId },
) {}

export {
  type Organization,
  OrganizationId,
  OrganizationName,
  OrganizationNotFound,
  OrganizationSchema,
  Role,
};
