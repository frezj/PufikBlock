#!/bin/bash
# Makes the Xcode project and an unsigned PufikBlock.ipa. Needs a Mac with
# Xcode 26.2 or newer, node and xcodegen.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d build/extension ] || node scripts/build-extension.mjs

set=build/Assets.xcassets
rm -rf "$set"
mkdir -p "$set/AppIcon.appiconset" "$set/Pufik.imageset"
cp app/icon.png "$set/AppIcon.appiconset/icon.png"
cp app/pufik.jpg "$set/Pufik.imageset/pufik.jpg"
echo '{"info":{"author":"xcode","version":1}}' > "$set/Contents.json"
echo '{"images":[{"filename":"icon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$set/AppIcon.appiconset/Contents.json"
echo '{"images":[{"filename":"pufik.jpg","idiom":"universal"}],"info":{"author":"xcode","version":1}}' > "$set/Pufik.imageset/Contents.json"

export VERSION BUILD
VERSION="$(cat build/version.txt)"
BUILD="${GITHUB_RUN_NUMBER:-1}"
xcodegen generate --spec app/project.yml

[ "${1:-}" = project ] && exit 0

xcodebuild archive -quiet \
  -project app/PufikBlock.xcodeproj -scheme PufikBlock \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath build/PufikBlock.xcarchive \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=

rm -rf build/ipa && mkdir -p build/ipa/Payload
cp -R build/PufikBlock.xcarchive/Products/Applications/PufikBlock.app build/ipa/Payload/
(cd build/ipa && zip -qry ../pufik-block-ios.ipa Payload)
ls -la build/pufik-block-ios.ipa
