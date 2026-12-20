# aso-tracker

A stateless command-line tool for App Store keyword research. It fetches search rank and app data from Apple's official APIs and prints them as a table, JSON or JSON Lines. It stores nothing: no database, no config file, no tracked terms. Keeping history is the job of whatever calls it, such as a cron job appending to a file, a Claude plugin or an app.

```sh
npx aso-tracker apple rank --app 570060128 "language learning" "learn spanish" --top 1
```

```
Term               Country  Position  Leader
language learning  us       1         Duolingo: Learn Languages
learn spanish      us       1         Duolingo: Learn Languages
```

## Why

- **Official sources only.** Rank and app data come from the iTunes Search and Lookup APIs. Keyword popularity will come from the Apple Ads Platform API. No scraping, and no private endpoints that can block you.
- **Scriptable.** Data goes to stdout and everything else to stderr. `--json` and `--jsonl` follow a versioned schema, and the exit codes tell full, partial and failed runs apart.
- **No setup.** Commands that use iTunes need no account and no keys.

## Install

Requires Node.js 26 or later.

```sh
npx aso-tracker --help
```

Or install it globally:

```sh
npm install --global aso-tracker
```

## Commands

Commands are grouped by store: `aso-tracker apple <command>`. A `google` group for Google Play is planned.

| Command             | What it does                                 | Source                 | Credentials |
| ------------------- | -------------------------------------------- | ---------------------- | ----------- |
| `apple rank`        | An app's search position for terms           | iTunes Search API      | none        |
| `apple apps search` | Find apps by name                            | iTunes Search API      | none        |
| `apple apps get`    | App details: name, developer, genres, rating | iTunes Lookup API      | none        |
| `apple genres`      | App Store genre ids, names and slugs         | bundled list (offline) | none        |

Coming next, once tested against real Apple Ads keys: `apple popularity` and `apple top-terms` (Apple Ads search popularity), `apple accounts` and `apple doctor`.

Global options work with every command:

| Option             | Description                                     |
| ------------------ | ----------------------------------------------- |
| `--country <list>` | Storefront codes, comma-separated (default: us) |
| `--json`           | Print one JSON document                         |
| `--jsonl`          | Print one JSON object per line                  |

### apple rank

```sh
aso-tracker apple rank --app <id> [terms...] [--top <n>] [--device iphone|ipad]
```

Searches iTunes for each term in each country and reports where the app appears. iTunes returns at most 200 results, so an app further down gets the status `not_in_top_200`. `--top <n>` also returns the first `n` apps of each search, at no extra cost.

Pass `-` to read terms from stdin, one per line:

```sh
aso-tracker apple rank --app 570060128 - --country us,gb < terms.txt
```

iTunes allows about 20 requests a minute, so `rank` waits 3 seconds between searches and shows progress on stderr. 50 terms in 2 countries take about 5 minutes.

The position is iTunes search position. It may differ from what the App Store app shows.

### apple apps

```sh
aso-tracker apple apps search "duolingo" --limit 2
aso-tracker apple apps get 570060128 829587759 --country us,de
```

```
App ID     Country  Name                        Developer    Genre  Rating  Ratings
570060128  us       Duolingo: Learn Languages   Duolingo     6017   4.7     5701860
829587759  us       Babbel - Language Learning  Babbel GmbH  6017   4.7     760170
```

### apple genres

```sh
aso-tracker apple genres --search trivia
```

```
ID    Slug          Name    Parent
7018  games-trivia  Trivia  6014
```

## Output

Without `--json` or `--jsonl` you get a table. For scripts, `--json` prints one envelope:

```json
{
  "schemaVersion": 1,
  "command": "rank",
  "store": "apple",
  "source": "itunes-search",
  "generatedAt": "2026-12-19T10:00:00.000Z",
  "app": {
    "appId": 570060128,
    "genreIds": [6017, 6005],
    "name": "Duolingo: Learn Languages"
  },
  "results": [
    {
      "appId": 570060128,
      "term": "language learning",
      "country": "us",
      "device": "iphone",
      "status": "ranked",
      "position": 1,
      "checkedAt": "2026-12-19T10:00:03.000Z"
    }
  ],
  "errors": []
}
```

`--jsonl` prints one line per result or error. Each line carries the run's metadata, so it can be appended straight to a history file:

<!-- prettier-ignore -->
```jsonl
{"type":"result","schemaVersion":1,"command":"rank","store":"apple","source":"itunes-search","generatedAt":"2026-12-19T10:00:00.000Z","appId":570060128,"term":"language learning","country":"us","device":"iphone","status":"ranked","position":1,"checkedAt":"2026-12-19T10:00:03.000Z"}
```

```sh
aso-tracker apple rank --app 570060128 - --jsonl < terms.txt >> history.jsonl
```

## Exit codes

| Code | Meaning                                                    |
| ---- | ---------------------------------------------------------- |
| 0    | Success. Results may be empty                              |
| 1    | Usage error, such as a bad option or an unknown `--app` id |
| 2    | Configuration or authentication error                      |
| 3    | The source failed, or every item failed                    |
| 4    | Partial results: some items succeeded and some failed      |
| 70   | Internal error, a bug in aso-tracker. Please open an issue |

The full reference, covering every field, error code and edge case, is in [docs/cli.md](https://github.com/usermeme/aso-tracker/blob/main/docs/cli.md).

## Development

The repository is an [Nx](https://nx.dev) workspace using pnpm. The CLI lives in `packages/cli`.

```sh
pnpm install
pnpm exec nx run-many -t lint typecheck build test
node packages/cli/dist/main.js --help
```

A pre-commit hook runs Prettier and the affected lint, typecheck and test targets.

### Releasing

1. Bump `version` in `packages/cli/package.json` in a pull request and merge it.
2. Tag the merge commit and push the tag:

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

The release workflow checks that the tag matches the version, runs every check, publishes to npm with trusted publishing and creates the GitHub release. A version with a prerelease suffix, such as `0.2.0-beta.1`, is published under the `next` dist-tag.

## License

[MIT](https://github.com/usermeme/aso-tracker/blob/main/LICENSE)
