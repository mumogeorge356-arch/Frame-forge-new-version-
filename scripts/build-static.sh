#!/bin/sh
set -eu

project_root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
output_dir=${1:-$project_root/dist}
case "$output_dir" in
  /*) ;;
  *) output_dir="$project_root/$output_dir" ;;
esac

# These are the existing GitHub FrameForge pages and their same-origin assets.
assets='index.html tasks.html editor.html image-studio.html app.css editor.css display-settings.css navigation-drawer.css navigation-drawer.js app.js display-settings.js composer.js editor.js firebase.js brand-logo.svg image-studio.css image-studio.js'
for asset in $assets; do
  if [ ! -f "$project_root/$asset" ]; then
    printf 'Required FrameForge web asset is missing: %s\n' "$project_root/$asset" >&2
    exit 1
  fi
done

mkdir -p "$output_dir"
# Remove this legacy platform manifest if the build directory is reused.
rm -f "$output_dir/manus-routes.json"
for asset in $assets; do
  cp "$project_root/$asset" "$output_dir/"
done

printf 'Static FrameForge assets ready: %s\n' "$output_dir"
