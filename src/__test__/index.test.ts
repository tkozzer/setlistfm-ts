/**
 * @file index.test.ts
 * @description Tests for the main library public exports.
 * @author tkozzer
 * @module index
 */

import { describe, expect, it } from "vitest";

describe("Library Exports", () => {
  it("should export client factory, class, HTTP, rate limiting, and error utilities", async () => {
    const exports = await import("../index.js");

    expect(typeof exports.createSetlistFMClient).toBe("function");
    expect(typeof exports.SetlistFMClient).toBe("function");
    expect(exports.SetlistFMError).toBeDefined();
    expect(exports.SetlistFMAPIError).toBeDefined();
    expect(exports.AuthenticationError).toBeDefined();
    expect(exports.NotFoundError).toBeDefined();
    expect(exports.RateLimitError).toBeDefined();
    expect(exports.ValidationError).toBeDefined();
    expect(exports.ServerError).toBeDefined();
    expect(exports.TimeoutError).toBeDefined();
    expect(exports.HttpClient).toBeDefined();
    expect(exports.API_BASE_URL).toBe("https://api.setlist.fm/rest/1.0");
    expect(exports.DEFAULT_TIMEOUT).toBe(10000);
    expect(exports.RateLimiter).toBeDefined();
    expect(exports.RateLimitProfile.STANDARD).toBe("standard");
    expect(exports.RateLimitProfile.PREMIUM).toBe("premium");
    expect(exports.RateLimitProfile.DISABLED).toBe("disabled");
  });

  it("should export all 14 standalone endpoint functions and shared utilities", async () => {
    const exports = await import("../index.js");

    const endpointFunctions = [
      "getArtist",
      "getArtistSetlists",
      "searchArtists",
      "getCityByGeoId",
      "searchCities",
      "searchCountries",
      "getSetlist",
      "searchSetlists",
      "getUser",
      "getUserAttended",
      "getUserEdited",
      "getVenue",
      "getVenueSetlists",
      "searchVenues",
    ] as const;

    for (const fn of endpointFunctions) {
      expect(typeof exports[fn]).toBe("function");
    }

    expect(typeof exports.extractPaginationInfo).toBe("function");
    expect(typeof exports.createErrorFromResponse).toBe("function");
    expect(typeof exports.createLogger).toBe("function");
    expect(exports.LogLevel).toBeDefined();
    expect(exports.SchemaError).toBeDefined();
  });
});
