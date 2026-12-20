---
name: research-keywords
description: Find App Store keywords and competitors for an iOS app. Use when the user wants keyword ideas, wants to know who ranks for a term, or wants to compare their app with competitors.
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

How often a term is searched comes from Apple Ads, which needs credentials. The `popularity` and `top-terms` commands are not released yet. Until they are, judge demand from the competitors that rank for a term. To prepare, see the `connect-apple-ads` skill.
