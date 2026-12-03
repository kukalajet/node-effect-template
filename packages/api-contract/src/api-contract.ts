import { HealthApi } from "#/health";
import { UsersApi } from "#/users";
import { HttpApi, OpenApi } from "effect/http-api";

const Api = HttpApi.make("Api")
  .add(HealthApi, UsersApi)
  .annotate(OpenApi.Title, "node-effect-template API")
  .annotate(
    OpenApi.Description,
    "The schema-first contract for every API endpoint.",
  );

export { Api };
