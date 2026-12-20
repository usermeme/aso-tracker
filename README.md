# aso-tracker

A stateless command-line tool for App Store keyword research. It fetches search rank, keyword popularity and app data from Apple's official APIs and prints them as a table, JSON or JSON Lines. It keeps no database and no tracked terms: history is the job of whatever calls it, such as a cron job appending to a file or the [Claude Code plugin](#use-with-claude) in this repository. The only thing it saves is your Apple Ads credentials, if you run `apple setup`.

```sh
npx aso-tracker apple rank --app 570060128 "language learning" "learn spanish" --top 1
```

```
Term               Country  Position  Leader
language learning  us       1         Duolingo: Learn Languages
learn spanish      us       1         Duolingo: Learn Languages
```

## Why

- **Official sources only.** Rank and app data come from the iTunes Search and Lookup APIs. Keyword popularity comes from the Apple Ads Platform API. No scraping, and no private endpoints that can block you.
- **Scriptable.** Data goes to stdout and everything else to stderr. `--json` and `--jsonl` follow a versioned schema, and the exit codes tell full, partial and failed runs apart.
- **No setup for ranks.** Commands that use iTunes need no account and no keys. Popularity needs a free Apple Ads API user.

## Install

Requires Node.js 26 or later.

```sh
npx aso-tracker --help
```

Or install it globally:

```sh
npm install --global aso-tracker
```

## Use with Claude

The repository is also a Claude Code plugin marketplace. The plugin keeps the state the CLI doesn't: it tracks your keywords in an `aso/` folder in your project, checks ranks, keeps the history and tells you what moved.

```
/plugin marketplace add usermeme/aso-tracker
/plugin install aso-tracker@aso-tracker
```

Then ask, for example, "track the keywords for my app" or "how do my keywords rank today?". See the [plugin README](https://github.com/usermeme/aso-tracker/blob/main/plugins/aso-tracker/README.md).

## Commands

Commands are grouped by store: `aso-tracker apple <command>`. Google Play isn't supported: Google has no official API for search rank or popularity.

| Command             | What it does                                 | Source                 | Credentials |
| ------------------- | -------------------------------------------- | ---------------------- | ----------- |
| `apple rank`        | An app's search position for terms           | iTunes Search API      | none        |
| `apple apps search` | Find apps by name                            | iTunes Search API      | none        |
| `apple apps get`    | App details: name, developer, genres, rating | iTunes Lookup API      | none        |
| `apple genres`      | App Store genre ids, names and slugs         | bundled list (offline) | none        |
| `apple popularity`  | Weekly or monthly search popularity of terms | Apple Ads Platform API | Apple Ads   |
| `apple top-terms`   | The most-searched terms in a genre           | Apple Ads Platform API | Apple Ads   |
| `apple setup`       | Save Apple Ads credentials                   | local                  | none        |
| `apple doctor`      | Check the Apple Ads credentials step by step | Apple Ads Platform API | Apple Ads   |
| `apple accounts`    | The ad accounts the API user can access      | Apple Ads Platform API | Apple Ads   |
| `apple logout`      | Delete the saved Apple Ads credentials       | local                  | none        |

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
ID    Slug          Name    Parent  Popularity genre
7018  games-trivia  Trivia  6014    games
```

### apple popularity

```sh
aso-tracker apple popularity --app 570060128 "learn spanish" "language app"
```

```
Term           Country  Period              Popularity  Level  In genre  Genre rank
learn spanish  us       week of 2026-12-06  62          4      71        37
language app   us       week of 2026-12-06  -           -      -         -
```

Popularity is reported per genre: `--app` uses the app's genre, or pass `--genre` (`games`, `education`, … or any App Store genre). It defaults to the latest published week; `--from`, `--to` and `--granularity monthly` choose others. Apple only covers the up to 500 most-searched terms of each genre, so rarer terms show `-` (status `not_in_top_terms` in JSON).

### apple top-terms

```sh
aso-tracker apple top-terms --genre education --limit 20
```

The most-searched terms of the genre, by genre rank: a good source of keyword ideas.

### apple setup

Apple Ads has no browser sign-in. Its API uses a key pair: you paste a public key in Apple Ads, and it gives you three ids. `setup` creates the key and saves everything for the Apple Ads commands to use.

1. Get API access. In [Apple Ads](https://app-ads.apple.com), an account admin invites an API user under Account Settings > User Management, with a role such as API Account Read Only. Sign in as that user.
2. Run `aso-tracker apple setup`. It prints a public key and opens Apple Ads.
3. Paste the key under Account Settings > API and click Save.
4. Type the client id, team id and key id Apple shows when `setup` asks for them.

Without a terminal, as in Claude or a script, `setup` saves the key and stops with `needs_ids`. Run it again with the ids:

```sh
aso-tracker apple setup --client-id SEARCHADS.… --team-id SEARCHADS.… --key-id …
```

`setup` then checks the credentials with Apple. Run `aso-tracker apple doctor` any time to check them again, step by step. If the API user can access several ad accounts, choose one with `--ad-account-id`.

Credentials go to `~/.config/aso-tracker/` (or `$XDG_CONFIG_HOME/aso-tracker`), readable only by you. `ASO_TRACKER_APPLE_ADS_*` environment variables override the file. `aso-tracker apple logout` deletes it.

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

Commits follow [Conventional Commits](https://www.conventionalcommits.org): releases and the changelog are built from them. See [CONTRIBUTING.md](https://github.com/usermeme/aso-tracker/blob/main/CONTRIBUTING.md).

## License

[MIT](https://github.com/usermeme/aso-tracker/blob/main/LICENSE)
