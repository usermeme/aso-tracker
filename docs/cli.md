# aso-tracker CLI (v1 spec)

`aso-tracker` is a stateless command-line tool. It fetches App Store keyword data from official sources and prints it. It stores nothing but the Apple Ads credentials that `apple setup` saves: no database, no tracked terms, no results. Keeping history, scheduling collection and analysing trends belong to the tools that call it (the Claude plugin, or an app).

## Principles

- **Official sources only.** The [Apple Ads Platform API](https://developer.apple.com/documentation/apple-ads-platform-api) provides popularity. The iTunes Search and Lookup APIs provide rank and app data. No unofficial endpoints and no scraping.
- **stdout is data, stderr is everything else.** Progress, notes and warnings go to stderr, so piping into a file always gives clean data.
- **Credentials come from environment variables or the file `apple setup` writes.** The private key is never printed or logged.
- **The JSON format is a contract.** The plugin and any app depend on it. Breaking changes bump `schemaVersion`.

## Usage

```
aso-tracker <store> <command> [options]
```

Commands are grouped by store, because each store has its own sources and options. v1 has the `apple` group only.

### Global options

| Option             | Description                                                 |
| ------------------ | ----------------------------------------------------------- |
| `--json`           | Print one JSON document                                     |
| `--jsonl`          | Print one JSON object per result, ready to append to a file |
| `--country <list>` | Storefront codes, comma-separated (default `us`)            |
| `-h`, `--help`     | Show help                                                   |
| `-v`, `--version`  | Show version                                                |

Without `--json` or `--jsonl`, output is a human-readable table.

Wherever a command takes terms, they can be given as positional arguments, or as `-` to read one term per line from stdin.

## Commands

| Command             | Source                             | Credentials  |
| ------------------- | ---------------------------------- | ------------ |
| `apple rank`        | iTunes Search API                  | none         |
| `apple popularity`  | Apple Ads Platform API             | required     |
| `apple top-terms`   | Apple Ads Platform API             | required     |
| `apple apps search` | iTunes Search API                  | none         |
| `apple apps get`    | iTunes Lookup API                  | none         |
| `apple genres`      | bundled list (offline)             | none         |
| `apple accounts`    | Apple Ads Platform API             | required     |
| `apple doctor`      | Apple Ads Platform API             | required     |
| `apple setup`       | local, then Apple Ads Platform API | creates them |
| `apple logout`      | local                              | none         |

### `apple rank`

Returns the app's position in iTunes search results for each term and country.

```
aso-tracker apple rank --app <id> [terms...] [--top <n>] [--device iphone|ipad]
```

| Option            | Description                                           |
| ----------------- | ----------------------------------------------------- |
| `--app <id>`      | App Store id (required)                               |
| `--top <n>`       | Also return the first `n` apps of each search (1–200) |
| `--device <type>` | `iphone` or `ipad` (default `iphone`)                 |

The result is "iTunes search position". It may differ from what the App Store app shows. iTunes returns at most 200 results, so an app outside them gets the status `not_in_top_200`. The competitor list from `--top` comes from the same response and costs no extra requests.

`--app` is looked up once with iTunes Lookup for the envelope's `app` block, trying each `--country` in turn. An id no country knows exits 1 with `not_found`.

The iTunes API allows about 20 requests a minute. `rank` throttles itself and reports progress on stderr.

Result, one per term × country:

```json
{
  "appId": 123456,
  "term": "quiz game",
  "country": "us",
  "device": "iphone",
  "status": "ranked",
  "position": 14,
  "checkedAt": "2026-12-19T10:00:03Z",
  "top": [{ "position": 1, "appId": 987654, "name": "Example Quiz" }]
}
```

| Field      | Description                                        |
| ---------- | -------------------------------------------------- |
| `status`   | `ranked` or `not_in_top_200`                       |
| `position` | 1–200, or `null` when `status` is `not_in_top_200` |
| `top`      | Present only with `--top`                          |

### `apple popularity`

Returns the weekly or monthly search popularity of terms in a genre and country.

```
aso-tracker apple popularity [terms...] (--app <id> | --genre <genre>) [--from <date>] [--to <date>] [--granularity weekly|monthly]
```

| Option            | Description                                                               |
| ----------------- | ------------------------------------------------------------------------- |
| `--app <id>`      | Use the app's genre, looked up with one iTunes Lookup request             |
| `--genre <genre>` | A popularity genre (`games`), or an App Store genre that maps to one      |
| `--from <date>`   | First period (default: `--to` if given, else the latest available period) |
| `--to <date>`     | Last period (default: same as `--from`)                                   |
| `--granularity`   | `weekly` (Sunday–Saturday, UTC) or `monthly` (default `weekly`)           |

At least one of `--app` and `--genre` is required.

#### Genres

Apple reports popularity for 15 broad genres, not for every App Store genre:

`business`, `education`, `entertainment`, `finance`, `food-drink`, `games`, `health-fitness`, `lifestyle`, `new-publication`, `photo-video`, `productivity-utilities`, `shopping`, `social-networking`, `sports`, `travel`

`--genre` takes one of these names, or any App Store genre that `apple genres` lists, by id, slug or name, which is mapped to its popularity genre: every game subgenre maps to `games`, `productivity` and `utilities` both map to `productivity-utilities`, and `new-publication`, a catch-all for reading and news, takes `books`, `magazines-newspapers`, `news`, `reference` and `weather`. App Store genres with no popularity genre, such as `music` or `medical`, show `null` in `apple genres` and are an `invalid_argument` error.

- **Only `--app`:** the app's primary genre is used, or its first other genre that maps to a popularity genre. The envelope includes an `app` block. An app with no such genre is an `invalid_argument` error asking for `--genre`.
- **Only `--genre`:** no app lookup.
- **Both:** `--genre` wins, and the app is still looked up for the `app` block. If none of the app's genres maps to that popularity genre, a note goes to stderr. This is not an error.

#### Periods

A date snaps to the period that contains it. Apple publishes a week on the following Monday at 07:00 UTC, and a month on the 5th of the next month, with no time given, so the CLI waits until the 6th. It keeps 65 weeks and 15 months.

- **Only `--to`:** `--from` takes the same period, so one period is returned.
- **`--from` after `--to`:** exits 1 with `invalid_argument`. The range is not swapped.
- **A period not published yet** (the current week or month, a future one, or last week before Monday 07:00 UTC): exits 1 with `invalid_argument`, naming the latest available period. Partial weeks are never returned.
- **A period older than Apple keeps:** exits 1 with `invalid_argument`, naming the oldest available period.

#### Results

Apple's data covers only the up to 500 most-searched terms in each genre and country, and only terms with at least 500 searches in the period. A term outside that set gets the status `not_in_top_terms`. Terms are matched ignoring case, and results use the lowercase form.

Result, one per term × country × period:

```json
{
  "term": "quiz game",
  "country": "us",
  "genre": "games",
  "period": {
    "granularity": "weekly",
    "start": "2026-12-06",
    "end": "2026-12-12"
  },
  "status": "found",
  "popularity": 62,
  "popularityLevel": 4,
  "genrePopularity": 71,
  "genreRank": 37
}
```

| Field             | Description                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| `genre`           | The popularity genre the data is for                                                                   |
| `status`          | `found` or `not_in_top_terms`                                                                          |
| `popularity`      | 1–100 across every genre in the country (`searchPopularity1to100`)                                     |
| `popularityLevel` | 1–5 across every genre in the country, as shown in Apple Ads (`searchPopularity1to5`)                  |
| `genrePopularity` | 1–100 within the genre (`searchPopularityInGenre`)                                                     |
| `genreRank`       | 1–500: the term's rank among the genre's most-searched terms (`rankInGenre`). It is not the app's rank |

Every metric is `null` when `status` is `not_in_top_terms`.

One request is made per country, covering every term and period, and failures are reported per country: each term × period in that country gets an `item` error.

### `apple top-terms`

Returns the most-searched terms in a genre and country. It uses the same endpoint as `popularity`, without a term filter.

```
aso-tracker apple top-terms (--app <id> | --genre <genre>) [--limit <n>] [--from <date>] [--to <date>] [--granularity weekly|monthly]
```

| Option        | Description                                       |
| ------------- | ------------------------------------------------- |
| `--limit <n>` | Terms per country and period (1–500, default 100) |

`--app`, `--genre` and the date options work as in `popularity`. Results have the same shape as `popularity` results, always with status `found`, sorted by country, period and `genreRank`.

### `apple apps search`

```
aso-tracker apple apps search <query> [--limit <n>]
```

Finds apps by name in each `--country`. `--limit` is 1–200 and defaults to 10, per country.

### `apple apps get`

```
aso-tracker apple apps get <id...>
```

Returns details for the given App Store ids in each `--country`. All ids go in one request per country.

Result for both `apps` commands, one per app × country:

```json
{
  "appId": 123456,
  "country": "us",
  "name": "Squiz",
  "developer": "Example Developer",
  "primaryGenreId": 6014,
  "genreIds": [6014, 7018],
  "rating": 4.7,
  "ratingCount": 1234,
  "url": "https://apps.apple.com/us/app/id123456"
}
```

### `apple genres`

```
aso-tracker apple genres [--search <text>]
```

Lists App Store genres from a list bundled with the CLI, taken from Apple's genre service: the top-level genres and the game subgenres. No network call. `--search` keeps genres whose name or slug contains the text, ignoring case.

```json
{
  "genreId": 7018,
  "name": "Trivia",
  "slug": "games-trivia",
  "parentId": 6014,
  "popularityGenre": "games"
}
```

Every genre has a unique slug. Subgenres are prefixed with their parent's slug, so `games-music` (7011) and `music` (6011) stay distinct. `popularityGenre` is the genre `popularity` and `top-terms` use for it, or `null` when Apple reports none.

`--genre` in `popularity` and `top-terms` accepts a popularity genre name (`games`), or an App Store genre by id (`7018`), slug (`games-trivia`) or unambiguous name (`trivia`). A popularity genre name wins, then an exact slug, so `music` is 6011. Anything else is a `not_found` command error that suggests close matches.

### `apple accounts`

```
aso-tracker apple accounts
```

Lists the Apple Ads ad accounts the API user can access, with the user's roles (`GET /v1/acls`).

```json
{
  "adAccountId": 1234567,
  "name": "Example Org",
  "orgId": 7654321,
  "roles": ["API Account Read Only"]
}
```

### `apple doctor`

```
aso-tracker apple doctor
```

Runs each check in order and reports it, stopping at the first failure because each check needs the one before:

| Check           | Passes when                                                                     |
| --------------- | ------------------------------------------------------------------------------- |
| `credentials`   | The client id, team id and key id are set, in the environment or the saved file |
| `private_key`   | The private key can be read and is an EC P-256 key                              |
| `client_secret` | The client secret JWT is signed                                                 |
| `token`         | Apple issues an access token for it                                             |
| `ad_account`    | The chosen ad account, or the only one, is accessible                           |

Result, one per check that ran:

```json
{ "check": "token", "status": "pass", "detail": "token issued" }
```

`status` is `pass` or `fail`. The `credentials` detail says whether they came from the environment or the saved file, and the `ad_account` detail names the account. A failed check is also an `item` error with its `check` key, and the command exits 2 when any check fails.

### `apple setup`

```
aso-tracker apple setup [--client-id <id>] [--team-id <id>] [--key-id <id>] [--ad-account-id <id|auto>] [--private-key-path <path>] [--new-key] [--no-browser]
```

Saves Apple Ads credentials, so the other `apple` commands work without environment variables. Apple Ads has no browser sign-in for API clients: each API user uploads a public key and gets three ids back. `setup` does the local half of that:

1. It reuses the saved key pair, or creates an EC P-256 key pair when there is none. `--new-key` replaces it, after which the new public key must be uploaded again. `--private-key-path` imports an existing key instead, copying it into the config directory. Giving both is an `invalid_argument` error.
2. It prints the public key. In a terminal it also opens Apple Ads → Account Settings → API in the browser, where the key is pasted. `--no-browser` skips that.
3. It collects the client id, team id and key id. A flag replaces a saved id, and a saved id is kept when its flag is missing, so `setup --ad-account-id 42` changes only the account. `--ad-account-id auto` removes the saved account id, so the account is picked automatically again when the API user can access exactly one. A new or imported key drops the saved key id, because a key id belongs to one public key, unless `--key-id` is given in the same run. In a terminal it prompts for any id that is still missing. Without a terminal, as when Claude runs it, it saves the key pair and the ids it has, then ends with status `needs_ids`, and a second run passes the rest as flags.
4. It saves the ids and runs the `doctor` checks against the saved credentials, even when environment variables are set. When any `ASO_TRACKER_APPLE_ADS_*` variable is set, it also warns on stderr that the variables override the saved file.

Result:

```json
{
  "status": "saved",
  "configDir": "/Users/me/.config/aso-tracker",
  "keyCreated": false,
  "publicKey": "-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----\n",
  "verified": true,
  "shadowedByEnvironment": false
}
```

| Field                   | Description                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `status`                | `saved`, or `needs_ids` when a client id, team id or key id is neither given nor saved                             |
| `keyCreated`            | `true` when this run created or replaced the key pair                                                              |
| `publicKey`             | The PEM to paste into Apple Ads. It is public and safe to print                                                    |
| `verified`              | Whether the `doctor` checks passed. `null` with `needs_ids`                                                        |
| `shadowedByEnvironment` | `true` when `ASO_TRACKER_APPLE_ADS_*` variables are set, so other commands will use them instead of the saved file |

Without `--json` or `--jsonl`, `setup` prints the public key and the next step instead of a table.

It exits 0 when the credentials are saved and verified, or with `needs_ids`. A check that fails after saving is an `item` error keyed by `check`, with that check's code, such as `auth_failed` or `network_error`, next to the result with `verified: false`. That is exit 4, like any partial result. The credentials stay saved, so once the problem is fixed in Apple Ads, `apple doctor` confirms it without running `setup` again. Failing to write the files is a `command` error with `config_error`, exit 2, and nothing is saved.

### `apple logout`

```
aso-tracker apple logout
```

Deletes the saved credentials and private key. It can't revoke the key at Apple: remove it under Account Settings → API to do that. Environment variables are not affected, and when any `ASO_TRACKER_APPLE_ADS_*` variable is set it warns on stderr that the other commands will keep using them.

```json
{
  "removed": [
    "/Users/me/.config/aso-tracker/apple-ads.json",
    "/Users/me/.config/aso-tracker/apple-ads-key.pem"
  ]
}
```

`removed` is empty when nothing was saved, and the command still exits 0.

## Credentials

Only the Apple Ads commands need credentials. They come from one of two places:

1. **Environment variables.** When any `ASO_TRACKER_APPLE_ADS_*` variable is set, the saved file is ignored completely, so a CI job or the plugin never mixes its values with a developer's saved ones. The one exception is `setup`, which always checks the credentials it has just saved.
2. **The saved file** written by `apple setup`.

`doctor` reports which one was used.

### Saved file

`apple setup` writes to `$XDG_CONFIG_HOME/aso-tracker`. Without `XDG_CONFIG_HOME` that is `~/.config/aso-tracker` on macOS and Linux and `%APPDATA%\aso-tracker` on Windows.

| File                | Contents                                                     |
| ------------------- | ------------------------------------------------------------ |
| `apple-ads.json`    | `clientId`, `teamId`, `keyId` and the optional `adAccountId` |
| `apple-ads-key.pem` | The EC private key                                           |

The directory is created with mode 700 and the files with mode 600. These are the only files the CLI writes. It never stores results.

### Environment variables

| Variable                                 | Description                                               |
| ---------------------------------------- | --------------------------------------------------------- |
| `ASO_TRACKER_APPLE_ADS_CLIENT_ID`        | From Apple Ads → Account Settings → API                   |
| `ASO_TRACKER_APPLE_ADS_TEAM_ID`          | Same page                                                 |
| `ASO_TRACKER_APPLE_ADS_KEY_ID`           | Same page                                                 |
| `ASO_TRACKER_APPLE_ADS_PRIVATE_KEY`      | PEM text of the EC private key                            |
| `ASO_TRACKER_APPLE_ADS_PRIVATE_KEY_PATH` | Path to the PEM file. Used when `_PRIVATE_KEY` is unset   |
| `ASO_TRACKER_APPLE_ADS_AD_ACCOUNT_ID`    | Optional when the API user can access exactly one account |

## JSON output

### Envelope (`--json`)

Every command prints the same envelope:

```json
{
  "schemaVersion": 1,
  "command": "popularity",
  "store": "apple",
  "source": "apple-ads",
  "generatedAt": "2026-12-19T10:00:00Z",
  "app": { "appId": 123456, "name": "Squiz", "genreIds": [6014, 7018] },
  "results": [],
  "errors": []
}
```

| Field           | Description                                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` | Integer. Bumped on breaking changes                                                                                                |
| `command`       | The command within its store group, e.g. `apps search`                                                                             |
| `store`         | `apple`, the command group                                                                                                         |
| `source`        | `itunes-search`, `itunes-lookup`, `apple-ads`, `bundled` or `local` (`setup`, `logout`)                                            |
| `generatedAt`   | ISO 8601, UTC                                                                                                                      |
| `app`           | Present when the command was given `--app` and the app was found. `--jsonl` lines still carry the requested `appId` when it wasn't |
| `results`       | The command's results, in the shapes described above                                                                               |
| `errors`        | `item` errors, or one `command` error (see Errors). Empty when everything succeeded                                                |

### Lines (`--jsonl`)

Each line is one result or one error, so lines from different runs can be appended to one file and still be told apart. Every line starts with:

| Field           | Description                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| `type`          | `result` or `error`. Readers must check it                                                                       |
| `schemaVersion` | Copied from the envelope                                                                                         |
| `command`       | Copied from the envelope                                                                                         |
| `store`         | Copied from the envelope                                                                                         |
| `source`        | Copied from the envelope                                                                                         |
| `generatedAt`   | Copied from the envelope. The only timestamp for `popularity` and `top-terms`, whose results have no `checkedAt` |
| `appId`         | `app.appId` from the envelope, when the command was given `--app`                                                |

The result or error fields follow. A `rank` result line:

```json
{
  "type": "result",
  "schemaVersion": 1,
  "command": "rank",
  "store": "apple",
  "source": "itunes-search",
  "generatedAt": "2026-12-19T10:00:00Z",
  "appId": 123456,
  "term": "quiz game",
  "country": "us",
  "device": "iphone",
  "status": "ranked",
  "position": 14,
  "checkedAt": "2026-12-19T10:00:03Z"
}
```

A `popularity` result line, given `--app`:

```json
{
  "type": "result",
  "schemaVersion": 1,
  "command": "popularity",
  "store": "apple",
  "source": "apple-ads",
  "generatedAt": "2026-12-19T10:00:00Z",
  "appId": 123456,
  "term": "quiz game",
  "country": "us",
  "genre": "games",
  "period": {
    "granularity": "weekly",
    "start": "2026-12-06",
    "end": "2026-12-12"
  },
  "status": "found",
  "popularity": 62,
  "popularityLevel": 4,
  "genrePopularity": 71,
  "genreRank": 37
}
```

An error line:

```json
{
  "type": "error",
  "schemaVersion": 1,
  "command": "rank",
  "store": "apple",
  "source": "itunes-search",
  "generatedAt": "2026-12-19T10:00:00Z",
  "appId": 123456,
  "scope": "item",
  "code": "rate_limited",
  "message": "iTunes Search API rate limit reached",
  "term": "trivia",
  "country": "gb"
}
```

### Errors

```json
{
  "scope": "item",
  "code": "rate_limited",
  "message": "iTunes Search API rate limit reached",
  "term": "trivia",
  "country": "gb"
}
```

| Field     | Description                                                                                                                                                                                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scope`   | `item`: one item failed and the others went on. `command`: a fatal error that stopped the whole command                                                                                                                                                                             |
| `code`    | One of the codes below                                                                                                                                                                                                                                                              |
| `message` | Human-readable explanation                                                                                                                                                                                                                                                          |
| item keys | For `item` errors, the fields that identify the item: `term` and `country` for `rank`; `term`, `country` and `period` for `popularity`; `country` and `period` for `top-terms`; `country` for `apps search`; `appId` and `country` for `apps get`; `check` for `setup` and `doctor` |

Readers must use `scope`, not the presence of item keys, to tell the two apart. In `--jsonl`, every line carries the envelope's `appId`, including `command` errors. When one failed request covers several items, for example one popularity request for every term in a country, each affected item gets its own `item` error.

An unknown id in `apps get` is an `item` error with `not_found`: the other ids still return results (exit 4, or 3 if every id is unknown). Only an unknown app given to `--app`, or an unknown `--genre`, is a `command` error with exit 1.

`doctor` is the exception to exits 3 and 4: a failed check is an `item` error, but the command exits 2.

| Code                  | Meaning                                                                             |
| --------------------- | ----------------------------------------------------------------------------------- |
| `invalid_argument`    | Bad option or value                                                                 |
| `missing_credentials` | No credentials in the environment or the saved file, or a required value is missing |
| `config_error`        | The saved credentials can't be read, parsed or written                              |
| `invalid_private_key` | The key can't be read or isn't an EC P-256 key                                      |
| `auth_failed`         | Apple rejected the client secret or the token                                       |
| `account_not_found`   | No ad account, or more than one and none chosen                                     |
| `not_found`           | The app or genre doesn't exist                                                      |
| `rate_limited`        | The source kept returning 429 after retries                                         |
| `upstream_error`      | The source returned an unexpected error                                             |
| `network_error`       | The source couldn't be reached                                                      |

## Exit codes

| Code | Meaning                                                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Success: no errors. `results` may be empty, for example a search with no matches                                                               |
| 1    | Usage error: bad arguments, an unknown app given to `--app` or an unknown `--genre` (a `command` error)                                        |
| 2    | Configuration or authentication error (a `command` error)                                                                                      |
| 3    | Source failure: a `command` error from the source (`rate_limited`, `upstream_error`, `network_error`), or no results because every item failed |
| 4    | Partial results: at least one result and at least one `item` error                                                                             |
| 70   | Internal error, i.e. a bug in aso-tracker. stderr only                                                                                         |

When more than one applies, the first in this order wins: 2, 1, 3, 4.

What stdout contains for each:

| Exit code                      | `--json`                                                    | `--jsonl`                              | Table                                       |
| ------------------------------ | ----------------------------------------------------------- | -------------------------------------- | ------------------------------------------- |
| 0                              | Envelope with `results` (possibly empty), empty `errors`    | One result line per result, or nothing | Table, or nothing when there are no results |
| 1, 2, 3 with a `command` error | Envelope with empty `results` and the one `command` error   | One `command` error line               | Nothing                                     |
| 1, arguments can't be parsed   | Nothing                                                     | Nothing                                | Nothing                                     |
| 3, every item failed           | Envelope with empty `results` and one `item` error per item | One `item` error line per item         | Nothing                                     |
| 4                              | Envelope with `results` and `item` errors                   | Result lines and error lines           | Table of the results                        |

In every case a human-readable message for each error also goes to stderr, and a run with no results says so on stderr.

Arguments that can't be parsed at all (an unknown command or option, a missing required option, a missing or invalid option value) exit 1 with nothing on stdout, even when `--json` or `--jsonl` was given. Consumers should check for empty stdout before parsing. Errors found after parsing, such as an unknown `--app` or `--genre`, get the envelope as shown above.

## Examples

```sh
aso-tracker apple rank --app 123456 "quiz game" "trivia" --country us,gb --top 10
aso-tracker apple popularity "quiz game" --app 123456 --from 2026-11-01 --to 2026-12-06 --json
aso-tracker apple top-terms --genre games --country us --limit 50
cat terms.txt | aso-tracker apple rank --app 123456 - --jsonl >> history.jsonl
aso-tracker apple setup --client-id SEARCHADS.abc --team-id SEARCHADS.abc --key-id def --json
```

## Not in v1

- Google Play. Google has no official API for search rank or popularity, so there is no `google` group. The envelope's `store` field leaves room for one.
- Apple Ads impression share and search-term reports. Both cover only apps you advertise.
- Storing credentials in the OS keychain. The file needs no native modules, which keeps `npx` light.

## Checked with a real Apple Ads account

Apple's documentation left these open. A real account (an API Read Only user, no running campaigns) showed:

1. Popularity works without ad spend: no campaign has to run.
2. The popularity endpoint requires the `X-AP-Context` ad account header (HTTP 403 without it).
3. Single-value filters accept a plain value or a one-item array, and an `IN` filter takes at least 300 terms. The CLI sends 100 per request. Terms match ignoring case and come back lowercase.
4. A weekly row's `week` is the Sunday that starts the week. The CLI still accepts the Sunday after, which the docs also mention.
5. `NEW_PUBLICATION` is a catch-all: its top terms include books, reading, news, reference and weather apps.
6. A week can be available before Monday 07:00 UTC; the CLI still waits for the time Apple documents.
7. Errors come back as `{"error": {"errors": [{"messageCode", "message"}]}}`, not the documented shape. The CLI reads both.

Still open: how closely iTunes search positions match the App Store app on a device.
