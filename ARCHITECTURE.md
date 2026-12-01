# Architecture and code placement

This workspace is organized by **architectural boundary** at the package level
and by **feature** inside each application. The goal is to make dependencies
visible: application code declares what it needs, adapters implement those
contracts, and each executable chooses the concrete implementations in its
composition root.

## Dependency direction

Arrows mean "may import":

```text
API routes -----------+
worker jobs ----------+--> application --> domain
CLI commands ---------+

API routes ---------------> api-contract --> domain
web app -----------------> api-contract + domain
web server --------------> config

database adapters --------> application + domain
database infrastructure --> config

app composition roots --> routes, jobs or commands + database + config
```

The rules behind the diagram are more important than the exact folders:

- `domain` has no dependency on another workspace package. It owns business
  values, entities, invariants, and domain errors.
- `application` depends on `domain`. It owns use cases and contracts (ports)
  such as `UserRepository`, and the shared `PersistenceFailure` error fields,
  but no PostgreSQL, HTTP, or Node runtime code.
- `api-contract` depends on `domain`. It owns the HTTP contract: every
  endpoint's method, path, params, payload, success and error schemas, the
  public error envelope, and what the server must implement for them, the
  `RequestValidation` and `Authentication` middlewares and the JSON body limit.
  `Authentication` provides `CurrentUser`, the caller of the request, which
  therefore lives in `domain`, where the contract and the use cases that read it
  can both import it. It holds no handlers and no server code, so a client
  derives its calls from the same contract the API serves.
- `database` is an outbound adapter. It depends on application contracts and
  domain types, and owns PostgreSQL, Drizzle, tables, row mappings, live
  repository implementations, and the migration entry point.
- `config` owns validated environment configuration and the Node entry points'
  logging, which `LOG_LEVEL` configures: `LoggingLive`, JSON lines on standard
  output, and `StderrLoggingLive`, the CLI's, the same lines on standard error.
  It lives here because every executable, `migrate` included, already depends on
  `config`, which depends only on Effect, and a package of its own would add a
  manifest for one module. It contains no business or transport logic.
- API route modules, worker job modules and CLI command modules depend on
  `application` and `domain`, not on concrete database implementations.
- An app's composition root (`apps/api/src/main.ts` with
  `request-services-live.ts`, `apps/worker/src/worker-runtime.ts`, and
  `apps/cli/src/main.ts` with `command-services-live.ts`) may import every layer
  it needs, because its job is to select implementations, assemble the layer
  graph, provide `LoggingLive` (the CLI `StderrLoggingLive`), and launch the
  runtime.
- The web app (`apps/web`) runs in a browser and reaches the server only over
  HTTP: it depends on `api-contract`, whose client it calls, and on `domain`,
  whose schemas check its form, never on `application`, `database` or `config`.
  Everything it imports is bundled by Vite, so its manifest lists them as
  `devDependencies`, and the production image installs none of them.
- The web server (`apps/web-server`) serves the web app's build and depends only
  on `config`, for its settings and logging. It imports no web app code: it
  serves the files `pnpm build:web` writes, and knows no database.

pnpm enforces part of this. Each workspace package lists its own runtime
dependencies in its `package.json` (`catalog:` versions and `workspace:*`
links), and pnpm's isolated `node_modules` makes an undeclared import fail to
resolve. The root's development dependencies (test tooling, `effect` for
scripts) still resolve from every package during development, but the production
image installs only each package's declared dependencies. Declare every runtime
import in the manifest of the package that imports it.

Lint enforces the part pnpm cannot. The API, the worker and the CLI depend on
`@node-effect/database` for their composition roots, so pnpm lets routes, jobs
and commands import it too. Lint rejects imports of `@node-effect/database` and
`effect/sql` in every folder under `apps/*/src/`, tests included; only the files
directly in `src/` may import them. A composition root placed inside a feature
folder needs its own override in `.oxlintrc.json`.

## Layout

