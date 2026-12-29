/**
 * @file client.test.ts
 * @description Tests for the SetlistFM client covering all 14 callable API endpoints.
 * @author tkozzer
 * @module client
 */

import type { SetlistFMClientPublic } from "@/client.types";

import { ValidationError } from "@shared/error";
import { RateLimitProfile } from "@utils/rateLimiter";
import { describe, expect, it, vi } from "vite-plus/test";
import { createSetlistFMClient, SetlistFMClient } from "@/client";

vi.mock("@/endpoints/artists", () => ({
  searchArtists: vi.fn().mockResolvedValue({
    artist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
  getArtist: vi
    .fn()
    .mockResolvedValue({ mbid: "test", name: "Test Artist", sortName: "Artist, Test" }),
  getArtistSetlists: vi.fn().mockResolvedValue({
    setlist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
}));

vi.mock("@/endpoints/setlists", () => ({
  getSetlist: vi.fn().mockResolvedValue({
    id: "63de4613",
    versionId: "7be1aaa0",
    artist: {
      mbid: "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d",
      name: "The Beatles",
      sortName: "Beatles, The",
    },
    venue: {
      id: "6bd6ca6e",
      name: "Hollywood Bowl",
      url: "https://www.setlist.fm/venue/test-6bd6ca6e.html",
    },
    eventDate: "23-08-1964",
    lastUpdated: "2013-10-20T05:18:08.000+0000",
    sets: { set: [] },
    url: "https://www.setlist.fm/setlist/test-63de4613.html",
  }),
  searchSetlists: vi.fn().mockResolvedValue({
    setlist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
}));

vi.mock("@/endpoints/venues", () => ({
  getVenue: vi.fn().mockResolvedValue({
    id: "6bd6ca6e",
    name: "Test Venue",
    url: "https://www.setlist.fm/venue/test-6bd6ca6e.html",
  }),
  searchVenues: vi.fn().mockResolvedValue({
    venue: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
  getVenueSetlists: vi.fn().mockResolvedValue({
    setlist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
}));

vi.mock("@/endpoints/cities", () => ({
  searchCities: vi.fn().mockResolvedValue({
    cities: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
  getCityByGeoId: vi.fn().mockResolvedValue({
    id: "5357527",
    name: "Hollywood",
    country: { code: "US", name: "United States" },
    coords: { lat: 34.09, long: -118.32 },
  }),
}));

vi.mock("@/endpoints/countries", () => ({
  searchCountries: vi.fn().mockResolvedValue({
    country: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
}));

vi.mock("@/endpoints/users", () => ({
  getUser: vi.fn().mockResolvedValue({ userId: "concertfan", fullname: "Jane Doe" }),
  getUserAttended: vi.fn().mockResolvedValue({
    setlist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
  getUserEdited: vi.fn().mockResolvedValue({
    setlist: [],
    total: 0,
    page: 1,
    itemsPerPage: 20,
  }),
}));

describe("SetlistFM Client", () => {
  const validConfig = {
    apiKey: "test-api-key",
    userAgent: "test-app (test@example.com)",
  };

  describe("createSetlistFMClient & constructor validation", () => {
    it("should create a client with valid configuration", () => {
      const client = createSetlistFMClient(validConfig);
      expect(client).toBeInstanceOf(SetlistFMClient);

      const publicClient: SetlistFMClientPublic = client;
      expect(publicClient).toBeDefined();
    });

    it("should throw ValidationError when config, API key, or user agent is missing or blank", () => {
      expect(() => createSetlistFMClient(null as unknown as typeof validConfig)).toThrow(
        ValidationError,
      );
      expect(() => createSetlistFMClient({ apiKey: "", userAgent: "app" })).toThrow(
        "API key is required",
      );
      expect(() => createSetlistFMClient({ apiKey: "   ", userAgent: "app" })).toThrow(
        "API key is required",
      );
      expect(() => createSetlistFMClient({ apiKey: "key", userAgent: "" })).toThrow(
        "User agent is required",
      );
      expect(() => new SetlistFMClient({ apiKey: "", userAgent: "app" })).toThrow(
        "API key is required",
      );
    });

    it("should accept optional timeout, language, baseUrl, and rateLimit configuration", () => {
      const client = createSetlistFMClient({
        ...validConfig,
        timeout: 5000,
        language: "es",
        baseUrl: "http://127.0.0.1:8080/rest/1.0",
        rateLimit: { profile: RateLimitProfile.PREMIUM },
      });

      expect(client.getBaseUrl()).toBe("http://127.0.0.1:8080/rest/1.0");
      expect(client.getRateLimitStatus().profile).toBe(RateLimitProfile.PREMIUM);
      expect(client.getHttpClient().getLanguage()).toBe("es");
    });
  });

  describe("SetlistFMClient utility and endpoint methods", () => {
    const client = createSetlistFMClient(validConfig);

    it("should expose utility methods", () => {
      client.setLanguage("fr");
      expect(client.getHttpClient().getLanguage()).toBe("fr");
      expect(client.getBaseUrl()).toBe("https://api.setlist.fm/rest/1.0");
      expect(client.getRateLimitStatus().profile).toBe(RateLimitProfile.STANDARD);
    });

    it("should forward all 14 endpoint methods including pagination arguments", async () => {
      const artists = await import("@/endpoints/artists");
      const venues = await import("@/endpoints/venues");
      const users = await import("@/endpoints/users");

      await expect(client.searchArtists({ artistName: "Test" })).resolves.toBeDefined();
      await expect(client.getArtist("test-mbid")).resolves.toBeDefined();
      await expect(client.getArtistSetlists("test-mbid")).resolves.toBeDefined();
      await expect(client.getArtistSetlists("test-mbid", 2)).resolves.toBeDefined();
      await expect(client.getArtistSetlists("test-mbid", 0)).resolves.toBeDefined();
      expect(artists.getArtistSetlists).toHaveBeenLastCalledWith(
        client.getHttpClient(),
        "test-mbid",
        { p: 0 },
      );

      await expect(client.getSetlist("63de4613")).resolves.toBeDefined();
      await expect(client.searchSetlists({ artistName: "Test" })).resolves.toBeDefined();

      await expect(client.getVenue("6bd6ca6e")).resolves.toBeDefined();
      await expect(client.searchVenues()).resolves.toBeDefined();
      await expect(client.searchVenues({ name: "Test" })).resolves.toBeDefined();
      await expect(client.getVenueSetlists("6bd6ca6e")).resolves.toBeDefined();
      await expect(client.getVenueSetlists("6bd6ca6e", 3)).resolves.toBeDefined();
      expect(venues.getVenueSetlists).toHaveBeenLastCalledWith(client.getHttpClient(), "6bd6ca6e", {
        p: 3,
      });

      await expect(client.searchCities()).resolves.toBeDefined();
      await expect(client.searchCities({ name: "Test" })).resolves.toBeDefined();
      await expect(client.getCityByGeoId("5357527")).resolves.toBeDefined();

      await expect(client.searchCountries()).resolves.toBeDefined();

      await expect(client.getUser("concertfan")).resolves.toBeDefined();
      await expect(client.getUserAttended("concertfan")).resolves.toBeDefined();
      await expect(client.getUserAttended("concertfan", 2)).resolves.toBeDefined();
      expect(users.getUserAttended).toHaveBeenLastCalledWith(client.getHttpClient(), "concertfan", {
        p: 2,
      });

      await expect(client.getUserEdited("concertfan")).resolves.toBeDefined();
      await expect(client.getUserEdited("concertfan", 4)).resolves.toBeDefined();
      expect(users.getUserEdited).toHaveBeenLastCalledWith(client.getHttpClient(), "concertfan", {
        p: 4,
      });
    });
  });
});
