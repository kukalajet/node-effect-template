# Effect UI build

Effect UI (`@effect/ui`) is in public preview and not on npm.
[pkg.pr.new](https://pkg.pr.new/) hosts builds of the commits on its `main` and
its pull requests, but documents no retention, and can delete a build six months
after upload or once nobody has downloaded it for a month. So this folder keeps
the build of one `main` commit as `effect-ui-<short-sha>.tgz`, which
`apps/web/package.json` installs with a `file:` specifier: installs, CI and
image builds never reach pkg.pr.new. Only the image's `check` stage installs it;
the runtime image leaves it out.

Its APIs can change from one commit to the next, and it requires `effect` at the
version its manifest names, which the catalog in `pnpm-workspace.yaml` has to
meet.

## Updating it

Update it when the web app needs a newer Effect UI. Each update adds about 1.4
MB to the repository's history. Run the commands from the repository root.

1. Pick a commit on Effect UI's `main` that is at least three days old and has a
   build. The [builds page](https://pkg.pr.new/~/Effect-TS/ui) lists pull
   request builds too, so check the commit in a clone of
   [Effect-TS/ui](https://github.com/Effect-TS/ui):
   `git merge-base --is-ancestor <full-sha> origin/main` succeeds only for a
   commit on `main`, and `git log -1 --format=%cI <full-sha>` prints its date. A
   commit pushed just before another may have no build, and running its workflow
   again replaces the build, so
   `curl -fsSI https://pkg.pr.new/Effect-TS/ui/@effect/ui@<full-sha>` has to
   succeed and show a `last-modified` at least three days old too.
2. Download the build by the full SHA, which pkg.pr.new never reads as a branch
   name, into a file named by the short SHA:

   ```sh
   curl -fsSL -o apps/web/vendor/effect-ui-<short-sha>.tgz \
     https://pkg.pr.new/Effect-TS/ui/@effect/ui@<full-sha>
   ```

3. Extract the old and the new tarball into separate folders outside the
   repository, and diff the whole package. Both unpack to `package/`, and files
   left in the working tree fail `pnpm check`.

   ```sh
   old=$(mktemp -d) new=$(mktemp -d)
   tar -xzf apps/web/vendor/effect-ui-<old-short-sha>.tgz -C "$old"
   tar -xzf apps/web/vendor/effect-ui-<short-sha>.tgz -C "$new"
   git diff --no-index --stat "$old/package" "$new/package"
   git diff --no-index "$old/package" "$new/package"
   ```

   `dist/` is the JavaScript the web app runs, and `src/` its TypeScript source,
   to which the build adds JSDoc, so neither matches the commit's files exactly.
   Check that `package.json` adds no install scripts and that its `effect` peer
   range still allows the catalog's version.

4. Point `@effect/ui` in `apps/web/package.json` at the new file, delete the old
   one with `git rm`, then run `pnpm install` and `pnpm check`.

The lockfile holds the tarball's integrity hash. A frozen install, as in CI and
the image build, fails when the file changes without the lockfile, but a plain
`pnpm install` records the new hash, so reject a pull request that changes the
hash without renaming the file. While pkg.pr.new still has the build, a reviewer
can confirm the file is that commit's build:
`curl -fsSL <the URL> | cmp - <the file>` prints nothing.