```text
apps/
  api/src/
    main.ts                       # HTTP server, logging, runtime launch
    request-services-live.ts      # adapters behind the ports routes use
    access-log.ts                 # one line per request, 5xx causes redacted
    app.ts                        # HttpApi routes, OpenAPI, Swagger UI, 404 and 500 envelope
    api-middleware.ts             # RequestValidationLive: schema errors to 400
    request-body.ts               # size-limited JSON body reader
    http-errors.ts                # persistence failures to logged 500 or 503
    email/                        # EmailSender adapters: SMTP, or the console in development
    auth/
      routes.ts                   # login link, its callback, logout and /auth/me
      authentication-live.ts      # Authentication: the session cookie's caller, or 401
      session-cookie.ts           # the cookie's name and attributes, read, set and cleared
      web-origin.ts               # WEB_ORIGIN, and the origin check for requests that change data
      auth-http-live.ts           # login's settings from the environment
      test/
    health/
      routes.ts                   # handlers
      test/routes.test.ts
    users/
      routes.ts
      test/routes.test.ts
    test/                         # composition, contract helper, error tests
  worker/src/
    main.ts                       # persistent polling entry point
    once.ts                       # one pass of every job, then exit
    job-runner.ts                 # runs a job table: one-shot pass or polling
    worker-runtime.ts             # shared composition, logging, exit codes
    worker-errors.ts              # safe failure reporting
    jobs/
      sample-users.ts             # one job
      worker-jobs.ts              # the job table: every job the worker runs
      test/
    test/                         # job runner and failure reporting tests
  cli/src/
    main.ts                       # runs one command, logging, exit code
    command-services-live.ts      # adapters behind the ports commands use
    commands.ts                   # the root command: every group, global flags
    cli-errors.ts                 # domain errors as messages, failure reporting
    users/
      commands.ts                 # one group: users list, get and create
      test/commands.test.ts
    test/                         # process and failure reporting tests, runCommand fixture
  web/
    index.html                    # the page Vite serves and builds
    public/config.json            # the runtime config in development: the API under /api
    vite.config.ts                # dev server and preview: /api forwarded to the API
    tsconfig.json                 # the DOM's types for src, none of Node's
    vendor/                       # the @effect/ui build that package.json installs
    src/
      main.ts                     # browser entry: mounts the page, provides the HTTP client
      api-client.ts               # ApiClient: the client the contract derives
      runtime-config.ts           # the API's URL, read from /config.json before mounting
      styles.css                  # Tailwind, and the color tokens its utilities use
      ui/                         # imported as #src/ui/index.ts
        index.ts                  # every component, for views to import from
        tw/tw.ts                  # tw: a sorted class list; withClasses: a component's and its caller's
        button/                   # one folder per component: button.ts and its test/
        text-field/               # likewise card/, muted-text/, notice/ and page/
        test/view-scene.ts        # renders a view function in a scene, for the components' tests
      test/                       # what the page says for each kind of failed call
      users/
        list-users.ts             # ListUsers query, and the rows it holds
        users-page.ts             # the page: its Model, update and CreateUser Command
        new-user-form.ts          # the form's validation and view
        user-list.ts              # the list's view: loading, failed or loaded
        test/                     # story of its update, play of the whole page
  web-server/src/
    main.ts                       # serves apps/web/dist: logging, runtime launch
    web-routes.ts                 # the files, /config.json, security and cache headers
    test/                         # the routes, against a stand-in build in test/site/

packages/
  domain/
    index.ts                      # public package API
    src/user.ts                   # domain values, models, and errors
    src/organization.ts           # organizations and the roles of their members
    src/auth.ts                   # the caller of a request (CurrentUser), login errors
  api-contract/
    index.ts
    src/api-contract.ts           # root HttpApi: every group, OpenAPI metadata
    src/api-schemas.ts            # public error envelope, shared responses
    src/request-validation.ts     # RequestValidation: the middleware a group declares
    src/json-body-limit.ts        # withJsonBodyLimit: a JSON endpoint's body limit
    src/authentication.ts         # Authentication: the middleware a group or endpoint declares
    src/health/api-contract.ts    # HttpApiGroup: endpoints and their schemas
    src/auth/api-contract.ts
    src/users/api-contract.ts
  application/
    index.ts
    src/database-health.ts        # readiness port: does the database answer
    src/persistence-failure.ts    # persistence failure fields, report, redaction, reportFailure
    src/users/user-repository.ts  # abstract service (port) and its error
    src/email-sender.ts           # port: one plain-text email
    src/auth/                     # login's ports (sessions, login links, identities) and use cases
    src/organizations/organization-store.ts
  config/
    index.ts
    src/app-config.ts             # AppConfig, read by the API, the worker and the CLI
    src/runtime-role-config.ts    # the runtime role's name and password, read by migrate only
    src/email-config.ts           # the SMTP settings, read by the API only
    src/auth-config.ts            # the session's lifetime and the API's public URL, read by the API only
    src/web-config.ts             # WEB_ORIGIN, and the web server's settings
    src/logging.ts                # LoggingLive: JSON lines with trace ids, at LOG_LEVEL; StderrLoggingLive, for the CLI
  database/
    index.ts
    src/postgres.ts               # PgClient and Database services and layers
    src/database-health-live.ts   # select 1 with a 5 second limit
    src/error-diagnostics.ts      # safe diagnostics from database causes
    src/database-call.ts          # databaseCalls, repositoryCalls: bounded calls that fail as a persistence failure
    src/migrate.ts                # migration entry point
    src/runtime-role.ts           # the role the API, the worker and the CLI connect as, which migrate provisions
    src/users/schema.ts           # Drizzle table and row schemas
    src/users/user-repository-live.ts
    src/organizations/            # organizations and memberships: tables, OrganizationStoreLive
    src/auth/                     # identities, sessions and login links: tables and store adapters
    src/test/                     # fake PgClient, migrated-database fixtures
    src/users/test/

drizzle/                          # generated migrations, committed
scripts/                          # init, OpenAPI export, type check, smoke, scan, static and toolchain checks
deploy/vps/                       # production Compose project and scripts
tools/oxlint/anti-slop/           # vendored lint rules
```

