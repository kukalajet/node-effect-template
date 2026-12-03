import { Layer } from "effect";

import {
  DatabaseHealthLive,
  DatabaseLive,
  PgClientLive,
  UserRepositoryLive,
} from "@node-effect/database";

const RequestServicesLive = Layer.mergeAll(
  DatabaseHealthLive,
  UserRepositoryLive,
).pipe(Layer.provide(DatabaseLive), Layer.provide(PgClientLive));

export { RequestServicesLive };
