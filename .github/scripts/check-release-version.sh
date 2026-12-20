#!/usr/bin/env bash
set -euo pipefail

version="$(node -p 'require("./packages/cli/package.json").version')"

if [[ "${TAG}" != "v${version}" ]]; then
  echo "::error::Tag ${TAG} does not match version ${version} in packages/cli/package.json"
  exit 1
fi

if [[ "${version}" == *-* ]]; then
  echo "dist_tag=next" >>"${GITHUB_OUTPUT}"
  echo "prerelease=true" >>"${GITHUB_OUTPUT}"
else
  echo "dist_tag=latest" >>"${GITHUB_OUTPUT}"
  echo "prerelease=false" >>"${GITHUB_OUTPUT}"
fi