This is a guide, not a requirement to pre-create every possible file. Keep a
small feature in one cohesive file until splitting it gives the code a clearer
owner.

## Package or folder?

Create a package when code represents a dependency boundary with its own public
API or when it must be reused by more than one executable. For example, the
repository contract belongs in `application`, while its PostgreSQL
implementation belongs in `database`.

Create a feature folder inside an existing app or package when the code has the
same boundary and runtime dependencies as its neighbors. A new API feature
normally adds `packages/api-contract/src/<feature>/api-contract.ts` and
`apps/api/src/<feature>/routes.ts`; it does not need a new workspace package.
The contract is a package of its own because the API and the clients that call
it both use it.

Do not create a package merely because a file became long. First split the file
by responsibility within its existing boundary. Conversely, do not put reusable
business rules in an app-level `utils.ts` just because only one caller exists
today; ownership, rather than line count, decides the location.

## Where new code goes

| Code being added                                                           | Location                                                                                                 |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Endpoint: method, path, params, payload, success and error schemas         | `packages/api-contract/src/<feature>/api-contract.ts`, added to the root `api-contract.ts` beside it     |
| Handler: calling ports and mapping their errors to responses               | `apps/api/src/<feature>/routes.ts`, provided in `apps/api/src/app.ts`                                    |
| Public error response or schema shared by API groups                       | `packages/api-contract/src/api-schemas.ts`                                                               |
| Mapping a shared failure, such as a persistence failure, to HTTP           | `apps/api/src/http-errors.ts`                                                                            |
| What the API logs for each request                                         | `apps/api/src/access-log.ts`                                                                             |
| Log format, level, or another logger                                       | `packages/config/src/logging.ts`                                                                         |
| Adapter that the routes need                                               | `apps/api/src/request-services-live.ts`                                                                  |
| Worker job, or one-shot work                                               | `apps/worker/src/jobs/`, added to `workerJobs` in `worker-jobs.ts`                                       |
| Adapter that a worker job needs                                            | `WorkerServicesLive` in `worker-runtime.ts`                                                              |
| CLI command: its flags, arguments and handler                              | `apps/cli/src/<feature>/commands.ts`, its group added to `cli` in `apps/cli/src/commands.ts`             |
| Adapter that a CLI command needs                                           | `CommandServicesLive` in `apps/cli/src/command-services-live.ts`                                         |
| Business value, invariant, entity, input schema, or domain error           | `packages/domain/src/<feature>.ts`                                                                       |
| Use-case orchestration or outbound service contract                        | `packages/application/src/<feature>/`                                                                    |
| Persistence failure class                                                  | beside its port, built with `persistenceFailureFields`                                                   |
| PostgreSQL/Drizzle table, query, row mapping, or repository implementation | `packages/database/src/<feature>/`                                                                       |
| A new table file                                                           | `packages/database/src/<feature>/schema.ts`; the glob in `drizzle.config.ts` picks it up                 |
| A schema change                                                            | the table file, then `pnpm db:generate` writes `drizzle/`; `pnpm check` fails until the migration exists |
| Shared PostgreSQL client or Drizzle service                                | `packages/database/src/postgres.ts`                                                                      |
| Environment variable parsing, validation, or defaults                      | `packages/config/src/`, plus `.env.example`, `docker-compose.yml` and `deploy/vps/`                      |
| Production layer selection and process startup                             | the executable's composition root                                                                        |
| A web page or component, with the Commands it runs                         | `apps/web/src/<feature>/`, one file per component                                                        |
| A web query: data a component fetches from the API                         | `apps/web/src/<feature>/`, a `Query.Service` whose fetcher calls `ApiClient`                             |
| Platform layers of the web app, such as the HTTP client                    | `apps/web/src/main.ts`; a component provides its own queries and Commands with `Component.provide`       |
| A fake service for a test                                                  | beside the consuming test                                                                                |
| Fixtures shared by several tests                                           | `*.fixtures.ts` in the `test/` folder                                                                    |

If a use case coordinates several ports or enforces an application workflow,
give it a named module in `application`. If it only calls one repository method
and returns the result unchanged, let the route or job use the repository
directly; a forwarding `UserService` adds no boundary.

## Effect services and layers

The code uses Effect 4's stable module paths: `effect/cli`, `effect/http`,
`effect/http-api`, `effect/process`, `effect/reactivity`, `effect/sql` and
`effect/testing`, never `effect/unstable/*`.

Keep the contract, implementation, composition, and test replacement separate:

1. Define the `Context.Service` contract in `application`, using domain inputs,
   outputs, and expected errors. The contract must not mention Drizzle or a
   concrete database error type.
2. Define its production `Layer` beside the adapter that implements it, named
   `<Service>Live`. For example, `UserRepositoryLive` lives in `database` and
   requires `Database`.
3. Keep each live layer's requirements visible. `UserRepositoryLive` requires
   `Database`, `DatabaseLive` requires `PgClient`, and `PgClientLive` requires
   `AppConfig`; none silently installs the next layer in the chain.
