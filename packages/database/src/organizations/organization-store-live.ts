import { eq } from "drizzle-orm";
import { Effect, Layer } from "effect";

import {
  OrganizationPersistenceFailure,
  OrganizationStore,
} from "@node-effect/application";
import {
  type OrganizationIdType,
  OrganizationNotFound,
} from "@node-effect/domain";

import { repositoryCalls } from "../database-call.ts";
import { Database } from "../postgres.ts";

import { OrganizationRowSchema, organizations } from "./schema.ts";

const makeOrganizationStore = Effect.gen(function* () {
  const database = yield* Database;
  const calls = yield* repositoryCalls(OrganizationPersistenceFailure);

  const findById = Effect.fn("OrganizationStore.findById")(function* (
    id: OrganizationIdType,
  ) {
    return yield* calls.one(
      "findById",
      database
        .select()
        .from(organizations)
        .where(eq(organizations.id, id))
        .limit(1),
      OrganizationRowSchema,
      { onMissing: () => new OrganizationNotFound({ id }) },
    );
  });

  return OrganizationStore.of({ findById });
});

const OrganizationStoreLive = Layer.effect(
  OrganizationStore,
  makeOrganizationStore,
);

export { OrganizationStoreLive };
