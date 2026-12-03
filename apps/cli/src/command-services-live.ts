import { Layer } from "effect";

import { AppConfig } from "@node-effect/config";
import {
  DatabaseLive,
  PgClientLive,
  UserRepositoryLive,
} from "@node-effect/database";

const CommandServicesLive = UserRepositoryLive.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(PgClientLive),
  Layer.provide(AppConfig.layer),
);

export { CommandServicesLive };