4. Connect that chain in the composition root, then provide configuration and
   logging at the outside edge. The API's `request-services-live.ts` builds the
   chain:

   ```ts
   const RequestServicesLive = Layer.mergeAll(
     DatabaseHealthLive,
     UserRepositoryLive,
   ).pipe(Layer.provide(DatabaseLive), Layer.provide(PgClientLive));
   ```

   `main.ts` provides it to the routes with `provideRequestServices` from
   `app.ts`, and provides `AppConfig.layer` to the server last.
   `provideRequestServices` gives the layer to the routes twice:
   `HttpRouter.provideRequest` for the handlers, which read their services per
   request, and `Layer.provide` for the `Authentication` middleware, which
   HttpApi gives no services of its own, so `AuthenticationLive` reads the ones
   it needs when the routes are built. It is one layer, built once, so both
   share the pool; `test/app.test.ts` checks that. The worker's
   `worker-runtime.ts` builds the same chain and ends it with
   `Layer.provideMerge(AppConfig.layer)`: `PgClientLive` and the worker program
   both read `AppConfig`, and one layer builds it once for both. The CLI's
   `command-services-live.ts` ends it with `Layer.provide(AppConfig.layer)`,
   since no command reads `AppConfig`, and `main.ts` gives it to every command
   with `Command.provide`. A command builds it when it runs, after effect/cli
   has parsed its input, so `--help`, `--version` and invalid input need neither
   configuration nor a database. A group run without a command builds it too,
   before printing its help, so it needs configuration, though it opens no
   connection. Give an effect its layers in one `Effect.provide`, merged or
   provided to each other: the type check fails on two in a row (Effect's
   `multipleEffectProvide` rule).

   Every entry point provides `LoggingLive`, or the CLI `StderrLoggingLive`,
   last, outside its failure reporter, so the report is a JSON line too. The web
   app's entry is the exception: in a browser there is no log stream to collect,
   so it keeps Effect's default logger, which writes to the browser's console.
   Never provide a logger or a log level inside the routes: HttpApi merges the
   context its handlers were built with over each request's, so it would replace
   the entry point's for those handlers.

5. In a consumer test, replace the contract directly with `Layer.succeed` or
   `Layer.mock`. Route, job and command unit tests should not start PostgreSQL
   or import a live database adapter. Test the adapter separately when database
   integration behavior is the subject of the test.

Choose the layer combinator by the relationship being expressed:

| Combinator           | Use it when                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `Layer.provide`      | One layer satisfies another layer's requirement. The provider's services are internal to the result.          |
| `Layer.mergeAll`     | Layers are siblings whose outputs are all needed; it does not express that one supplies another.              |
| `Layer.provideMerge` | A provider satisfies a requirement and its service must deliberately remain available in the resulting layer. |

Prefer `provide` for an implementation chain. Use `mergeAll` for independent
capabilities, and use `provideMerge` only when downstream code genuinely needs
both the higher-level service and the lower-level provider. This keeps
infrastructure such as `Database` from leaking into ordinary consumers. The
PostgreSQL test fixtures are the deliberate exception: they keep the `SqlClient`
available so a test can arrange and inspect rows.

## HTTP API contracts

The API is schema-first. Each feature declares an `HttpApiGroup` in its
`api-contract.ts` in `packages/api-contract`: every endpoint's method, path,
params, payload, success schema with its status, and every error schema it can
return. The root `api-contract.ts` there combines the groups into one `HttpApi`
with OpenAPI metadata. The API's `routes.ts` implements the group with
`HttpApiBuilder.group`, and `app.ts` serves the API with its OpenAPI document at
`/openapi.json` and Swagger UI at `/docs`. `scripts/export-openapi.ts` prints
the same document.

Errors follow these conventions:

- Every public error is `{ "error": { "code", "message" } }`, built with
  `publicError(status, code, message)` from `api-schemas.ts`. The code and
  message are literals, so the OpenAPI document lists exactly what a client can
  receive. It returns the `schema` an endpoint declares and the `body`, its only
  value, so the code and message are written once.
- Handlers fail with an error's `body` rather than building raw responses, so
  HttpApi checks every error against the contract. Domain errors map to their
  feature's responses (`UserNotFound` to 404, `UserAlreadyExists` to 409).
- A group behind the `RequestValidation` middleware turns schema errors in the
  path, query, headers and payload into `400 INVALID_REQUEST`. Failures to
  encode the server's own response stay internal errors.
