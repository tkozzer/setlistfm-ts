# Examples

Runnable TypeScript examples covering all 6 setlist.fm API v1.0 resource groups (`artists`, `cities`, `countries`, `setlists`, `users`, and `venues`). Every example imports from `"setlistfm-ts"` just like an external consumer.

## Running Examples Locally

Requires **Node.js `>=22.18.0`** (for native TypeScript stripping and `--env-file`) and a valid [setlist.fm API key](https://www.setlist.fm/settings/api).

```bash
# 1. Build dist/ so Node resolves the "setlistfm-ts" package self-reference
vp pack

# 2. Configure your local .env (gitignored; never commit real keys)
echo "SETLISTFM_API_KEY=your-api-key-here" > .env

# 3. Run any single example
node --env-file=.env examples/artists/basicArtistLookup.ts

# Or run all 19 examples sequentially
./examples/run-all-examples.sh
```

> [!NOTE]
> Automated tests never make live setlist.fm API calls or use real credentials. See [`src/__test__/contract.test.ts`](../src/__test__/contract.test.ts) for local loopback `node:http` contract tests using dummy keys.

## Available Examples (19)

| Resource  | File                                                                       | Demonstrates                                                                 |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Artists   | [`artists/basicArtistLookup.ts`](./artists/basicArtistLookup.ts)           | `getArtist` by MBID and error handling                                       |
| Artists   | [`artists/searchArtists.ts`](./artists/searchArtists.ts)                   | `searchArtists` with sorting, pagination, and `NotFoundError`                |
| Artists   | [`artists/getArtistSetlists.ts`](./artists/getArtistSetlists.ts)           | `getArtistSetlists(mbid, page)` pagination and year summaries                |
| Artists   | [`artists/completeExample.ts`](./artists/completeExample.ts)               | End-to-end artist discovery and setlist statistics                           |
| Cities    | [`cities/basicCityLookup.ts`](./cities/basicCityLookup.ts)                 | `getCityByGeoId` lookup and optional state handling                          |
| Cities    | [`cities/searchCities.ts`](./cities/searchCities.ts)                       | `searchCities` filters, pagination, and 404 empty-result handling            |
| Cities    | [`cities/completeExample.ts`](./cities/completeExample.ts)                 | Multi-city lookup and geographic analysis                                    |
| Countries | [`countries/basicCountriesLookup.ts`](./countries/basicCountriesLookup.ts) | `searchCountries` retrieval and code lookups                                 |
| Countries | [`countries/countriesAnalysis.ts`](./countries/countriesAnalysis.ts)       | Country distribution and city integration                                    |
| Countries | [`countries/completeExample.ts`](./countries/completeExample.ts)           | Complete country validation and reporting workflow                           |
| Setlists  | [`setlists/basicSetlistLookup.ts`](./setlists/basicSetlistLookup.ts)       | `getSetlist` details, sets, encores, and songs                               |
| Setlists  | [`setlists/searchSetlists.ts`](./setlists/searchSetlists.ts)               | `searchSetlists` by artist, year, date, venue, and tour                      |
| Setlists  | [`setlists/advancedAnalysis.ts`](./setlists/advancedAnalysis.ts)           | Song frequency, cover, guest, and temporal analysis                          |
| Setlists  | [`setlists/completeExample.ts`](./setlists/completeExample.ts)             | Full setlist discovery workflow                                              |
| Users     | [`users/userActivity.ts`](./users/userActivity.ts)                         | `getUserAttended`, `getUserEdited`, `extractPaginationInfo`, `NotFoundError` |
| Venues    | [`venues/basicVenueLookup.ts`](./venues/basicVenueLookup.ts)               | `getVenue` details and coordinates                                           |
| Venues    | [`venues/searchVenues.ts`](./venues/searchVenues.ts)                       | `searchVenues` by city, state, country, and name                             |
| Venues    | [`venues/getVenueSetlists.ts`](./venues/getVenueSetlists.ts)               | `getVenueSetlists(venueId, page)` multi-page history                         |
| Venues    | [`venues/completeExample.ts`](./venues/completeExample.ts)                 | Venue comparison across major music cities                                   |

## Further Reading

- [API Reference](../docs/api-reference.md)
- [Guides — Authentication, Rate Limiting, Pagination & Errors](../docs/guides.md)
