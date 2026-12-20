# aso-tracker plugin for Claude Code

Track App Store keyword ranks with Claude. The plugin keeps the state, the [aso-tracker CLI](https://github.com/usermeme/aso-tracker) fetches the data, and both use only Apple's official APIs.

## Install

```
/plugin marketplace add usermeme/aso-tracker
/plugin install aso-tracker@aso-tracker
```

The skills run the CLI with `npx`, so Node.js 26 or later must be installed.

## What you can ask

- "Track the keywords for my app Duolingo" (`track-app`): finds the app, helps you pick terms and writes `aso/<app>/`.
- "How do my keywords rank today?" (`check-ranks`): checks every term, appends to `aso/<app>/history.jsonl` and reports the biggest moves.
- "Who ranks for 'learn spanish'?" or "How popular is 'learn spanish'?" (`research-keywords`): competitors, search popularity and keyword ideas.
- "Set up my Apple Ads keys" (`connect-apple-ads`): walks through `aso-tracker apple setup` for search popularity.

## Where the data lives

Everything is in an `aso/` folder in your project:

```
aso/duolingo/
  app.json        # app id, countries, device
  terms.txt       # one keyword per line
  history.jsonl   # one line per term, country and check
  popularity.jsonl  # weekly popularity, once Apple Ads is connected
```

Commit it to keep the history in git.
