/**
 * @file contract.test.ts
 * @description Local loopback HTTP contract tests verifying native fetch integration,
 * endpoint paths/encoding, headers, error semantics, timeouts, redirects, rate limiting,
 * and pagination without live network calls or real API keys.
 * @author tkozzer
 * @module contract
 */

import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";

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

type RecordedRequest = {
  method?: string;
  url?: string;
  headers: IncomingMessage["headers"];
};

const phishFixture = JSON.parse(
  readFileSync(resolve("docs/setlist-fm-docs/examples/phish-setlists-response.json"), "utf-8"),
);

describe("Local HTTP Contract Tests", () => {
  let server: Server;
  let baseUrl: string;
  const recorded: RecordedRequest[] = [];
  let customHandler: ((req: IncomingMessage, res: ServerResponse) => void) | null = null;

  beforeAll(async () => {
    server = createServer((req, res) => {
      recorded.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
      });

      if (customHandler) {
        customHandler(req, res);
        return;
      }

      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const path = url.pathname;

      const sendJson = (
        status: number,
        body: unknown,
        extraHeaders: Record<string, string> = {},
      ): void => {
        res.writeHead(status, { "content-type": "application/json", ...extraHeaders });
        res.end(JSON.stringify(body));
      };

      // Verify auth header on standard requests
      if (req.headers["x-api-key"] === "invalid-key") {
        sendJson(401, { code: 401, status: "Unauthorized", message: "Invalid API key" });
        return;
      }
      if (req.headers["x-api-key"] === "forbidden-key") {
        sendJson(403, { code: 403, status: "Forbidden", message: "Access denied" });
        return;
      }

      if (path === "/rest/1.0/artist/b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d") {
        sendJson(200, {
          mbid: "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
          name: "The Beatles",
          sortName: "Beatles, The",
          disambiguation: "John, Paul, George and Ringo",
          url: "https://www.setlist.fm/setlists/the-beatles-23d6a88b.html",
        });
        return;
      }

      if (path === "/rest/1.0/artist/b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d/setlists") {
        sendJson(200, {
          type: "setlists",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 42,
          setlist: [phishFixture.setlist[0]],
        });
        return;
      }

      if (path === "/rest/1.0/search/artists") {
        sendJson(200, {
          type: "artists",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 1,
          artist: [
            {
              mbid: "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
              name: "The Beatles",
              sortName: "Beatles, The",
            },
          ],
        });
        return;
      }

      if (path === "/rest/1.0/city/5357527") {
        sendJson(200, {
          id: "5357527",
          name: "Hollywood",
          state: "California",
          stateCode: "CA",
          coords: { lat: 34.0983, long: -118.3267 },
          country: { code: "US", name: "United States" },
        });
        return;
      }

      if (path === "/rest/1.0/search/cities") {
        sendJson(200, {
          type: "cities",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 1,
          cities: [
            {
              id: "1880252",
              name: "Singapore",
              coords: { lat: 1.2897, long: 103.8501 },
              country: { code: "SG", name: "Singapore" },
            },
          ],
        });
        return;
      }

      if (path === "/rest/1.0/search/countries") {
        sendJson(200, {
          type: "countries",
          itemsPerPage: 250,
          page: 1,
          total: 2,
          country: [
            { code: "US", name: "United States" },
            { code: "SG", name: "Singapore" },
          ],
        });
        return;
      }

      if (path === "/rest/1.0/setlist/235d0827") {
        // International city without state/stateCode should validate cleanly
        const intlSetlist = structuredClone(phishFixture.setlist[0]);
        delete intlSetlist.venue.city.state;
        delete intlSetlist.venue.city.stateCode;
        sendJson(200, intlSetlist);
        return;
      }

      if (path === "/rest/1.0/search/setlists") {
        sendJson(200, phishFixture);
        return;
      }

      if (path === "/rest/1.0/venue/33d62cf9") {
        sendJson(200, phishFixture.setlist[0].venue);
        return;
      }

      if (path === "/rest/1.0/venue/33d62cf9/setlists") {
        sendJson(200, {
          type: "setlists",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 45,
          setlist: [phishFixture.setlist[0]],
        });
        return;
      }

      if (path === "/rest/1.0/search/venues") {
        sendJson(200, {
          type: "venues",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 1,
          venue: [phishFixture.setlist[0].venue],
        });
        return;
      }

      if (path === "/rest/1.0/user/jane%20doe%2F1") {
        sendJson(200, {
          userId: "jane doe/1",
          fullname: "Jane Doe",
          url: "https://www.setlist.fm/user/jane%20doe",
        });
        return;
      }

      if (path === "/rest/1.0/user/jane%20doe%2F1/attended") {
        sendJson(200, {
          type: "setlists",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 25,
          setlist: [phishFixture.setlist[0]],
        });
        return;
      }

      if (path === "/rest/1.0/user/jane%20doe%2F1/edited") {
        sendJson(200, {
          type: "setlists",
          itemsPerPage: 20,
          page: Number(url.searchParams.get("p") ?? "1"),
          total: 12,
          setlist: [phishFixture.setlist[1]],
        });
        return;
      }

      sendJson(404, { code: 404, status: "Not Found", message: "not found" });
    });

    await new Promise<void>((resolveReady) => {
      server.listen(0, "127.0.0.1", () => resolveReady());
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}/rest/1.0`;
  });

  beforeEach(() => {
    recorded.length = 0;
    customHandler = null;
  });

  afterAll(async () => {
    await new Promise<void>((resolveClose, rejectClose) => {
      server.close((err) => (err ? rejectClose(err) : resolveClose()));
    });
  });

  it("should call all 14 endpoints with exact paths, encoding, headers, and query strings", async () => {
    const client = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "setlistfm-ts-contract-test/1.0",
      language: "en",
      baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });

    const artist = await client.getArtist("b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d");
    expect(artist.name).toBe("The Beatles");

    const artistSearch = await client.searchArtists({
      artistName: "The Beatles",
      sort: "relevance",
      p: 2,
    });
    expect(artistSearch.artist).toHaveLength(1);

    const artistSetlists = await client.getArtistSetlists(
      "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
      2,
    );
    expect(artistSetlists.page).toBe(2);
    expect(extractPaginationInfo(artistSetlists)).toEqual({
      currentPage: 2,
      totalItems: 42,
      itemsPerPage: 20,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: true,
    });
    expect(getNextPageParams(extractPaginationInfo(artistSetlists))).toEqual({ p: 3 });

    const city = await client.getCityByGeoId("5357527");
    expect(city.name).toBe("Hollywood");

    client.setLanguage("de");
    const cities = await client.searchCities({ name: "Singapore", country: "SG", p: 1 });
    expect(cities.cities[0].state).toBeUndefined();
    expect(recorded[recorded.length - 1].headers["accept-language"]).toBe("de");

    const countries = await client.searchCountries();
    expect(countries.country).toHaveLength(2);

    const setlist = await client.getSetlist("235d0827");
    expect(setlist.venue.city?.state).toBeUndefined();

    const setlistSearch = await client.searchSetlists({
      artistName: "Phish",
      lastUpdated: "20250309023000", // Valid UTC timestamp across US DST spring-forward
      p: 1,
    });
    expect(setlistSearch.setlist).toHaveLength(20);

    const venue = await client.getVenue("33d62cf9");
    expect(venue.name).toBe("Hollywood Bowl");

    const venueSearch = await client.searchVenues({ name: "Hollywood Bowl", country: "US", p: 1 });
    expect(venueSearch.venue).toHaveLength(1);

    const venueSetlists = await client.getVenueSetlists("33d62cf9", 3);
    expect(venueSetlists.page).toBe(3);

    const user = await client.getUser("jane doe/1");
    expect(user.userId).toBe("jane doe/1");

    const attended = await client.getUserAttended("jane doe/1", 2);
    expect(attended.page).toBe(2);

    const edited = await client.getUserEdited("jane doe/1", 1);
    expect(edited.setlist).toHaveLength(1);

    // Assert recorded HTTP paths, percent-encoding, and headers
    expect(recorded.map((r) => r.url)).toEqual([
      "/rest/1.0/artist/b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
      "/rest/1.0/search/artists?p=2&artistName=The+Beatles&sort=relevance",
      "/rest/1.0/artist/b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d/setlists?p=2",
      "/rest/1.0/city/5357527",
      "/rest/1.0/search/cities?p=1&country=SG&name=Singapore",
      "/rest/1.0/search/countries",
      "/rest/1.0/setlist/235d0827",
      "/rest/1.0/search/setlists?p=1&artistName=Phish&lastUpdated=20250309023000",
      "/rest/1.0/venue/33d62cf9",
      "/rest/1.0/search/venues?p=1&country=US&name=Hollywood+Bowl",
      "/rest/1.0/venue/33d62cf9/setlists?p=3",
      "/rest/1.0/user/jane%20doe%2F1",
      "/rest/1.0/user/jane%20doe%2F1/attended?p=2",
      "/rest/1.0/user/jane%20doe%2F1/edited?p=1",
    ]);

    expect(recorded[0].headers["x-api-key"]).toBe("dummy-contract-key");
    expect(recorded[0].headers.accept).toBe("application/json");
    expect(recorded[0].headers["user-agent"]).toBe("setlistfm-ts-contract-test/1.0");
    expect(recorded[0].headers["accept-language"]).toBe("en");
  });

  it("should enforce unified typed error semantics over real HTTP responses", async () => {
    const client = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });

    // 404 throws NotFoundError which is also SetlistFMAPIError & SetlistFMError
    const err404 = await client.getArtist("11111111-1111-1111-1111-111111111111").catch((e) => e);
    expect(err404).toBeInstanceOf(NotFoundError);
    expect(err404).toBeInstanceOf(SetlistFMAPIError);
    expect(err404).toBeInstanceOf(SetlistFMError);
    expect(err404.statusCode).toBe(404);

    // 401 & 403 preserve status codes
    const unauthClient = createSetlistFMClient({
      apiKey: "invalid-key",
      userAgent: "contract-test",
      baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    const err401 = await unauthClient.searchCountries().catch((e) => e);
    expect(err401).toBeInstanceOf(AuthenticationError);
    expect(err401.statusCode).toBe(401);

    const forbiddenClient = createSetlistFMClient({
      apiKey: "forbidden-key",
      userAgent: "contract-test",
      baseUrl,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    const err403 = await forbiddenClient.searchCountries().catch((e) => e);
    expect(err403).toBeInstanceOf(AuthenticationError);
    expect(err403.statusCode).toBe(403);

    // 429 with Retry-After header
    customHandler = (_req, res) => {
      res.writeHead(429, { "content-type": "application/json", "retry-after": "3" });
      res.end(
        JSON.stringify({ code: 429, status: "Too Many Requests", message: "Rate limit exceeded" }),
      );
    };
    const err429 = await client.searchCountries().catch((e) => e);
    expect(err429).toBeInstanceOf(RateLimitError);
    expect(err429.statusCode).toBe(429);
    expect(err429.retryAfter).toBe(3000);

    // 503 preserves exact 503 status code
    customHandler = (_req, res) => {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          code: 503,
          status: "Service Unavailable",
          message: "Upstream maintenance",
        }),
      );
    };
    const err503 = await client.searchCountries().catch((e) => e);
    expect(err503).toBeInstanceOf(ServerError);
    expect(err503.statusCode).toBe(503);
    expect(err503.message).toBe("Upstream maintenance");

    // Client-side validation rejects page = 0 instead of dropping it
    await expect(
      client.getArtistSetlists("b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d", 0),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(client.getVenueSetlists("33d62cf9", 0)).rejects.toBeInstanceOf(ValidationError);
    await expect(client.getUserAttended("jane", 0)).rejects.toBeInstanceOf(ValidationError);
    await expect(client.searchSetlists({ p: 2 })).rejects.toBeInstanceOf(ValidationError);
  });

  it("should enforce real request timeouts and block cross-origin redirects", async () => {
    const fastTimeoutClient = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl,
      timeout: 60,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });

    // Real delayed response exceeds 60ms timeout
    customHandler = (req, res) => {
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
    };

    await expect(fastTimeoutClient.searchCountries()).rejects.toBeInstanceOf(TimeoutError);

    // Cross-origin redirect must be blocked without leaking x-api-key
    const redirectClient = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl,
      timeout: 5000,
      rateLimit: { profile: RateLimitProfile.DISABLED },
    });
    customHandler = (_req, res) => {
      res.writeHead(302, { location: "https://external.example.invalid/leak" });
      res.end();
    };
    await expect(redirectClient.searchCountries()).rejects.toThrow(
      "Cross-origin redirect blocked to prevent API key exposure",
    );
  });

  it("should throttle concurrent Promise.all bursts according to the configured rate limit", async () => {
    const arrivalTimes: number[] = [];
    customHandler = (req, res) => {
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
    };

    const client = createSetlistFMClient({
      apiKey: "dummy-contract-key",
      userAgent: "contract-test",
      baseUrl,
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
