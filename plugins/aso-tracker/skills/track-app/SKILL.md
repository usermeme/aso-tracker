---
name: track-app
description: Start tracking an App Store app's keyword ranks. Use when the user wants to track, monitor or follow keywords or search rankings for an iOS app, or set up ASO tracking in this project.
---

# Track an app

Tracking lives in the user's project, in an `aso/` folder, so the history can be committed and compared over time. The `aso-tracker` CLI is stateless: it fetches and prints. This skill keeps the state.

## 1. Find the app

If the user gave an App Store id or URL (`apps.apple.com/.../id570060128`), use that id. Otherwise search and ask the user to confirm the right one:

```sh
npx -y aso-tracker apple apps search "<app name>" --limit 5 --json
```

Then fetch its details for the storefronts the user cares about (default `us`):

```sh
npx -y aso-tracker apple apps get <id> --country us,gb --json
```

## 2. Choose keywords

Ask the user for the terms they want to rank for. Offer a starting list built from:

- words in the app's name and its genre
- what the user says the app does
- terms the user's competitors rank for (see the `research-keywords` skill)

Keep it to terms people would actually type, 10 to 50 to start. Each term costs one request per country, and iTunes allows about 20 a minute.

## 3. Write the tracking files

Use a short lowercase slug of the app name, such as `aso/duolingo/`:

- `aso/<slug>/app.json`:

  ```json
  {
    "appId": 570060128,
    "name": "Duolingo: Learn Languages",
    "countries": ["us", "gb"],
    "device": "iphone"
  }
  ```

- `aso/<slug>/terms.txt`: one term per line, lowercase, no duplicates.

`history.jsonl` is created by the first rank check. Don't create it by hand.

## 4. First check

Run the `check-ranks` skill now, so the user sees where they stand today. Suggest committing `aso/` after each check, so git keeps the history too.
