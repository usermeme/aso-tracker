---
name: research-keywords
description: Find App Store keywords and competitors for an iOS app. Use when the user wants keyword ideas, search popularity or volume of terms, wants to know who ranks for a term, or wants to compare their app with competitors.
---

# Research keywords

Rank and competitor data come from the iTunes Search API, through the `aso-tracker` CLI. It needs no account.

## Who ranks for a term

`--top` returns the first apps of each search, at no extra cost:

```sh
npx -y aso-tracker apple rank --app <appId> "<term>" "<term>" --top 10 --json
```

Each result has the app's `position` (or `not_in_top_200`) and a `top` list of `{ position, appId, name }`. Apps that appear in the top lists of many terms are the main competitors.

## Look at competitors

```sh
npx -y aso-tracker apple apps get <id> <id> --country us --json
```

Compare names, genres, ratings and rating counts. A competitor's name often holds the terms it targets.

## Suggest terms

Build candidates from:

- words and phrases in competitors' names
- the app's genre and subgenre (`npx -y aso-tracker apple genres --search <text>`)
- what the user says the app does, in the words a user would search

Check the candidates with `rank` and favour terms where the app already ranks in the top 50, or where the top results are weak (few ratings). Add the ones the user picks to `aso/<slug>/terms.txt`.

## Search popularity

How often a term is searched comes from Apple Ads and needs credentials. Check them first with `npx -y aso-tracker apple doctor --json`; if a check fails, use the `connect-apple-ads` skill. Without credentials, judge demand from the competitors that rank for a term.

Popularity of candidate terms, in the app's genre:

```sh
npx -y aso-tracker apple popularity --app <appId> "<term>" "<term>" --json
```

- `popularity` (1–100) and `popularityLevel` (1–5) compare a term with every search in the country; `genrePopularity` and `genreRank` compare it within the genre.
- `not_in_top_terms` means the term isn't among the genre's 500 most-searched terms: low volume, but often less competition.
- Add `--from` and `--to` (dates) to see a trend, and `--granularity monthly` for longer ones.

Ideas from what people search most in the genre:

```sh
npx -y aso-tracker apple top-terms --app <appId> --limit 100 --json
```

The best candidates combine high popularity with a rank the app can reach: check them with `rank` and favour terms where the app is already in the top 50, or where the leaders are weak.
