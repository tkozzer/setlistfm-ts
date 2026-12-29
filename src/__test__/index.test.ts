/**
 * @file index.test.ts
 * @description Tests for the main library public exports.
 * @author tkozzer
 * @module index
 */

import { describe, expect, it } from "vite-plus/test";
import * as sdkExports from "../index";

describe("Library Exports", () => {
  it("should export client factory, class, HTTP, rate limiting, and error utilities", () => {
    expect(typeof sdkExports.createSetlistFMClient).toBe("function");
    expect(typeof sdkExports.SetlistFMClient).toBe("function");
    expect(sdkExports.SetlistFMError).toBeDefined();
    expect(sdkExports.SetlistFMAPIError).toBeDefined();
    expect(sdkExports.AuthenticationError).toBeDefined();
    expect(sdkExports.NotFoundError).toBeDefined();
    expect(sdkExports.RateLimitError).toBeDefined();
    expect(sdkExports.ValidationError).toBeDefined();
    expect(sdkExports.ServerError).toBeDefined();
    expect(sdkExports.TimeoutError).toBeDefined();
    expect(sdkExports.HttpClient).toBeDefined();
    expect(sdkExports.API_BASE_URL).toBe("https://api.setlist.fm/rest/1.0");
    expect(sdkExports.DEFAULT_TIMEOUT).toBe(10000);
    expect(sdkExports.RateLimiter).toBeDefined();
    expect(sdkExports.RateLimitProfile.STANDARD).toBe("standard");
    expect(sdkExports.RateLimitProfile.PREMIUM).toBe("premium");
    expect(sdkExports.RateLimitProfile.DISABLED).toBe("disabled");
  });

  it("should export all 14 standalone endpoint functions and shared utilities", () => {
    const endpointFunctions = [
      sdkExports.getArtist,
      sdkExports.getArtistSetlists,
      sdkExports.searchArtists,
      sdkExports.getCityByGeoId,
      sdkExports.searchCities,
      sdkExports.searchCountries,
      sdkExports.getSetlist,
      sdkExports.searchSetlists,
      sdkExports.getUser,
      sdkExports.getUserAttended,
      sdkExports.getUserEdited,
      sdkExports.getVenue,
      sdkExports.getVenueSetlists,
      sdkExports.searchVenues,
    ];

    expect(endpointFunctions).toHaveLength(14);
    for (const fn of endpointFunctions) {
      expect(typeof fn).toBe("function");
    }

    expect(typeof sdkExports.extractPaginationInfo).toBe("function");
    expect(typeof sdkExports.createErrorFromResponse).toBe("function");
    expect(typeof sdkExports.createLogger).toBe("function");
    expect(sdkExports.LogLevel).toBeDefined();
    expect(sdkExports.SchemaError).toBeDefined();
  });
});
