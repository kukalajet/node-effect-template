# Node Effect backend template

Reusable backend starter: Node.js 26, Effect 4, PostgreSQL and Drizzle, with an
HTTP API, a persistent worker, a CLI, and a production deployment to a single
VPS behind Cloudflare Tunnel. A small web app built with
[Effect UI](https://ui.effect.website/) shows the API from a browser. The users
feature, the polling job, the CLI's users commands and the web app's page are
examples to replace with your own.

Node runs the TypeScript sources of the API, the worker and the CLI directly:
there is no build step. Vite bundles the web app for the browser. Read on:

- [ARCHITECTURE.md](./ARCHITECTURE.md): where code goes, how services and layers
  are composed, how errors and processes behave, how to test, and a glossary.
- [READABILITY.md](./READABILITY.md): the code style that lint cannot check.
- [deploy/vps/README.md](./deploy/vps/README.md): the production server, its
  releases, backups and monitoring.

## Prerequisites

- **pnpm 12**, installed standalone (see
  [pnpm's installation guide](https://pnpm.io/installation)). pnpm switches to
  the exact version `packageManager` pins, and `pnpm install` downloads the Node
  that `devEngines.runtime` pins into `node_modules`. Every `pnpm run` and
  `pnpm exec` uses that Node, whatever `node` your shell has.
- **Docker** with Compose, for PostgreSQL, the container stack and the static
  checks, and **Bash** with curl and Git for the scripts.

## Getting started

After creating a repository from this template, give it its own name first:

```sh
pnpm run init my-project
cp .env.example .env
pnpm install
docker compose up -d --wait postgresql
pnpm db:migrate
```

`pnpm run init` rewrites the package scope, database names, and image and
Compose project names in every text file, then reformats what it changed
(`pnpm init` is pnpm's own command). `pnpm install` links the workspace packages
and installs the Git hooks. `.env` is ignored by Git.

Then run each application in a terminal of its own:

```sh
pnpm dev:api     # http://127.0.0.1:8000, with Swagger UI at /docs
pnpm dev:worker
pnpm dev:web     # http://localhost:5173, forwarding /api to the API
pnpm cli users create --email ada@example.com --display-name "Ada Lovelace"
pnpm cli users list
```

The API and the worker load `.env` and restart when a source file changes. The
CLI runs one command and exits; `pnpm cli --help` lists them.

### Environment

| Variable                                            | Default             | Used by                                                                  |
| --------------------------------------------------- | ------------------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`                                      | required            | API, worker, CLI, migrations, Drizzle Kit, PostgreSQL tests              |
| `DATABASE_STATEMENT_TIMEOUT_MS`                     | `10000`             | API, worker and CLI: PostgreSQL cancels a statement that runs longer     |
| `API_HOST`, `API_PORT`                              | `127.0.0.1`, `8000` | API, and the web dev server's `/api` forwarding                          |
| `WEB_ORIGIN`                                        | required            | API: the one origin it allows cross-origin requests from                 |
| `WEB_HOST`, `WEB_PORT`                              | `127.0.0.1`, `8080` | Web server                                                               |
| `PUBLIC_API_URL`                                    | required            | Web server: the API URL it gives the page                                |
| `WORKER_POLL_INTERVAL_MS`                           | `5000`              | Worker: the pause after each pass of a job                               |
| `WORKER_PASS_TIMEOUT_MS`                            | `60000`             | Worker: a longer pass fails the worker                                   |
| `LOG_LEVEL`                                         | `Info`              | Every Node process: the lowest level logged ([Logs](#logs))              |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | see `.env.example`  | Compose's PostgreSQL, and the database URL Compose gives every container |
| `POSTGRES_PORT`                                     | `5432`              | The loopback port Compose publishes PostgreSQL on                        |

`packages/config` validates these at startup, and `DATABASE_URL` stays redacted
in logs. Native commands read `DATABASE_URL` from `.env`, and Compose builds
each container's from the `POSTGRES_*` settings, so if you change
`POSTGRES_PORT` or the credentials, change `DATABASE_URL` to match. Every
process connects as the database's owner.

## What it does

### API

| Endpoint            | Purpose                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `GET /health/live`  | Process liveness; never touches PostgreSQL                                                                          |
| `GET /health/ready` | PostgreSQL readiness (`select 1`, 5 second timeout); 503 when unavailable                                           |
| `GET /users`        | Up to `limit` users (1–100, default 50), newest first; 400 for any other `limit`                                    |
| `GET /users/:id`    | One user; 400 for a malformed id, 404 when unknown                                                                  |
| `POST /users`       | 201 with the user; 400 for invalid input, 409 for a taken email, 413 > 4 KiB, 415 unless sent as `application/json` |
| `GET /openapi.json` | OpenAPI 3.1 document generated from the endpoint contracts                                                          |
| `GET /docs`         | Swagger UI for that document                                                                                        |

Every error has the same shape, and each endpoint's contract lists the codes it
can return:

```json
{ "error": { "code": "USER_NOT_FOUND", "message": "User not found" } }
```

Invalid input is `400 INVALID_REQUEST`, a failed database operation
`500 DATABASE_ERROR` and failed readiness `503 DATABASE_UNAVAILABLE`. A request
that matches no route is `404 NOT_FOUND`, and a failure the API did not expect
is `500 INTERNAL_ERROR`. Responses never carry the cause. The API starts while
PostgreSQL is down, and every database call has a time limit; see
[Process lifecycle](./ARCHITECTURE.md#process-lifecycle).

### Worker

The worker runs each job of its job table on a loop of its own, waiting
`WORKER_POLL_INTERVAL_MS` after each pass. The example job reads up to five
users and logs how many it found, at Debug. The first failure, or a pass longer
than `WORKER_PASS_TIMEOUT_MS`, stops the worker with exit code 1, and the
supervisor (Compose's `restart: unless-stopped`) starts it again; nothing
retries a pass. `pnpm sample:worker` runs one pass of every job and exits:

```sh
LOG_LEVEL=Debug pnpm sample:worker
```

### Command line

| Command                                              | What it does                                             |
| ---------------------------------------------------- | -------------------------------------------------------- |
| `users list [--limit <n>]`                           | Prints up to `n` users (1–100, default 50), newest first |
| `users get <id>`                                     | Prints one user                                          |
| `users create --email <email> --display-name <name>` | Creates a user and prints it                             |

A command prints each user on standard output as one line of JSON, as the API
sends it, and writes errors and log lines to standard error. It exits 0 when it
succeeds, 1 when it fails and 130 when SIGINT or SIGTERM stops it. `--help`,
`--version` and invalid input need no configuration.

### Web app

`apps/web` is one page built with [Effect UI](https://ui.effect.website/), an
Elm Architecture library for Effect. It lists the users `GET /users` returns and
adds one with `POST /users`:

- Its client is derived from `@node-effect/api-contract`, the contract the API
  serves, so each call's payload, success and errors are typed.
- The list is an Effect UI query. The form checks each field with the domain
  schema the API decodes it with, and shows the new user, marked "Saving…",
  until the API answers.
- Views use Tailwind utilities, each class list in `tw("…")`, with the theme
  tokens in `src/styles.css`. Components that more than one view uses are in
  `src/ui/`, imported from `#src/ui/index.ts`.
- Its tests run the page on Effect UI's test host, without a browser.

In production the page and the API have origins of their own, such as
`https://app.example.com` and `https://api.example.com`. `apps/web-server`
serves the build in `apps/web/dist`: `index.html` for any page path, hashed
assets cached for a year, and a Content Security Policy on every response. It
answers `/config.json` with `PUBLIC_API_URL`, which the page reads before it
mounts, so one image runs against any API. The API allows cross-origin requests,
with credentials, from `WEB_ORIGIN` alone. In development `pnpm dev:web` puts
the page and the API on one origin.

Effect UI is in public preview and not on npm; see
[Prerelease notes](#prerelease-notes).

### Logs

Every Node process writes one JSON object per line to standard output, through
`LoggingLive` in `packages/config/src/logging.ts`; the CLI writes them to
standard error. `LOG_LEVEL` is `All`, `Trace`, `Debug`, `Info` (the default),
`Warn`, `Error`, `Fatal` or `None`, spelled exactly so; any other value stops
the process at startup. A failure that stops a process is one Error line:
`API failed`, `Worker failed`, `CLI failed`, `Web server failed` or
`Database migration failed`.

The API logs one `Sent HTTP response` line per request with its `method`, `path`
without the query string, `status`, `durationMs`, and Cloudflare's `cfRay` when
the request has one. A 5xx is logged at Error with its cause, a database failure
reduced to its safe diagnostics. Passing health probes are not logged. Each
request runs in a span, so every line it logs shares a `traceId`. In production,
find a request by the ray ID Cloudflare returns in its `cf-ray` header, then
everything it logged by its trace ID:

```sh
docker compose logs api | grep 8f1d2c3b4a5e6f70-FRA
docker compose logs api | grep be603e828a153116646a9351644e029b
```

## Scripts

| Script                                | What it does                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `pnpm run init <name>`                | Renames the template (run once, first)                                                                |
| `pnpm dev:api`, `pnpm dev:worker`     | Runs the API or worker with `.env`, restarting on changes                                             |
| `pnpm start:api`, `pnpm start:worker` | Runs the API or worker with `.env`, without watching                                                  |
| `pnpm sample:worker`                  | Runs one pass of every worker job, then exits                                                         |
| `pnpm cli <command>`                  | Runs one CLI command with `.env`, such as `pnpm cli users list`; `pnpm cli --help` lists them         |
| `pnpm dev:web`                        | Serves the web app at `http://localhost:5173`, forwarding `/api` to the API                           |
| `pnpm build:web`, `pnpm preview:web`  | Builds the web app into `apps/web/dist`, or serves that build, forwarding `/api` to the API           |
| `pnpm start:web`                      | Serves `apps/web/dist` with the web server and `.env`, as production does                             |
| `pnpm db:generate --name=<change>`    | Generates a migration in `drizzle/` from schema changes (Drizzle Kit)                                 |
| `pnpm db:verify`                      | Fails when the schema files and the migrations in `drizzle/` differ; part of `pnpm check`             |
| `pnpm db:migrate`                     | Applies pending migrations with `packages/database/src/migrate.ts`                                    |
| `pnpm db:studio`                      | Opens Drizzle Studio                                                                                  |
| `pnpm openapi`                        | Prints the OpenAPI document: `pnpm --silent openapi > openapi.json`                                   |
| `pnpm fmt`, `pnpm lint`               | Formats every file with oxfmt, or lints with oxlint                                                   |
| `pnpm fix`                            | Formats, then applies safe lint fixes                                                                 |
| `pnpm typecheck`                      | Type-checks both projects with TypeScript's `tsc` and Effect's diagnostics (`scripts/typecheck.ts`)   |
| `pnpm test`, `pnpm test:postgres`     | Runs the unit tests, or the tests that need PostgreSQL                                                |
| `pnpm check`                          | Format, lint, type and migration drift checks, unit tests, web build: what CI and the image build run |
| `pnpm check:static`                   | shellcheck, actionlint and zizmor from pinned Docker images: what CI's `static` job runs              |
| `pnpm smoke:docker`                   | Smoke-tests a built image against a real PostgreSQL                                                   |

## Toolchain

- **No build.** Node strips types when it loads a `.ts` file, so the code uses
  only erasable TypeScript: relative imports end in `.ts`, type-only imports use
  `import type`, and there are no enums or namespaces. [CLAUDE.md](./CLAUDE.md)
  lists these rules and what lint requires.
- **Vite+ (`vp`)** formats with oxfmt, lints with oxlint and tests with Vitest,
  reading `.oxfmtrc.json` and `.oxlintrc.json`, so editors apply the same rules.
  The anti-slop lint rules are vendored in `tools/oxlint/anti-slop`; don't edit
  them to make code pass.
- **Type checking** runs TypeScript 7's `tsc` as `@effect/tsgo` builds it, so
  Effect's diagnostics, such as an Effect that is never run, fail it like type
  errors. `prepare`, which `pnpm install` runs, puts that `tsc` in place of the
  `typescript` package's, so editors show the same errors; run `pnpm prepare`
  after `pnpm install --ignore-scripts`.
- **Git hooks** format and lint the staged files before a commit, and run the
  type check and unit tests before a push. `VP_GIT_HOOKS=0` skips them.
- **Editors.** In Zed, install the `TypeScript Language Server` (`tsgo`) and
  `oxc` extensions; `.zed/` has debug configurations for the API, the worker,
  the CLI and the current test file. In VS Code, install the recommended
  extensions, TypeScript 7 and Oxc.

## Testing

- **`pnpm test`** runs every `*.test.ts` under `apps/`, `packages/` and
  `scripts/`, with no database or network. Tests replace services with layers;
  module mocking fails lint.
- **`pnpm test:postgres`** runs every `*.postgres.ts`, one file at a time,
  against the PostgreSQL at `DATABASE_URL`, from the environment or `.env`. Each
  test works in a schema of its own, which it drops afterwards.
  `docker compose up -d --wait postgresql` is all it needs. It is not part of
  `pnpm check`; CI runs it as its own job.

[Testing](./ARCHITECTURE.md#testing) in ARCHITECTURE.md says how each kind of
test is written.

## Database schema and migrations

```sh
pnpm db:generate --name=describe-change
pnpm db:migrate
```

Drizzle Kit generates a migration in `drizzle/` from the tables in every
`packages/database/src/<feature>/schema.ts`; commit it. `pnpm db:verify`, part
of `pnpm check`, fails when a schema change has no migration. `pnpm db:migrate`,
the Compose `migrate` service and production releases all run
`packages/database/src/migrate.ts`, which applies pending migrations in one
transaction and records them in the journal Drizzle Kit uses. No application
migrates at startup.

## Containers

```sh
docker compose --profile app up -d --build --wait
docker compose logs -f api web worker
docker compose run --rm cli users list
```

Plain `docker compose up` starts only PostgreSQL, on
`127.0.0.1:${POSTGRES_PORT:-5432}`. The `app` profile builds the image, runs
`migrate`, then starts the API, the web server and the worker on the loopback
ports `API_PORT` and `WEB_PORT`. The `tools` profile adds `worker-once` and
`cli`; add `-T` to `run` to keep the CLI's standard error off standard output.
Containers have a read-only root filesystem and a 16 MB `/tmp`, so code that
writes files must use `/tmp` or a volume. `docker compose down --volumes`
deletes the data.

The `Dockerfile` builds one image for every process. Its `check` stage runs
`pnpm check`, so code that fails the checks never becomes an image, and the
runtime stage runs `node` as PID 1 as a non-root user. Never start a container
through `pnpm`, which does not pass signals on to Node.

```sh
docker build -t node-effect-template:local .
pnpm smoke:docker
```

The smoke test runs the image in a Compose project of its own, with a fresh
database, and checks every endpoint (`scripts/smoke-api.ts`), the web server and
CORS, both worker modes, the CLI and a second `migrate`. `smoke-api.ts` creates
a user and expects to find it alone, so never run it against production.

## CI and deployment

[`ci.yml`](./.github/workflows/ci.yml) runs on pull requests, and on every push
to `main` as the first stage of
[`release.yml`](./.github/workflows/release.yml):

| Job        | What it runs                                                                   |
| ---------- | ------------------------------------------------------------------------------ |
| `check`    | `pnpm install --frozen-lockfile`, then `pnpm check`                            |
| `static`   | `pnpm check:static`: shellcheck, actionlint and zizmor                         |
| `smoke`    | Builds the image (which runs `pnpm check` again), the smoke test, a Grype scan |
| `postgres` | `pnpm test:postgres` against a PostgreSQL service container                    |

Protect `main` with a ruleset that requires the four checks; the
[VPS guide](./deploy/vps/README.md#7-github) has the settings. Every action is
pinned to a commit SHA. The Grype scan fails on High and Critical
vulnerabilities that have a fix, so a newly published one can fail an unrelated
pull request: fix it first (see
[Updating dependencies](#updating-dependencies)), or accept it with a dated rule
in [`.grype.yaml`](./.grype.yaml) only when it cannot affect the image.

Production is one x86-64 Linux VPS running [`deploy/vps/`](./deploy/vps/), with
Cloudflare Tunnel as its only ingress. Once the repository variable
`PRODUCTION_HOST` is set, the Release workflow pushes each image that passes CI
to GitHub Container Registry and runs `bin/release` on the server, which
migrates, restarts the services, and restores the previous release when a check
fails. If you deploy another way, delete `release.yml` and add
`push: { branches: [main] }` to `ci.yml`'s triggers.

## Dependencies

Every version is exact; there are no ranges. They change only when you update
them, and this README names none; read them where they are pinned:

| File                                                     | Pins                                                                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                                           | Node (`devEngines.runtime`), pnpm (`packageManager`, `devEngines.packageManager`) and the root `devDependencies`            |
| `pnpm-workspace.yaml`                                    | The `catalog` of dependencies the workspace packages share, such as Effect and Drizzle, and the Vite and Vitest `overrides` |
| `apps/web/package.json`                                  | `@effect/ui` by the commit of the build in `apps/web/vendor`                                                                |
| `Dockerfile`                                             | The Node base image by digest, the pnpm it installs, and the Dockerfile syntax image                                        |
| `docker-compose.yml`, `deploy/vps/compose.yml`, `ci.yml` | PostgreSQL by digest, and in `deploy/vps/compose.yml` `cloudflared`                                                         |
| `scripts/check-static.sh`                                | The shellcheck, actionlint and zizmor images by digest                                                                      |
| `.github/workflows/*.yml`                                | Every action by commit SHA, and in `ci.yml` the Grype version (`grype-version`)                                             |

Workspace packages share dependencies through the `catalog` (`catalog:`) and
depend on each other with `workspace:*`; the lockfile is committed. pnpm 12 does
not resolve a version published less than a day ago unless you name it exactly.
With `trustPolicy: no-downgrade` it also refuses a version published with weaker
evidence than an earlier one of the same package, such as without the provenance
its earlier releases had, which is how a release from a stolen npm token looks.
List a version you have checked in `trustPolicyExclude`.

### Updating dependencies

No bot updates the pins; update them by hand, and let `pnpm check` and CI catch
a mistake.

- **npm packages.** `pnpm outdated -r` lists what is behind, the `catalog`
  included. Change the version where it is pinned, then run `pnpm install`.
  Update each of these sets together: `effect` and `@effect/*`; `drizzle-orm`
  and `drizzle-kit`; `typescript` and `@effect/tsgo`; `tailwindcss`,
  `@tailwindcss/vite` and `tailwind-merge`; and `vite-plus` with the oxlint,
  oxfmt, `@oxlint/plugins`, `oxlint-tsgolint`, Vitest and Vite versions it pins.
- **Node and pnpm.** Update `devEngines.runtime` with the `Dockerfile`'s
  `NODE_IMAGE`, and `packageManager` and `devEngines.packageManager` with the
  `Dockerfile`'s `npm install --global pnpm@…`.
- **Images and actions.** Re-pin an image to its new tag and that tag's digest,
  which `docker buildx imagetools inspect <image>:<tag>` prints, in every file
  that names it. Re-pin an action to the commit of its new release, with the
  version in the comment after it. A PostgreSQL major version needs a dump and
  restore of the production database; plan it by hand (see the
  [VPS guide](./deploy/vps/README.md)).
- **Vulnerabilities.** When the image scan fails, re-pin the base image to its
  tag's current digest or a newer Node release. When that does not ship the fix
  yet, the `Dockerfile`'s runtime stage upgrades the Debian packages it names;
  drop one from that list once the base image ships its fix.

[`scripts/toolchain.test.ts`](./scripts/toolchain.test.ts) fails `pnpm check`
when a pin repeated in several places differs, or when the type check's `tsc` is
not the one `@effect/tsgo` builds from the pinned `typescript`. Update
TypeScript only with an `@effect/tsgo` release that ships a build for it.

### Prerelease notes

- **Effect UI** is in public preview and not on npm. `apps/web/vendor` keeps the
  build of one commit, which `apps/web/package.json` installs from the file; its
  APIs can change from one commit to the next.
  [apps/web/vendor/README.md](./apps/web/vendor/README.md) says how to update
  it.
- **Drizzle 1.0** is a release candidate. `migrate.ts` uses its Effect migrator,
  `drizzle-orm/effect-postgres/migrator`.
- **TypeScript 7** is a prerelease. Drizzle's declaration files do not
  type-check under it, so `skipLibCheck` must stay on.
- **`@effect/tsgo`**, which runs the type check, is a 0.x build of TypeScript
  7's compiler with the Effect language service, released several times a week.
  Its package is roughly 200 MB unpacked; the runtime image does not contain it.
- **Vite+** bundles Vitest. The `overrides` in `pnpm-workspace.yaml` keep one
  Vite and one Vitest, so `vp test` and `@effect/vitest` share a runner.
- **`@effect/platform-node`** declares `redis` as a required peer, although only
  its Redis module uses it; `packageExtensions` marks it optional.

## Caveats

- npm and npx refuse to run in the repository, because `devEngines` names pnpm,
  and a bare `node` is whatever is on your `PATH`: use `pnpm exec` and
  `pnpm dlx`. Signalling a `pnpm` process does not stop the Node process it
  started, so process managers and containers must run `node` directly.
- `pnpm install` prints "Agent skills awaiting approval: drizzle-kit", a pnpm 12
  notice that nothing depends on.
- Effect's spans hold raw causes, with SQL and stored values, and each request's
  full URL, user agent and client address. Before adding a trace exporter or an
  `ErrorReporter`, reduce persistence failures with `redactPersistenceFailures`,
  and drop or redact those attributes.
- A failed migration logs its SQLSTATE code, not PostgreSQL's message, which can
  contain stored values; run its SQL against a local database to see more.
- actionlint 1.7.12 reports the `queue` key in `release.yml` as unknown, though
  GitHub accepts it, so `scripts/check-static.sh` ignores that error.
