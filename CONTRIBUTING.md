# Contributing

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Ground rules

- **Official sources only.** aso-tracker uses Apple's documented APIs (iTunes Search and Lookup, Apple Ads Platform API). Changes that scrape web pages or call private endpoints won't be merged, however useful: they get users blocked.
- **The CLI stays stateless.** It fetches and prints. History, schedules and tracked terms belong to whatever calls it, such as the Claude Code plugin in `plugins/`. The one file it writes is the Apple Ads credentials saved by `apple setup`.
- **The output is a contract.** `--json` and `--jsonl` follow the schema in [docs/cli.md](docs/cli.md). Change the spec in the same pull request as the code, and treat removing or renaming a field as a breaking change.

## Setup

Requires Node.js 26 (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm exec nx run-many -t lint typecheck build test
node packages/cli/dist/main.js --help
```

`pnpm install` also installs the git hooks. Before each commit they run Prettier and the affected lint, typecheck and test targets, and they check the commit message.

## Layout

| Path                  | What                                    |
| --------------------- | --------------------------------------- |
| `packages/cli`        | The `aso-tracker` CLI, published to npm |
| `plugins/aso-tracker` | The Claude Code plugin                  |
| `docs/cli.md`         | The CLI spec: commands, output, errors  |

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org). Releases, version numbers and the changelog are built from them, so the type matters:

| Type                                                                          | Release                  | Changelog        |
| ----------------------------------------------------------------------------- | ------------------------ | ---------------- |
| `feat`                                                                        | minor                    | Features         |
| `fix`                                                                         | patch                    | Bug fixes        |
| `feat!` or a `BREAKING CHANGE:` footer                                        | major (minor before 1.0) | Breaking changes |
| `docs`, `test`, `refactor`, `build`, `ci`, `chore`, `perf`, `style`, `revert` | none                     | not listed       |

Use a scope when it helps: `feat(cli): add apple popularity`, `fix(plugin): handle an empty history`, `docs: explain exit code 4`.

## Releases

Maintainers don't tag by hand. After every push to `main`, [release-please](https://github.com/googleapis/release-please) updates a release pull request with the next version and the changelog. Merging it tags `vX.Y.Z`, creates the GitHub release and publishes the package to npm with trusted publishing, all in `.github/workflows/release.yml`.

## Pull requests

- Keep them focused: one change, with tests.
- Run the checks above before pushing. CI runs them too, and checks every commit message.
- Describe what changed, why, and how you checked it.
