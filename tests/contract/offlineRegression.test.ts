/**
 * @file offlineRegression.test.ts
 * @description Deterministic offline-first regression suite verifying:
 * 1. Fail-closed outbound network guard blocks external hosts (including api.setlist.fm)
 * 2. Synthetic mock fetch transport covers all 14 callable endpoints with zero sockets
 * 3. Deterministic multi-page pagination traversal & empty/out-of-range 404 boundaries
 * 4. Optional field matrix, 7-char IDs, Unicode, and upstream deprecation behavior
 * 5. Malformed JSON, empty bodies, HTTP-date Retry-After, 5xx, redirects, aborts & socket drops
 * @author tkozzer
 * @module tests/contract/offlineRegression
 */

import type { SyntheticHttpServer } from "../fixtures/mockServer";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";

import {
  createSetlistFMClient,
  extractPaginationInfo,
  getNextPageParams,
  getPrevPageParams,
  NotFoundError,
  RateLimitError,
  RateLimitProfile,
  ServerError,
  SetlistFMAPIError,
  ValidationError,
} from "../../src/index";
import { parsePlaygroundArgs, runPlayground } from "../../playground/cli";
import { createSyntheticFetch, startSyntheticServer } from "../fixtures/mockServer";
import { SYNTHETIC_IDS } from "../fixtures/syntheticData";
import { isLoopbackUrl, OfflineNetworkGuardError } from "../setup/offlineGuard";

