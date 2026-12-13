#!/usr/bin/env bash
# Build what the server runs into dist/app/: the Next.js standalone server (node server.js)
# with its static files and the drizzle migrations (applied on startup).
#   ./deploy/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf dist
NEXT_TELEMETRY_DISABLED=1 npx next build
mkdir -p dist
cp -R .next/standalone dist/app
cp -R .next/static dist/app/.next/static
[ -d public ] && cp -R public dist/app/public
cp -R drizzle dist/app/drizzle
# never ship local secrets or the local PGlite database, even if a trace picked them up
rm -rf dist/app/.env* dist/app/.data
# sharp is only for next/image optimization, which this app doesn't use; the traced copy is a
# build-machine (macOS) binary that would never load on the server anyway
rm -rf dist/app/node_modules/sharp dist/app/node_modules/@img

du -sh dist/app
