# syntax=docker/dockerfile:1.27.1@sha256:4edf897a3ffa55b89f906fc8cc78afdb3f1834cc9c7083565e611a8a7d5fe99e

# One image runs the API (default command), the web server, the worker, the
# one-shot worker, the CLI and migrations, and carries deploy/vps for the
# server's bin/release.
# Building it runs `pnpm check`, so the image cannot be built from code that
# fails formatting, lint, type checking or unit tests.
#
# The Node version equals devEngines.runtime in package.json, and the pnpm
# version below equals packageManager: scripts/toolchain.test.ts fails `pnpm
# check` when they differ, and the `workspace` stage checks Node again.
ARG NODE_IMAGE=node:26.13.1-trixie-slim@sha256:e6bedef217677b276c591795e169840edd9096dbf13f29df8ef8d1856b8820bc

FROM ${NODE_IMAGE} AS workspace
# Node 26 ships without Corepack. Install the pinned pnpm before entering /app:
# npm refuses to run inside a project whose devEngines names pnpm.
RUN npm install --global pnpm@12.15.0 && npm cache clean --force
# The `prepare` script installs Git hooks, which a build has no use for.
ENV VP_GIT_HOOKS=0
WORKDIR /app
# Manifests first, so dependency layers are reused until one of them changes.
COPY --parents package.json pnpm-lock.yaml pnpm-workspace.yaml apps/*/package.json packages/*/package.json ./
RUN test "$(node --version)" = "v$(node -p 'require("./package.json").devEngines.runtime.version')"

# Every dependency, then the full repository check. The lockfile pins Node as a
# devDependency (devEngines.runtime), so this install also downloads and
# verifies that same Node version, which pnpm's scripts then run on.
FROM workspace AS check
# The web app installs @effect/ui from a tarball in the repository (README.md,
# "Prerelease notes"). It is a devDependency, so only this stage needs it.
COPY apps/web/vendor ./apps/web/vendor
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --store-dir /pnpm/store
# deploy/ holds no code; leaving it out keeps a deployment-only change from
# rerunning the checks. CI's `check` job still checks its formatting.
COPY --exclude=deploy . .
RUN pnpm check && touch /checks-passed

# Production dependencies only, from a fresh install: pruning the full install
# would leave the dev toolchain behind. Without devDependencies there is no
# Node download, and --ignore-scripts skips `prepare`, whose `vp` is a
# devDependency. Workspace packages stay pnpm symlinks, which Node resolves to
# their real paths, so their TypeScript is not treated as node_modules code.
FROM workspace AS deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --prod --ignore-scripts --store-dir /pnpm/store

FROM ${NODE_IMAGE} AS runtime
# Nothing here runs npm or npx (Node 26 has no Corepack): the `node` user runs
# `node` directly. Deleting them leaves less to exploit, and npm's bundled
# dependencies are where scanners find most of the base image's fixable
# vulnerabilities. The base layers still hold the files, so the image is no
# smaller. `rm` without -f fails the build if the base image moves them.
RUN rm -r /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
# The pinned base image ships two packages whose High vulnerabilities fail the
# image scan, and its tag's current digest ships them too. Debian has fixed
# both, so upgrade them, and nothing else:
# - zlib1g 1.3.1-1+b1 (CVE-2026-76844, CVE-2026-85091), fixed in 1.3.1-1+deb13u1.
# - libc6 and libc-bin 2.41-12+deb13u4 (CVE-2026-19499, CVE-2026-5435), fixed in
#   2.41-12+deb13u5.
# Drop a package from this list once the base image ships its fixed version.
RUN apt-get update \
  && apt-get install --yes --no-install-recommends --only-upgrade \
    libc-bin libc6 zlib1g \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
# Depending on the check stage keeps failing code out of the image.
COPY --from=check /checks-passed /checks-passed
COPY --from=deps /app ./
# The image runs nothing from the vendored @effect/ui tarball.
COPY --exclude=web/vendor apps ./apps
# The web app as `pnpm check` built it, which the web server serves.
COPY --from=check /app/apps/web/dist ./apps/web/dist
COPY packages ./packages
COPY drizzle ./drizzle
COPY scripts/smoke-api.ts ./scripts/smoke-api.ts
# bin/release on the server copies compose.yml and bin/ out of the image it
# releases; see deploy/vps/README.md.
COPY --exclude=bin deploy/vps ./deploy/vps
COPY --chmod=755 deploy/vps/bin ./deploy/vps/bin
# Files stay owned by root; the application runs as the image's `node` user.
USER node
EXPOSE 8000 8080
# Node is PID 1 so it receives stop signals directly; never start through pnpm.
CMD ["node", "apps/api/src/main.ts"]
