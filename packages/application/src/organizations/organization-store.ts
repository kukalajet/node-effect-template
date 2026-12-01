import { Context, type Effect, Schema } from "effect";

import type {
  Organization,
  OrganizationIdType,
  OrganizationNotFound,
} from "@node-effect/domain";

import { persistenceFailureFields } from "../persistence-failure.ts";

const storeOperations = ["findById"] as const;

class OrganizationPersistenceFailure extends Schema.TaggedError<OrganizationPersistenceFailure>()(
  "OrganizationPersistenceFailure",
  persistenceFailureFields(storeOperations),
) {}

class OrganizationStore extends Context.Service<
  OrganizationStore,
  {
    readonly findById: (
      id: OrganizationIdType,
    ) => Effect.Effect<
      Organization,
      OrganizationNotFound | OrganizationPersistenceFailure
    >;
  }
>()("@node-effect/application/OrganizationStore") {}

export { OrganizationPersistenceFailure, OrganizationStore };
