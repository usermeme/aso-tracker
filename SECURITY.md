# Security policy

## Supported versions

Only the latest release of `aso-tracker` on npm gets security fixes.

## Reporting a vulnerability

Please don't open a public issue. Report it privately through [GitHub's security advisories](https://github.com/usermeme/aso-tracker/security/advisories/new) instead. You'll get a reply within a week.

Useful details: the version (`aso-tracker --version`), the command you ran, and what an attacker could do.

## Credentials

`aso-tracker apple setup` saves Apple Ads credentials and a private key under `~/.config/aso-tracker/`, readable only by your user. aso-tracker sends them only to Apple: the private key never leaves your machine, and the token made from it goes only to Apple's sign-in service and the Apple Ads API. A report that shows them leaking anywhere else, to logs, to output or to other users, is in scope.
