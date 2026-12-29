/**
 * @file contract.test.ts
 * @description Local loopback HTTP contract tests verifying native fetch integration,
 * all 14 callable endpoints, percent-encoding, headers, error semantics, timeouts,
 * redirects, rate limiting, and pagination using 100% synthetic fictional fixtures
 * without live network calls or real API keys.
 * @author tkozzer
 * @module contract
 */

import type { SyntheticHttpServer } from "../../tests/fixtures/mockServer";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { startSyntheticServer } from "../../tests/fixtures/mockServer";
import { SYNTHETIC_IDS } from "../../tests/fixtures/syntheticData";
import {
  AuthenticationError,
  createSetlistFMClient,
  extractPaginationInfo,
  getNextPageParams,
  NotFoundError,
  RateLimitError,
  RateLimitProfile,
  ServerError,
  SetlistFMAPIError,
  SetlistFMError,
  TimeoutError,
  ValidationError,
} from "../index";

describe("Local HTTP Contract Tests", () => {
  let fixtureServer: SyntheticHttpServer;

  beforeAll(async () => {
    fixtureServer = await startSyntheticServer({ itemsPerPage: 2 });
  });

  beforeEach(() => {
    fixtureServer.reset();
  });

  afterAll(async () => {
    await fixtureServer.close();
  });

  it("should call all 14 endpoints with exact paths, encoding, headers, and query strings", async () => {
    const client = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "setlistfm-ts-contract-test/1.0",
      language: "en",
      baseUrl: fixtureServer.baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });

    const artist = await client.getArtist(SYNTHETIC_IDS.artistPrimary);
    expect(artist.name).toBe("The Signal Drift");

    const artistSearch = await client.searchArtists({
      artistName: "The Signal Drift",
      sort: "relevance",
      p: 1,
    });
    expect(artistSearch.artist).toHaveLength(1);

    const artistSetlists = await client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, 1);
    expect(artistSetlists.page).toBe(1);
    expect(extractPaginationInfo(artistSetlists)).toEqual({
      currentPage: 1,
      totalItems: 3,
      itemsPerPage: 2,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    });
    expect(getNextPageParams(extractPaginationInfo(artistSetlists))).toEqual({ p: 2 });

    const city = await client.getCityByGeoId(SYNTHETIC_IDS.cityWithState);
    expect(city.name).toBe("Port Meridian");

    client.setLanguage("fr");
    const cities = await client.searchCities({ name: "Méridien", country: "XC", p: 1 });
    expect(cities.cities[0].state).toBeUndefined();
    expect(
      fixtureServer.recorded[fixtureServer.recorded.length - 1].headers["accept-language"],
    ).toBe("fr");

    const countries = await client.searchCountries();
    expect(countries.country).toHaveLength(4);

    const setlist = await client.getSetlist(SYNTHETIC_IDS.setlistSevenChar);
    expect(setlist.venue.city?.state).toBeUndefined();

    const setlistSearch = await client.searchSetlists({
      artistName: "The Signal Drift",
      lastUpdated: "20250309023000", // Valid UTC timestamp across US DST spring-forward
      p: 1,
    });
    expect(setlistSearch.setlist).toHaveLength(2);
    expect(setlistSearch.total).toBe(3);

    const venue = await client.getVenue(SYNTHETIC_IDS.venueWithState);
    expect(venue.name).toBe("Harborline Hall");

    const venueSearch = await client.searchVenues({
      name: "Harborline Hall",
      country: "XA",
      p: 1,
    });
    expect(venueSearch.venue).toHaveLength(1);

    const venueSetlists = await client.getVenueSetlists(SYNTHETIC_IDS.venueWithState, 1);
    expect(venueSetlists.page).toBe(1);
    expect(venueSetlists.setlist).toHaveLength(2);

    const user = await client.getUser(SYNTHETIC_IDS.userEncoded);
    expect(user.userId).toBe(SYNTHETIC_IDS.userEncoded);

    const attended = await client.getUserAttended(SYNTHETIC_IDS.userFull, 2);
    expect(attended.page).toBe(2);
    expect(attended.setlist).toHaveLength(1);

    const edited = await client.getUserEdited(SYNTHETIC_IDS.userEncoded, 1);
    expect(edited.setlist).toHaveLength(1);

    // Assert recorded HTTP paths, percent-encoding, and headers
    expect(fixtureServer.recorded.map((r) => r.url)).toEqual([
      `/rest/1.0/artist/${SYNTHETIC_IDS.artistPrimary}`,
      "/rest/1.0/search/artists?p=1&artistName=The+Signal+Drift&sort=relevance",
      `/rest/1.0/artist/${SYNTHETIC_IDS.artistPrimary}/setlists?p=1`,
      `/rest/1.0/city/${SYNTHETIC_IDS.cityWithState}`,
      "/rest/1.0/search/cities?p=1&country=XC&name=M%C3%A9ridien",
      "/rest/1.0/search/countries",
      `/rest/1.0/setlist/${SYNTHETIC_IDS.setlistSevenChar}`,
      "/rest/1.0/search/setlists?p=1&artistName=The+Signal+Drift&lastUpdated=20250309023000",
      `/rest/1.0/venue/${SYNTHETIC_IDS.venueWithState}`,
      "/rest/1.0/search/venues?p=1&country=XA&name=Harborline+Hall",
      `/rest/1.0/venue/${SYNTHETIC_IDS.venueWithState}/setlists?p=1`,
      "/rest/1.0/user/alex%20rivera%2F42",
      "/rest/1.0/user/synth-listener/attended?p=2",
      "/rest/1.0/user/alex%20rivera%2F42/edited?p=1",
    ]);

    expect(fixtureServer.recorded[0].headers["x-api-key"]).toBe("dummy-contract-key");
    expect(fixtureServer.recorded[0].headers.accept).toBe("application/json");
    expect(fixtureServer.recorded[0].headers["user-agent"]).toBe("setlistfm-ts-contract-test/1.0");
    expect(fixtureServer.recorded[0].headers["accept-language"]).toBe("en");
  });

  it("should enforce unified typed error semantics over real HTTP responses", async () => {
    const client = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl: fixtureServer.baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });

    // 404 throws NotFoundError which is also SetlistFMAPIError & SetlistFMError
    const err404 = await client.getArtist(SYNTHETIC_IDS.artistMissing).catch((e) => e);
    expect(err404).toBeInstanceOf(NotFoundError);
    expect(err404).toBeInstanceOf(SetlistFMAPIError);
    expect(err404).toBeInstanceOf(SetlistFMError);
    expect(err404.statusCode).toBe(404);

    // 401 & 403 preserve status codes
    const unauthClient = createSetlistFMClient({
      apiKey: "invalid-key",
      userAgent: "contract-test",
      baseUrl: fixtureServer.baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    const err401 = await unauthClient.searchCountries().catch((e) => e);
    expect(err401).toBeInstanceOf(AuthenticationError);
    expect(err401.statusCode).toBe(401);

    const forbiddenClient = createSetlistFMClient({
      apiKey: "forbidden-key",
      userAgent: "contract-test",
      baseUrl: fixtureServer.baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    const err403 = await forbiddenClient.searchCountries().catch((e) => e);
    expect(err403).toBeInstanceOf(AuthenticationError);
    expect(err403.statusCode).toBe(403);

    // 429 with numeric Retry-After header
    fixtureServer.setOverride(() => ({
      status: 429,
      headers: { "content-type": "application/json", "retry-after": "3" },
      body: JSON.stringify({
        code: 429,
        status: "Too Many Requests",
        message: "Rate limit exceeded",
      }),
    }));
    const err429 = await client.searchCountries().catch((e) => e);
    expect(err429).toBeInstanceOf(RateLimitError);
    expect(err429.statusCode).toBe(429);
    expect(err429.retryAfter).toBe(3000);

    // 503 preserves exact 503 status code
    fixtureServer.setOverride(() => ({
      status: 503,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: 503,
        status: "Service Unavailable",
        message: "Upstream maintenance",
      }),
    }));
    const err503 = await client.searchCountries().catch((e) => e);
    expect(err503).toBeInstanceOf(ServerError);
    expect(err503.statusCode).toBe(503);
    expect(err503.message).toBe("Upstream maintenance");

    // Client-side validation rejects page = 0 instead of dropping it
    await expect(client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, 0)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(client.getVenueSetlists(SYNTHETIC_IDS.venueWithState, 0)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(client.getUserAttended(SYNTHETIC_IDS.userFull, 0)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(client.searchSetlists({ p: 2 })).rejects.toBeInstanceOf(ValidationError);
  });

  it("should enforce real request timeouts and block cross-origin redirects", async () => {
    const fastTimeoutClient = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl: fixtureServer.baseUrl,
      timeout: 60,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });

    // Real delayed response exceeds 60ms timeout
    fixtureServer.setRawHandler((req, res) => {
      const timer = setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              country: [],
              total: 0,
              page: 1,
              itemsPerPage: 20,
            }),
          );
        }
      }, 250);
      req.on("close", () => {
        clearTimeout(timer);
        if (!res.writableEnded) {
          res.destroy();
        }
      });
    });

    await expect(fastTimeoutClient.searchCountries()).rejects.toBeInstanceOf(TimeoutError);

    // Cross-origin redirect must be blocked without leaking x-api-key
    const redirectClient = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl: fixtureServer.baseUrl,
      timeout: 5000,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    fixtureServer.setRawHandler((_req, res) => {
      res.writeHead(302, { location: "https://external.example.invalid/leak" });
      res.end();
    });
    await expect(redirectClient.searchCountries()).rejects.toThrow(
      "Cross-origin redirect blocked to prevent API key exposure",
    );
  });

  it("should throttle concurrent Promise.all bursts according to the configured rate limit", async () => {
    const arrivalTimes: number[] = [];
    fixtureServer.setRawHandler((req, res) => {
      if (req.url === "/rest/1.0/search/countries") {
        arrivalTimes.push(Date.now());
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          country: [],
          total: 0,
          page: 1,
          itemsPerPage: 20,
        }),
      );
    });

    const client = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl: fixtureServer.baseUrl,
      rateLimit: {
        profile: RateLimitProfile.STANDARD, // 2 req/sec
      },
    });

    // Fire 3 concurrent requests: at most 2 may run in the first second window, 3rd must wait for the next second
    await Promise.all([
      client.searchCountries(),
      client.searchCountries(),
      client.searchCountries(),
    ]);

    expect(arrivalTimes).toHaveLength(3);
    const firstWindow = Math.floor(arrivalTimes[0] / 1000);
    const thirdWindow = Math.floor(arrivalTimes[2] / 1000);
    expect(thirdWindow).toBeGreaterThan(firstWindow);
  });
});
