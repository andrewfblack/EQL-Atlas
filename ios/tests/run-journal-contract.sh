#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
build=$(mktemp -d "${TMPDIR:-/tmp}/eql-journal-tests.XXXXXX")
trap 'rm -f "$build/journal-contract-tests"; rmdir "$build"' EXIT
"${SWIFTC:-swiftc}" ios/EQLAtlas/DirectError.swift ios/EQLAtlas/DirectJournal.swift \
  ios/EQLAtlas/DirectPlanning.swift ios/EQLAtlas/DirectLocation.swift \
  ios/EQLAtlas/DirectExports.swift ios/EQLAtlas/DirectSession.swift \
  ios/EQLAtlas/DirectDashboard.swift ios/EQLAtlas/DirectWishlist.swift \
  ios/EQLAtlas/DirectCampTools.swift ios/EQLAtlas/DirectFactions.swift \
  ios/EQLAtlas/AtlasRouting.swift ios/EQLAtlas/AtlasLabelLayout.swift ios/EQLAtlas/ZonePlaces.swift \
  ios/EQLAtlas/AtlasTileLayout.swift ios/EQLAtlas/PairingTarget.swift \
  ios/tests/JournalContractTests.swift -o "$build/journal-contract-tests"
"$build/journal-contract-tests"