describe("Offline-First Guard & Deterministic Synthetic Regressions", () => {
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

  describe("Fail-Closed External Network Guard", () => {
    it("should reject default client calls to api.setlist.fm without touching the network", async () => {
      expect(isLoopbackUrl("http://127.0.0.1:4010/rest/1.0/search/countries")).toBe(true);
      expect(isLoopbackUrl("http://localhost:4010/rest/1.0")).toBe(true);
      expect(isLoopbackUrl("https://api.setlist.fm/rest/1.0/search/countries")).toBe(false);
      expect(isLoopbackUrl("not-a-url")).toBe(false);

      // Direct fetch to external host fails closed with OfflineNetworkGuardError
      await expect(
        globalThis.fetch("https://api.setlist.fm/rest/1.0/search/countries"),
      ).rejects.toBeInstanceOf(OfflineNetworkGuardError);

      // Default SDK client (targeting https://api.setlist.fm/rest/1.0) is blocked by the guard
      const defaultClient = createSetlistFMClient({
        apiKey: "dummy-blocked-key",
        userAgent: "offline-guard-test/1.0",
        rateLimit: { profile: RateLimitProfile.DISABLED },
      });

      await expect(defaultClient.searchCountries()).rejects.toThrow(
        "Offline test guard blocked outbound network request",
      );
    });
  });

  describe("Zero-Socket Synthetic Fetch Transport (All 14 Callable Endpoints)", () => {
    it("should execute all 14 callable endpoints purely in-memory via custom fetch transport", async () => {
      const transport = createSyntheticFetch({ itemsPerPage: 2 });
      const client = createSetlistFMClient({
        apiKey: "dummy-fetch-key",
        userAgent: "synthetic-fetch-test/1.0",
        language: "en",
        fetch: transport.fetch,
        rateLimit: { profile: RateLimitProfile.DISABLED },
      });

      const [
        artist,
        artistSetlists,
        artists,
        city,
        cities,
        countries,
        setlist,
        setlists,
        venue,
        venueSetlists,
        venues,
        user,
        attended,
        edited,
      ] = await Promise.all([
        client.getArtist(SYNTHETIC_IDS.artistPrimary),
        client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, 1),
        client.searchArtists({ artistName: "Kestrel" }),
        client.getCityByGeoId(SYNTHETIC_IDS.cityInternational),
        client.searchCities({ country: "XA" }),
        client.searchCountries(),
        client.getSetlist(SYNTHETIC_IDS.setlistRich),
        client.searchSetlists({ year: 2025 }),
        client.getVenue(SYNTHETIC_IDS.venueWithoutCity),
        client.getVenueSetlists(SYNTHETIC_IDS.venueWithState, 1),
        client.searchVenues({ cityName: "Port Meridian" }),
        client.getUser(SYNTHETIC_IDS.userFull),
        client.getUserAttended(SYNTHETIC_IDS.userFull, 1),
        client.getUserEdited(SYNTHETIC_IDS.userFull, 1),
      ]);

      expect(artist.name).toBe("The Signal Drift");
      expect(artistSetlists.total).toBe(3);
      expect(artists.artist[0].name).toBe("Kestrel Choir");
      expect(city.state).toBeUndefined();
      expect(cities.cities[0].stateCode).toBe("CS");
      expect(countries.country.map((c) => c.code)).toEqual(["XA", "XB", "XC", "XD"]);
      expect(setlist.tour?.name).toBe("Carrier Wave Tour");
      expect(setlists.total).toBe(3);
      expect(venue.city).toBeUndefined();
      expect(venueSetlists.total).toBe(2);
      expect(venues.venue[0].id).toBe(SYNTHETIC_IDS.venueWithState);
      expect(user.fullname).toBe("Morgan Mercer");
      expect(attended.total).toBe(3);
      expect(edited.total).toBe(2);
      expect(transport.recorded).toHaveLength(14);
      expect(transport.recorded.every((r) => r.headers["x-api-key"] === "dummy-fetch-key")).toBe(
        true,
      );
    });
  });

  describe("Pagination, Optional Fields & Upstream Deprecation Regressions", () => {
    it("should traverse multi-page responses deterministically and return 404 beyond last page", async () => {
      const client = createSetlistFMClient({
        apiKey: "dummy-key",
        userAgent: "pagination-regression/1.0",
        baseUrl: fixtureServer.baseUrl,
        rateLimit: { profile: RateLimitProfile.DISABLED },
      });

      // Traverse all 3 pages of 2024–2026 synthetic setlists for artistPrimary (3 shows @ 2/page -> 2 pages)
      const collectedIds: string[] = [];
      let page = 1;
      while (true) {
        const res = await client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, page);
        collectedIds.push(...res.setlist.map((s) => s.id));
        const info = extractPaginationInfo(res);
        const next = getNextPageParams(info);
        if (!next?.p) {
          expect(info.hasNextPage).toBe(false);
          expect(getPrevPageParams(info)).toEqual({ p: 1 });
          break;
        }
        page = next.p;
      }
      expect(collectedIds).toEqual([
        SYNTHETIC_IDS.setlistRich,
        SYNTHETIC_IDS.setlistSevenChar,
        SYNTHETIC_IDS.setlistEmptySets,
      ]);

      // Out-of-range page and empty search both return NotFoundError (404)
      await expect(
        client.getArtistSetlists(SYNTHETIC_IDS.artistPrimary, 99),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        client.searchSetlists({ artistName: "No Such Fictional Band" }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it("should preserve optional fields, 7-char IDs, Unicode, and deprecated getUser 200 quirk", async () => {
      const client = createSetlistFMClient({
        apiKey: "dummy-key",
        userAgent: "schema-regression/1.0",
        baseUrl: fixtureServer.baseUrl,
        rateLimit: { profile: RateLimitProfile.DISABLED },
      });

      // Rich setlist: tape, cover, with, info, tour, encore
      const rich = await client.getSetlist(SYNTHETIC_IDS.setlistRich);
      expect(rich.sets.set[0].song[0].tape).toBe(true);
      expect(rich.sets.set[0].song[2].cover?.mbid).toBe(SYNTHETIC_IDS.artistMinimal);
      expect(rich.sets.set[0].song[3].with?.name).toBe("Velvet Telemetry");
      expect(rich.sets.set[1].encore).toBe(1);

      // 7-char ID setlist with multiple encores and international city without state
      const sevenChar = await client.getSetlist(SYNTHETIC_IDS.setlistSevenChar);
      expect(sevenChar.id).toBe("b000002");
      expect(sevenChar.sets.set[2].encore).toBe(2);
      expect(sevenChar.venue.city?.name).toBe("Méridien-sur-Lac");
      expect(sevenChar.venue.city?.state).toBeUndefined();

      // Empty sets + venue without optional city
      const emptySets = await client.getSetlist(SYNTHETIC_IDS.setlistEmptySets);
      expect(emptySets.sets.set).toEqual([]);
      expect(emptySets.venue.city).toBeUndefined();

      // Minimal artist without disambiguation or url + Unicode artist search
      const minimalArtist = await client.getArtist(SYNTHETIC_IDS.artistMinimal);
      expect(minimalArtist.disambiguation).toBeUndefined();
      expect(minimalArtist.url).toBeUndefined();
      const unicodeArtist = await client.getArtist(SYNTHETIC_IDS.artistUnicode);
      expect(unicodeArtist.name).toBe("Écho Boréal");

      // Deprecated upstream behavior: GET /1.0/user/{unknown} returns 200, attended/edited return 404
      const ghostUser = await client.getUser("nonexistent-synthetic-user");
      expect(ghostUser).toEqual({ userId: "nonexistent-synthetic-user" });
      await expect(client.getUserAttended("nonexistent-synthetic-user")).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(client.getUserEdited("nonexistent-synthetic-user")).rejects.toBeInstanceOf(
        NotFoundError,
      );

      // Calendar date rollover still fails client-side validation deterministically
      await expect(client.searchSetlists({ date: "30-02-2025" })).rejects.toBeInstanceOf(
        ValidationError,
      );
    });
  });

  describe("Malformed, Server, Retry-After, Redirect & Network Error Regressions", () => {
    it("should handle malformed JSON, empty 200, HTTP-date Retry-After, 5xx, and socket drops over loopback HTTP", async () => {
      const client = createSetlistFMClient({
        apiKey: "dummy-key",
        userAgent: "fault-regression/1.0",
        baseUrl: fixtureServer.baseUrl,
        rateLimit: { profile: RateLimitProfile.DISABLED },
      });

      // Malformed JSON payload on 200
      fixtureServer.setOverride(() => ({
        status: 200,
        headers: { "content-type": "application/json" },
        body: '{"country": [broken',
      }));
      await expect(client.searchCountries()).rejects.toThrow(
        "Invalid JSON response received from API",
      );

      // Empty 200 body
      fixtureServer.setOverride(() => ({
        status: 200,
        headers: { "content-type": "application/json" },
        body: "",
      }));
      await expect(client.searchCountries()).rejects.toThrow("Empty response received from API");

      // 429 with HTTP-date Retry-After header followed by recovery on retry
      let attempts = 0;
      const retryDate = new Date(Date.now() + 4000).toUTCString();
      fixtureServer.setOverride(() => {
        attempts += 1;
        if (attempts === 1) {
          return {
            status: 429,
            headers: { "content-type": "application/json", "retry-after": retryDate },
            body: JSON.stringify({ message: "Slow down" }),
          };
        }
        return undefined; // Fall back to healthy synthetic route
      });
      const rateErr = await client.searchCountries().catch((e) => e);
      expect(rateErr).toBeInstanceOf(RateLimitError);
      expect(rateErr.retryAfter).toBeGreaterThanOrEqual(0);
      const recovered = await client.searchCountries();
      expect(recovered.country).toHaveLength(4);

      // 500, 502, 504 server errors preserve status codes
      for (const status of [500, 502, 504]) {
        fixtureServer.setOverride(() => ({
          status,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message: `Simulated ${status}` }),
        }));
        const err = await client.searchCountries().catch((e) => e);
        expect(err).toBeInstanceOf(ServerError);
        expect(err.statusCode).toBe(status);
      }

      // Same-origin redirect succeeds while >3 redirect loop fails safely
      fixtureServer.reset();
      let hops = 0;
      fixtureServer.setOverride((req) => {
        if (req.pathname === "/rest/1.0/search/countries" && hops === 0) {
          hops += 1;
          return {
            status: 302,
            headers: { location: "/rest/1.0/search/countries?redirected=1" },
            body: "",
          };
        }
        return undefined;
      });
      const afterRedirect = await client.searchCountries();
      expect(afterRedirect.country).toHaveLength(4);

      fixtureServer.setOverride(() => ({
        status: 302,
        headers: { location: "/rest/1.0/search/countries" },
        body: "",
      }));
      await expect(client.searchCountries()).rejects.toThrow("Too many redirects");

      // Streaming 302 body is canceled promptly so redirect connections are not leaked
      let redirectClosed = false;
      let streamedRedirectOnce = false;
      const redirectClosedPromise = new Promise<void>((resolve) => {
        fixtureServer.setRawHandler((req, res) => {
          if (!streamedRedirectOnce) {
            streamedRedirectOnce = true;
            res.writeHead(302, {
              location: "/rest/1.0/search/countries",
              "content-type": "text/plain",
            });
            res.write("streaming-redirect-chunk");
            req.on("close", () => {
              redirectClosed = true;
              resolve();
            });
            // Keep response open until client cancels body
            return;
          }
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({ type: "countries", itemsPerPage: 2, page: 1, total: 0, country: [] }),
          );
        });
      });

      const streamedResult = await client.searchCountries();
      expect(streamedResult.country).toEqual([]);
      await redirectClosedPromise;
      expect(redirectClosed).toBe(true);

      // Caller-provided AbortSignal cancels request
      fixtureServer.reset();
      const abortController = new AbortController();
      abortController.abort();
      await expect(
        client.getHttpClient().get("/search/countries", undefined, {
          signal: abortController.signal,
        }),
      ).rejects.toThrow("Request was aborted");

      // Socket drop (network error) surfaces cleanly as SetlistFMAPIError
      fixtureServer.setRawHandler((_req, res) => {
        res.socket?.destroy();
      });
      await expect(client.searchCountries()).rejects.toBeInstanceOf(SetlistFMAPIError);
    });
  });

  describe("Local Developer Playground (Offline-First & Live Opt-In Guardrails)", () => {
    it("should run offline scenarios and endpoint calls with zero credentials on both transports", async () => {
      const httpOverview = await runPlayground(parsePlaygroundArgs(["--scenario", "overview"]), {});
      expect(httpOverview.mode).toBe("offline");
      expect(httpOverview.transport).toBe("http");
      expect(httpOverview.requestsMade).toBe(6);

      const fetchEndpoint = await runPlayground(
        parsePlaygroundArgs([
          "--transport",
          "fetch",
          "--endpoint",
          "getUserAttended",
          "--id",
          SYNTHETIC_IDS.userFull,
          "--page",
          "2",
          "--json",
        ]),
        {},
      );
      expect(fetchEndpoint.mode).toBe("offline");
      expect(fetchEndpoint.transport).toBe("fetch");
      expect(fetchEndpoint.requestsMade).toBe(1);

      const errorsDemo = await runPlayground(parsePlaygroundArgs(["--scenario", "errors"]), {});
      expect(errorsDemo.requestsMade).toBe(1);
    });

    it("should fail closed on --live without deliberate opt-in, process env key, and explicit endpoint", async () => {
      // Missing SETLISTFM_ALLOW_LIVE=1
      await expect(
        runPlayground(parsePlaygroundArgs(["--live", "--endpoint", "searchCountries"]), {
          SETLISTFM_API_KEY: "dummy-never-used",
        }),
      ).rejects.toThrow("SETLISTFM_ALLOW_LIVE=1");

      // Missing SETLISTFM_API_KEY
      await expect(
        runPlayground(parsePlaygroundArgs(["--live", "--endpoint", "searchCountries"]), {
          SETLISTFM_ALLOW_LIVE: "1",
        }),
      ).rejects.toThrow("SETLISTFM_API_KEY");

      // Missing explicit --endpoint
      await expect(
        runPlayground(parsePlaygroundArgs(["--live", "--scenario", "all"]), {
          SETLISTFM_ALLOW_LIVE: "1",
          SETLISTFM_API_KEY: "dummy-never-used",
        }),
      ).rejects.toThrow("explicit --endpoint");

      // Out-of-bounds --max-requests rejected by argument parser
      expect(() => parsePlaygroundArgs(["--live", "--max-requests", "6"])).toThrow(
        "--max-requests must be an integer between 1 and 5",
      );

      // Even when opted in during automated tests, the global offline guard blocks api.setlist.fm
      await expect(
        runPlayground(parsePlaygroundArgs(["--live", "--endpoint", "searchCountries"]), {
          SETLISTFM_ALLOW_LIVE: "1",
          SETLISTFM_API_KEY: "dummy-blocked-by-guard",
        }),
      ).rejects.toThrow("Offline test guard blocked outbound network request");
    });
  });
});
