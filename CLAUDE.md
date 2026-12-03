## Code style

Follow `READABILITY.md` when writing or changing code. In particular: never
chain ternaries. Map a closed set of values (statuses, kinds, variants) with a
lookup table typed `satisfies Record<Union, ...>`, use a `switch` when the cases
run logic, and use a small function with early returns for conditions checked in
priority order. `eslint/no-nested-ternary` fails lint.

In `apps/web`, style elements with Tailwind utilities, each class list in
`tw("…")`, and use the theme tokens in `src/styles.css` rather than raw colors.
A view function more than one view uses goes in `src/ui/<name>/` with its tests,
is exported from `src/ui/index.ts`, takes the caller's classes as an argument
merged with `withClasses`, and is imported as `#/ui`. A feature lives in
`src/features/<feature>/`, its queries in `queries/`, its Commands in
`commands/` and its other view functions in `views/`. From outside a layer,
import it by its alias (`#/api`, `#/ui`, `#/features/<feature>`); inside one,
import its folders by theirs, such as `#/ui/tw`.

Put code where `ARCHITECTURE.md` says it belongs, and keep its dependency
direction: routes, jobs and CLI commands use application ports, never database
adapters.

Lint (`.oxlintrc.json`) also requires:

- A folder exports what it shares from an `index.ts`, and code outside it
  imports it by its alias, `#/` and its path under `src/` (`#/users`,
  `#/features/users/queries`), which each `package.json` maps to that
  `index.ts`. No import path names `index.ts`. Relative imports are for the
  files of a module's own folder and of the folders above it, and a test's
  `test/*.fixtures.ts`. A package's root `index.ts` is the barrel of its `src/`.
- One trailing `export { ... }` list per module: no inline `export const`,
  `function`, `class` or `type`, and a default export is
  `export { name as default }`.
- A `// SAFETY:` comment before every `as` assertion other than `as const`.
- A blank line before `return`, around multi-line blocks, and around any other
  multi-line statement. A `type X = typeof X…` alias may sit directly under the
  declaration it reads.
- Imports in five groups: `node:` built-ins, packages, `@node-effect/*`, `../`,
  then `./`.
- No module mocking: replace a service with `Layer.succeed` or `Layer.mock`.
- No `console`, `process.env` or `Effect.run*` in `apps/` or `packages/` outside
  tests: log with Effect, read `AppConfig`, and run effects only with
  `NodeRuntime.runMain` in a Node entry point, which provides `LoggingLive` from
  `@node-effect/config` (JSON lines at `LOG_LEVEL`), or, in the CLI,
  `StderrLoggingLive`, which writes them to standard error. The web app's
  browser entry runs with `BrowserRuntime.runMain` instead, keeps Effect's
  default logger, and has neither `process.env` nor `AppConfig`.
- No `@node-effect/database` or `effect/sql` imports in any folder under
  `apps/*/src/`, tests included. Provide adapters in the composition roots
  directly in `src/` (`request-services-live.ts`, `worker-runtime.ts`,
  `command-services-live.ts`).
- No non-null assertions (`x!`), no `{…} as T` (annotate the variable or use
  `satisfies`), and no shadowed names.
- Type-aware rules: no `any` flowing into typed code outside tests (parse what
  `JSON.parse` returns, or assert its type under a `// SAFETY:` comment), no
  floating promises, and a `switch` over a union covers every member.

Node runs the TypeScript sources directly by stripping types, so relative
imports end in `.ts` (lint rejects `.js`), type-only imports use `import type`,
and enums, namespaces, parameter properties and `<T>value` assertions are not
allowed.

`pnpm check` must pass before a change is done; `pnpm fix` formats and
lint-fixes. `pnpm check` includes `pnpm db:verify`, so a schema change needs its
generated migration (`pnpm db:generate`). Never edit the migrations in
`drizzle/` or the vendored `tools/oxlint/anti-slop/`.

`pnpm check` type-checks with `@effect/tsgo`'s build of `tsc`, so Effect's
diagnostics fail it like type errors: an Effect that is never run, `yield` where
`yield*` is meant, an Effect returned from a plain Vitest `it`, and two
`Effect.provide` calls in a row. Fix the code; to accept a finding on one line,
put `// @effect-diagnostics-next-line <rule>:off` above it with a comment saying
why.
