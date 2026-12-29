#!/usr/bin/env bash
set -euo pipefail

# SetlistFM TypeScript Client - Run All Examples (requires Node.js >= 22.18 with native TS & --env-file)
DELAY_BETWEEN_SCRIPTS=1
DELAY_BETWEEN_CATEGORIES=10
TIMEOUT_DURATION=60

if [ ! -f ".env" ]; then
  echo "Error: .env file not found in project root. Create .env with SETLISTFM_API_KEY=your-key" >&2
  exit 1
fi

if [ ! -f "dist/index.mjs" ]; then
  echo "Error: dist/index.mjs not found. Run 'vp pack' before running examples." >&2
  exit 1
fi

TIMEOUT_CMD=""
if command -v timeout >/dev/null 2>&1; then
  TIMEOUT_CMD="timeout ${TIMEOUT_DURATION}"
elif command -v gtimeout >/dev/null 2>&1; then
  TIMEOUT_CMD="gtimeout ${TIMEOUT_DURATION}"
fi

run_script() {
  local script_path="$1"
  local script_name="$2"
  echo "Running: ${script_name} (${script_path})"
  if [ -n "$TIMEOUT_CMD" ]; then
    $TIMEOUT_CMD node --env-file=.env "$script_path" || echo "Warning: ${script_name} exited non-zero"
  else
    node --env-file=.env "$script_path" || echo "Warning: ${script_name} exited non-zero"
  fi
  sleep "$DELAY_BETWEEN_SCRIPTS"
}

for script in \
  "examples/artists/basicArtistLookup.ts:Basic Artist Lookup" \
  "examples/artists/searchArtists.ts:Search Artists" \
  "examples/artists/getArtistSetlists.ts:Get Artist Setlists" \
  "examples/artists/completeExample.ts:Complete Artist Workflow"; do
  run_script "${script%%:*}" "${script#*:}"
done
sleep "$DELAY_BETWEEN_CATEGORIES"

for script in \
  "examples/cities/basicCityLookup.ts:Basic City Lookup" \
  "examples/cities/searchCities.ts:Search Cities" \
  "examples/cities/completeExample.ts:Complete City Workflow"; do
  run_script "${script%%:*}" "${script#*:}"
done
sleep "$DELAY_BETWEEN_CATEGORIES"

for script in \
  "examples/countries/basicCountriesLookup.ts:Basic Countries Lookup" \
  "examples/countries/countriesAnalysis.ts:Countries Analysis" \
  "examples/countries/completeExample.ts:Complete Countries Workflow"; do
  run_script "${script%%:*}" "${script#*:}"
done
sleep "$DELAY_BETWEEN_CATEGORIES"

for script in \
  "examples/setlists/basicSetlistLookup.ts:Basic Setlist Lookup" \
  "examples/setlists/searchSetlists.ts:Search Setlists" \
  "examples/setlists/advancedAnalysis.ts:Advanced Setlist Analysis" \
  "examples/setlists/completeExample.ts:Complete Setlist Workflow"; do
  run_script "${script%%:*}" "${script#*:}"
done
sleep "$DELAY_BETWEEN_CATEGORIES"

run_script "examples/users/userActivity.ts" "User Activity (Attended & Edited)"
sleep "$DELAY_BETWEEN_CATEGORIES"

for script in \
  "examples/venues/basicVenueLookup.ts:Basic Venue Lookup" \
  "examples/venues/searchVenues.ts:Search Venues" \
  "examples/venues/getVenueSetlists.ts:Get Venue Setlists" \
  "examples/venues/completeExample.ts:Complete Venue Workflow"; do
  run_script "${script%%:*}" "${script#*:}"
done

echo "All 19 examples finished."
