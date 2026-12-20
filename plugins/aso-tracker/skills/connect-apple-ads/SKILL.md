---
name: connect-apple-ads
description: Connect the aso-tracker CLI to Apple Ads with API credentials. Use when the user wants keyword search popularity, mentions Apple Ads or Search Ads API keys, or asks how to set up credentials for aso-tracker.
---

# Connect Apple Ads

Search popularity comes from the Apple Ads Platform API, which needs an API key. Apple has no browser sign-in for this: the user uploads a public key in Apple Ads and copies three ids back. `aso-tracker apple setup` does the local half.

## What the user does in Apple Ads

1. Have an Apple Ads account. Sign in at https://app-ads.apple.com (ads.apple.com is only the public site).
2. Have an API user. An account admin invites one under Account Settings > User Management with an API role, such as API Account Read Only. Only API users can create keys.
3. Sign in as the API user. The key is pasted under Account Settings > API.

## Run setup in two steps

Claude runs commands without a terminal, so `setup` can't prompt. First run, to create the key:

```sh
npx -y aso-tracker apple setup --json
```

The result has `"status": "needs_ids"` and a `publicKey`. Show the user the public key, including the BEGIN and END lines, and ask them to paste it in Apple Ads under Account Settings > API and click Save. Apple then shows a `clientId`, a `teamId` and a `keyId`. Ask the user for them.

Second run, with the ids:

```sh
npx -y aso-tracker apple setup --client-id <clientId> --team-id <teamId> --key-id <keyId> --json
```

`"status": "saved"` with `"verified": true` means the credentials are saved in the user's config folder (`~/.config/aso-tracker`, readable only by them). Never print or copy the private key: it stays in that folder.

If the user can see more than one ad account, add `--ad-account-id <id>`.

## Good to know

- `shadowedByEnvironment: true` means `ASO_TRACKER_APPLE_ADS_*` variables are set, and the other commands will use those instead of the saved file.
- `aso-tracker apple logout` deletes the saved credentials. The key stays registered in Apple Ads until the user removes it there.
- `npx -y aso-tracker apple doctor --json` checks the credentials step by step: ids, key, client secret, token, ad account. The first failed check says what to fix.
- `account_not_found` with several accounts: list them with `npx -y aso-tracker apple accounts --json`, ask the user which to use, and save it with `apple setup --ad-account-id <id>`.