- An endpoint with a JSON body states everything about it in its contract: its
  `payload` schema, its byte limit with `.pipe(withJsonBodyLimit(bytes))`, and
  `PayloadTooLargeResponse` and `UnsupportedMediaTypeResponse` among its errors,
  behind `RequestValidation`. Its handler is registered with
  `.handleRaw(name, jsonBodyHandler(handler))`. `withJsonBodyLimit` comes from
  `api-contract` and `jsonBodyHandler` from the API's `request-body.ts`, and
  nothing else reads a body. `jsonBodyHandler` refuses a request whose media
  type is not `application/json` before reading it
  (`415 UNSUPPORTED_MEDIA_TYPE`), because a browser can post `text/plain`, or a
  body with no content type, to another site without a CORS preflight. It then
  decodes the body with that payload schema, stops reading past the limit
  (`413 PAYLOAD_TOO_LARGE`), rejects unknown fields and text that is not valid
  Unicode (`400 INVALID_REQUEST`), and passes the body to `handler`, with the
  request for its params, query and headers. Such text is bytes that are not
  UTF-8, or a lone surrogate written as an escape such as `\ud800`, either of
  which would be stored as U+FFFD, the replacement character; the reader refuses
  it, rather than each payload schema, so that every string of every endpoint is
  covered. It fails with those bodies, so an endpoint that leaves
  `PayloadTooLargeResponse` or `UnsupportedMediaTypeResponse` out of its errors,
  or a group that is not behind `RequestValidation`, does not compile. Neither
  does `handle` in place of `handleRaw`, with which HttpApi would read the body
  first: its own JSON decoding cannot answer 413, and past `MaxBodySize` it
  fails the request as a defect. A contract without the payload or the limit
  dies when the body is read, naming the endpoint.
- An endpoint or group that needs a logged-in caller declares
  `.middleware(Authentication)`. Without a valid session it answers
  `401 UNAUTHENTICATED`, and a request that changes data from any origin but
  `WEB_ORIGIN` `403 FORBIDDEN_ORIGIN`, before its handler runs. The handler, and
  any use case it calls, reads the caller as `CurrentUser`, and takes the
  organization from there, never from the request.
- A persistence failure becomes `500 DATABASE_ERROR`, or
  `503 DATABASE_UNAVAILABLE` for readiness, through `http-errors.ts`.
- The server answers two errors by itself, outside any contract, and without a
  body: 404 for a request that matches no route, and 500 for a handler that
  dies. `app.ts` gives a 404 or a 500 that has no body the envelope as it is
  sent, `404 NOT_FOUND` or `500 INTERNAL_ERROR`, built from `publicError`'s
  `status` and `body`. Only what is sent changes: the request still fails with
  its cause, so the access log logs it as before.

## Schemas belong to their boundary

- Domain schemas describe business-valid data (`Email`, `UserId`,
  `CreateUserSchema`, `UserSchema`) and live in `domain`.
- HTTP schemas describe transport-only shapes such as path parameters, query
  strings, headers, responses, and error envelopes. They live in the feature's
  `api-contract.ts` in `api-contract`, or in its `api-schemas.ts` when shared.
  Reuse domain schemas inside them instead of duplicating business constraints.
- Drizzle tables and generated select/insert row schemas describe persistence.
  They live in `database` and are not the public business model.
- Configuration schemas describe environment input and live in `config`. A
  configuration service's type follows from its `Config`, as `AppConfig`'s does
  from `appConfig`, so each setting is stated once.

Crossing a boundary should be explicit. Map a database row or transport value to
the domain representation when their shapes or semantics differ. Do not derive
the public application model from a Drizzle table, and do not make an API
consumer import database schema code to validate a request.

Decode persisted rows with their row schema before returning them from a
repository, including rows returned by inserts. Run such a query with
`databaseCalls`' `one` or `many`, which decode its rows with the row schema and
map a decoding failure to the repository's persistence failure, so invalid
stored data is reported as a server-side failure.

## Errors and safe diagnostics

Every persistence failure is built from `persistenceFailureFields(operations)`
in `application`: a type-id brand, the failed `operation`, the raw `cause`, and
safe `diagnostics`. `isPersistenceFailure` and `persistenceFailureReport` let
the API, the worker and the CLI handle any persistence failure without listing
its class, and the report, its tag, operation, and diagnostics, is the only form
in which one is logged. `redactPersistenceFailures` reduces every persistence
failure in a cause, also one that arrives as a defect, to that report.

Database adapters fill the diagnostics from the cause: the failure category, a
driver error code when it is a SQLSTATE or Node system error code, and
validation field paths. Raw causes remain available for inspection, but their
messages and stacks can contain SQL, parameters, or stored values and must not
reach handled-error logs. Database-wide extraction lives in
`packages/database/src/error-diagnostics.ts`. An adapter calls the database
through `databaseCalls(ErrorClass, timeout)` from
`packages/database/src/database-call.ts`, which a repository gets from
`repositoryCalls(ErrorClass)` with its timeout already set: its `run` bounds the
call and turns any failure into the adapter's error for that operation, with
those diagnostics. `one` and `many` do the same and then decode the rows the
query returns: `one` expects exactly one row, and `many` any number. Feature
adapters own only which outcomes are domain errors. `onUniqueViolation` names
the domain error that a unique violation on each constraint means, such as
`UserAlreadyExists` for the email constraint, and `one`'s `onMissing` names the
domain error that a missing row means, such as `UserNotFound`. `databaseCalls`
reads the violated constraint from Drizzle's error itself, and a unique
violation on any other constraint stays a persistence failure.

