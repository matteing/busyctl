#!/bin/sh
set -eu
revision=dc97750700d5a8921d7b34a598b786bbd9381139
cache=onboard/.cache
repo="$cache/emulator-$revision"
mkdir -p "$cache"
if [ ! -d "$repo" ]; then
  tmp=$(mktemp -d "$cache/clone.XXXXXX")
  trap 'rm -rf "$tmp"' EXIT
  git clone --depth 1 --branch v0.1.0-beta.8 https://github.com/busy-app/busybar-emulator "$tmp"
  test "$(git -C "$tmp" rev-parse HEAD)" = "$revision"
  mv "$tmp" "$repo"
fi
test "$(git -C "$repo" rev-parse HEAD)" = "$revision"
exec node "$repo/packages/server/index.mjs" --firmware 1.5.1 --data "$cache/device" --port 8640
