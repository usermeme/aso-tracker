---
name: check-ranks
description: Check the App Store search ranks of tracked keywords, append them to the history and report what moved. Use when the user asks how their keywords or app rank today, what changed, or to run the ASO check.
---

# Check ranks

Needs an `aso/<slug>/` folder with `app.json` and `terms.txt`. If there is none, use the `track-app` skill first. If there are several apps, check the one the user named, or all of them.

## 1. Run the check

Read `app.json`, then append fresh results to the history:

```sh
npx -y aso-tracker apple rank --app <appId> - \
  --country <countries, comma-separated> --device <device> --jsonl \
  < aso/<slug>/terms.txt >> aso/<slug>/history.jsonl
```

The CLI waits 3 seconds between searches, so a run takes about `terms × countries × 3` seconds: 50 terms in 2 countries is 5 minutes. Tell the user the estimate, and run long checks in the background.

Progress goes to stderr and only data goes to stdout, so the history stays clean.

## 2. Read the exit code

| Code | Meaning                         | What to do                                                  |
| ---- | ------------------------------- | ----------------------------------------------------------- |
| 0    | Every term was checked          | Report                                                      |
| 4    | Some terms failed               | Report the rest; the failed ones are `"type":"error"` lines |
| 3    | iTunes failed for every term    | Nothing useful was added; suggest trying again later        |
| 1    | The app id is not in the stores | Check `app.json`                                            |

## 3. Report what moved

Compare the newest run with the one before it:

```sh
node <this skill's base directory>/scripts/compare-ranks.mjs aso/<slug>/history.jsonl
```

It prints one row per term and country: the previous position, the new one and the change. Positions are 1 to 200; `>200` means the app is not in the first 200 results.

Summarize for the user:

- the biggest gains and drops
- terms that entered or left the top 200
- terms still outside the top 200, which may be worth replacing

The position is the iTunes search position. It can differ a little from what the App Store app shows on a device.

## Schedule it

Ranks move daily at most. Suggest running this skill once a day or a few times a week, and committing `aso/` afterwards.