HTTP handlers log a persistence failure's report as log annotations, and keep
the response generic. The API's access log (`apps/api/src/access-log.ts`)
replaces Effect's built-in HTTP logger, which logs each response's raw cause: it
logs a 5xx response's cause with `redactPersistenceFailures`, and no cause for a
4xx, which is the client's doing, not a fault of the server.

The worker reports failures at its outer boundary, after configuration and
persistence scopes finish. It logs a copy of the cause with every persistence
failure reduced to its tag, operation, and diagnostics. That includes one that
arrives as a defect, which happens when a finalizer dies after the program
failed. The original failure and exit code remain intact, including any cleanup
defects. Unexpected errors keep their normal diagnostic details; this is not
universal secret redaction. Interruption-only exits remain quiet. The API's
`main.ts` reports a failure to start or serve the same way, and so does the
CLI's `reportCliFailure` (`apps/cli/src/cli-errors.ts`), which leaves out what
effect/cli handles itself: invalid input, for which it prints the command's help
and what is wrong, a group run without a command, for which it prints the
group's help, and a domain error that a command replaced with
`userError(message)`, whose message it prints on standard error. That message is
all the user sees, and the domain error stays its cause; a persistence failure
is never replaced, so the reporter logs it. Each uses `reportFailure(message)`
from `application`, which the worker's and the CLI's reporters annotate with
their service. Keep each reporter paired with `runMain`'s
`disableErrorReporting: true`, which prevents the runtime from also logging the
raw cause, as text outside `LoggingLive` (the CLI's `StderrLoggingLive`). The
CLI also gives `runMain` its `cliTeardown`, which exits 1 rather than 0 when a
defect in cleanup stops a group's help. `apps/api/src/test/main.test.ts` runs
`main.ts` as a process to check that and that Effect's built-in HTTP logger
stays off, since no module test can see either setting. The worker's
`src/test/main.test.ts` and `src/test/once.test.ts`, the CLI's
`src/test/main.test.ts`, and the process tests in
`packages/database/src/test/migrate.test.ts`, run the other entry points the
same way, without PostgreSQL. They check that a failure, from configuration,
from a `DATABASE_URL` that does not parse, or from a database that refuses
connections, is logged once, as JSON, with nothing else written, and that
SIGTERM ends a polling pass or a command in flight with exit 130 and no log
line. The CLI's also check that it logs on standard error, which leaves standard
output to what a command prints, that `--help`, `--version` and invalid input
need no configuration, and that a group run without a command needs
configuration but no database. The reporters' own tests run them under a test
logger. `LoggingLive` and `StderrLoggingLive` report their own failure, an
invalid `LOG_LEVEL`, because nothing outside them can.

Every Node entry point also passes `reportFailure` a redaction,
`databaseFailureRedaction` from `@node-effect/database`:
`reportFailure(message, { isSensitive, report })` also reduces what
`isSensitive` accepts, here a raw database error that no repository turned into
a persistence failure. The migrator fails with raw database errors, and the API,
the worker and the CLI fail with one while their services are built when
`DATABASE_URL` does not parse, since `PgClient` parses it then. Such an error is
logged with its tag and diagnostics, also one that arrives as a defect because a
finalizer died, while other failures, such as missing configuration, keep their
details.

## Process lifecycle

Each Node entry point runs with `NodeRuntime.runMain` from
`@effect/platform-node`. The web app's, `apps/web/src/main.ts`, runs in a
browser with `BrowserRuntime.runMain` from `@effect/platform-browser`, which
interrupts the app when the page is discarded. A Node entry point exits 0 when
the program completes, 1 when it fails, and 130 when SIGINT or SIGTERM
interrupts it, after running every finalizer. Containers run `node` as PID 1,
never `pnpm`, which does not pass signals on.

The API's PostgreSQL pool opens connections on demand, so unavailable PostgreSQL
does not prevent the HTTP process from starting; a `DATABASE_URL` that does not
parse does, because the client parses it when it is built. `/health/live` checks
only process liveness; `/health/ready` and its `/health` alias query the
database with a timeout. Container health checks use liveness, so a database
outage never restarts the API; deployment smoke checks and uptime monitoring use
readiness. On shutdown the server stops accepting connections and gives
in-flight requests up to 10 seconds. It keeps an idle keep-alive connection open
for 95 seconds, longer than Cloudflare Tunnel's 90, so the tunnel never sends a
request on a connection the API is closing (`apps/api/src/main.ts`).

`PgClientLive` bounds the wait for a pooled connection and has PostgreSQL limit
every statement (`DATABASE_STATEMENT_TIMEOUT_MS`), every lock wait, and every
session left idle inside a transaction. A statement or lock timeout carries its
SQLSTATE code (57014, 55P03) in the diagnostics, and a pool wait is a
`ConnectionError`. PostgreSQL enforces those limits, so they cannot fire when
the server stops answering. A repository therefore bounds each call itself:
`databaseCalls` requires a timeout, and `repositoryCalls` passes
`databaseCallTimeout` for the configured statement timeout, a little longer than
the pool wait and the statement together. A call that runs out is reported as a
`TimeoutError`. Each surfaces as an ordinary persistence failure. So does a
session PostgreSQL ends for idling inside a transaction (SQLSTATE 25P03),
because the driver then skips the transaction's rollback.
`packages/database/src/postgres.ts` gives the reason for each value.

Both worker entry points hand the job table, `workerJobs` in
`jobs/worker-jobs.ts`, to the job runner in `job-runner.ts`. The persistent
entry point polls: it runs each job on an independent loop, so a slow job never
delays another, and passes of one job never overlap. The first failure in any
loop interrupts the others and fails the process. The worker does not retry; its
supervisor does (Compose's `restart: unless-stopped` locally and in production).
A pass that runs longer than `WORKER_PASS_TIMEOUT_MS` is interrupted and fails
the worker, so a hung pass is restarted too. Passes stay interruptible, so
SIGTERM can stop one. Either waits only for the driver to cancel a query in
flight, at most 5 seconds when the server does not answer. `once.ts` runs one
pass of every job, in order, and exits with its result; the first failure ends
the pass, so later jobs do not run. A job table holds at least one job, which
the type check enforces: with none, polling would end at once and the supervisor
would restart the worker forever. Both entry points share `worker-runtime.ts`,
whose `WorkerServicesLive` must provide every port the jobs need; the type check
rejects a job whose port has no adapter there. Keep durable workflow execution,
when you need it, in application contracts and PostgreSQL adapters rather than
growing this polling example into a runtime.

The CLI runs one command and exits with the same codes: 0 also after `--help`,
`--version`, or a group run without a command, which prints its help when the
configuration is valid, and 1 for invalid input or a domain error, once
effect/cli has printed it. The command tree is `cli` in
`apps/cli/src/commands.ts`, which every group joins; `CommandServicesLive` must
provide every port its commands need, which the type check enforces as for the
worker. A command's pool opens a connection for its first query and closes when
the command ends, and nothing retries a failed command. A command that runs
prints its result, and nothing else, on standard output, so that a script can
read it; error messages and log lines go to standard error.

No application performs schema migrations at startup. Locally, the Compose
`migrate` service runs `packages/database/src/migrate.ts` and the API, the
worker and the CLI start only after it succeeds. It applies every migration in
`drizzle/` that the `drizzle.__drizzle_migrations` journal does not list, in one
transaction, and writes the same journal Drizzle Kit uses. The image therefore
ships `drizzle/` beside the code. It runs on `MigrationPgClientLive`, one
connection without a statement timeout, so long index builds finish, and with a
5 second lock timeout, so an ALTER TABLE queued behind a long transaction fails
the migration instead of holding up every query on that table.

`migrate` connects as the database owner, a superuser in the PostgreSQL image.
After the migrations commit, it provisions the runtime role named by
`APP_DATABASE_USER` (`packages/database/src/runtime-role.ts`): a login role,
with no other attributes and in no other role, that may read and write the rows
of every table in `public`, including tables the owner creates later. The API,
the worker and the CLI in Compose and in production connect as that role, so a
query they send cannot change the schema, read the migration journal, or reach
the server's files and programs; it keeps only what PostgreSQL grants every
role, such as temporary tables. `migrate` refuses a name that already belongs to
the owner, a superuser, a member of another role, or the owner of objects,
before it applies any migration. Its settings live in
`packages/config/src/runtime-role-config.ts`, apart from `AppConfig`, so no
application needs the password. Native development uses the owner's URL for
everything. A table outside `public` needs grants of its own in its migration.

`deploy/vps/` holds the production Compose project and its release, backup,
backup-check and monitoring scripts. A release runs `migrate` once, as a
separate step, and restarts the API and worker only after it succeeds. Database
changes must tolerate the previous application version, which keeps running
until the restart and is what a rollback returns to: add columns and tables
first, and remove old ones in a later release.

## Testing

Tests live in a `test/` folder beside the code they cover: `src/<feature>/test/`
for a feature, and `src/test/` for modules directly under `src/`. The file
suffix decides how a test runs:

| Suffix          | Runs with            | Needs                                   |
| --------------- | -------------------- | --------------------------------------- |
| `*.test.ts`     | `pnpm test`          | Nothing: no database, no network        |
| `*.postgres.ts` | `pnpm test:postgres` | A PostgreSQL superuser's `DATABASE_URL` |
| `*.fixtures.ts` | not a test           | Shared setup imported by tests          |

Tests use `@effect/vitest`: `it.effect` for effects, `it.live` for real time and
I/O, and `TestClock` from `effect/testing` for timeouts and schedules. Replace a
service with `Layer.succeed` or `Layer.mock` beside the test that needs it.
Module mocking fails lint.

- **API tests** serve one handler group with `serveGroup(group, handlers)` from
  `apps/api/src/test/group-server.fixtures.ts`, given fake services. A test of
  how the whole API is put together takes them from
  `request-services.fixtures.ts`, which a new port must be added to. It checks
  every response against the contract: the contract must document the route the
  router matched and the status, and the body must match a schema declared for
  that status. It disposes of the server when the test finishes.
  `apps/api/src/test/app.test.ts` serves the whole API and checks that the
  served OpenAPI document equals `OpenApi.fromApi(Api)` and that every operation
  is listed with a unique operation ID. Add each new endpoint to its operation
  list.
- **Worker tests** run the job runner on synthetic jobs, which need no port, so
  adding or replacing a job leaves them alone. A job's own test fakes the ports
  it uses, as `apps/worker/src/jobs/test/sample-users.test.ts` does.
- **CLI tests** run a command group with `runCommand(command, args)` from
  `apps/cli/src/test/command-runner.fixtures.ts`, given fake ports, as
  `apps/cli/src/users/test/commands.test.ts` does. It runs the command as
  `main.ts` does, with the CLI's global flags, in a terminal that fails any
  prompt, and returns how it ended and what it printed, without colors, on
  standard output and standard error. The failure reporter's tests run probe
  commands of their own.
- **Web tests** use Effect UI's test kits, which need no browser. A story
  (`*.story.test.ts`) sends messages to a component's `update` and resolves its
  Commands by hand. A play (`*.play.test.ts`) mounts the page on Effect UI's
  test host and drives it as a user does, with its real queries and Commands
  over a fake `HttpClient` that serves the API from memory, so the contract's
  encoding is tested too. `TestClock` holds back the fake API's answer, so a
  test sees what the page shows before the answer and after it. A clock step
  runs what it wakes, but the client reads an answer's body through a Promise,
  which only a play step waits for, so a play step goes between two clock steps.
  Commands that act on elements, such as `HtmlCommand.focus`, need `Html.Host`,
  which a play fakes with `Layer.succeed`, as `users-page.play.test.ts` does to
  record what the page focuses.
- **Database adapter unit tests** run the real Drizzle queries, row decoding,
  and error mapping against a fake `PgClient` (`pgClientLayer` and its
  connections in `packages/database/src/test/pg-client.ts`).
- **Configuration** in database tests comes from `testAppConfig(overrides)` in
  `packages/database/src/test/app-config.fixtures.ts`. It gives `appConfig`'s
  defaults, overridden by only the fields a test varies, and never reads the
  process environment, so `.env` changes no unit test.
- **PostgreSQL tests** wrap a test in `withMigratedDatabase(adapterLayer)` from
  `packages/database/src/test/migrated-database.fixtures.ts`. It creates a
  schema with a random name, applies every migration in `drizzle/`, points the
  connection's `search_path` at it through the URL's `options`, and drops it
  afterwards. `withEmptyDatabase` gives an empty schema. The runtime role tests
  also create and drop roles, which belong to the whole cluster, so they need a
  superuser and name each role uniquely. The setup file
  `packages/database/src/test/postgres.setup.ts` loads `.env` and fails clearly
  without `DATABASE_URL`. These files run one at a time.
- **Logs** in tests are captured with a `Logger` layer when a test asserts on
  them, for example that a secret never reaches a log line. A test of the lines
  production writes provides `LoggingLive` with a `TestConsole`, as
  `access-log.test.ts` does. Outside tests, lint rejects Effect's
  `Logger.console*` loggers: Node entry points provide `LoggingLive`, or the CLI
  `StderrLoggingLive`, and the web app keeps Effect's default logger.
- **Tests of generic code** use probes of their own rather than the users
  example: a `ProbeFailure` built with `persistenceFailureFields`, which
  `application` exports for them, or the `probe_items` table that the runtime
  role tests create. `migrate.postgres.ts` reads the tables it expects from the
  latest migration's snapshot. Replacing users then breaks only users' own
  tests, `app.test.ts`, the smoke scripts, `once.test.ts` if the new jobs fail
  differently, the CLI's `main.test.ts`, which runs `users` commands, and the
  web app's `src/test/api-client.test.ts`, which lists users through the client.

## Public imports

Each package exposes its supported surface through `index.ts`, which its
`package.json` `exports` field names. Code in another package imports that
surface:

```ts
import { UserRepository } from "@node-effect/application";
```

Do not deep-import another package's `src/` files. Relative imports are for
modules inside the same package or app, and end in `.ts`. Keep adapter-only
details out of `index.ts` unless another boundary, such as an app composition
root, intentionally needs them.

## Guardrails against accidental architecture

- Group code by feature within a boundary; avoid global `controllers/`,
  `services/`, and `repositories/` buckets in the apps.
- Add an interface or service contract at a real boundary, not for every
  function.
- Do not add a use-case class that merely forwards arguments.
- Do not create a global `AppLive` imported by every executable. Each executable
  owns its runtime graph and may choose different adapters.
- Keep handlers private to `routes.ts` until another module has a real need for
  them.
- Prefer a feature-local helper over a generic `shared` or `utils` module. Move
  it only after its ownership is genuinely shared.
- Avoid exposing `Database`, SQL, or Drizzle types to routes, jobs and commands.
- Add folders and files as responsibilities appear; the layout is not a quota to
  fill.
