/**
 * @file endpoints.test.ts
 * @description Test suite for main endpoints index exports.
 * @author tkozzer
 * @module endpoints
 */

import { describe, expect, it } from "vitest";

describe("endpoints index exports", () => {
  it("should export all artist, city, country, setlist, user, and venue functions and schemas", async () => {
    const endpointsModule = await import("../index.js");

    expect(typeof endpointsModule.getArtist).toBe("function");
    expect(typeof endpointsModule.getArtistSetlists).toBe("function");
    expect(typeof endpointsModule.searchArtists).toBe("function");
    expect(endpointsModule.ArtistSchema).toBeDefined();
    expect(endpointsModule.ArtistsSchema).toBeDefined();

    expect(typeof endpointsModule.getCityByGeoId).toBe("function");
    expect(typeof endpointsModule.searchCities).toBe("function");
    expect(endpointsModule.CitySchema).toBeDefined();
    expect(endpointsModule.CitiesSchema).toBeDefined();

    expect(typeof endpointsModule.searchCountries).toBe("function");
    expect(endpointsModule.CountrySchema).toBeDefined();
    expect(endpointsModule.CountriesSchema).toBeDefined();

    expect(typeof endpointsModule.getSetlist).toBe("function");
    expect(typeof endpointsModule.searchSetlists).toBe("function");
    expect(endpointsModule.SetlistIdSchema).toBeDefined();
    expect(endpointsModule.SetlistSchema).toBeDefined();
    expect(endpointsModule.SetlistsSchema).toBeDefined();

    expect(typeof endpointsModule.getUser).toBe("function");
    expect(typeof endpointsModule.getUserAttended).toBe("function");
    expect(typeof endpointsModule.getUserEdited).toBe("function");
    expect(endpointsModule.UserIdParamSchema).toBeDefined();
    expect(endpointsModule.UserSchema).toBeDefined();

    expect(typeof endpointsModule.getVenue).toBe("function");
    expect(typeof endpointsModule.getVenueSetlists).toBe("function");
    expect(typeof endpointsModule.searchVenues).toBe("function");
    expect(endpointsModule.VenueIdParamSchema).toBeDefined();
    expect(endpointsModule.VenueSchema).toBeDefined();
    expect(endpointsModule.VenuesSchema).toBeDefined();
  });
});
